import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import { requireAuth, requireRole } from '../middleware/auth'
import { sendError } from '../middleware/errors'
import bcrypt from 'bcryptjs'
import { validatePasswordComplexity, generateStrongTemporaryPassword } from '../utils/password'

const prisma = new PrismaClient()
export const usersRouter = Router()

usersRouter.get('/', requireAuth, requireRole(5), async (req, res) => {
	const page = req.query.page ? Number(req.query.page) : undefined
	const pageSize = req.query.pageSize ? Number(req.query.pageSize) : undefined
	
	// 如果提供了分页参数，则返回分页结果
	if (page !== undefined && pageSize !== undefined && Number.isInteger(page) && Number.isInteger(pageSize) && page > 0 && pageSize > 0) {
		const skip = (page - 1) * pageSize
		const [users, total] = await Promise.all([
			(prisma as any).user.findMany({
				select: { id: true, username: true, name: true, roleLevel: true, isActive: true, lastLoginAt: true, createdAt: true, updatedAt: true },
				skip,
				take: pageSize,
				orderBy: { id: 'asc' }
			}),
			prisma.user.count()
		])
		return res.json({ items: users, total, page, pageSize })
	}
	
	// 否则返回所有用户（兼容旧行为）
	const users = await (prisma as any).user.findMany({
		select: { id: true, username: true, name: true, roleLevel: true, isActive: true, lastLoginAt: true, createdAt: true, updatedAt: true },
		orderBy: { id: 'asc' }
	})
	res.json(users)
})

// ==================== 批量操作路由（必须在 /:id 路由之前） ====================

// POST /api/users/batch/role - 批量修改用户角色
usersRouter.post('/batch/role', requireAuth, requireRole(5), async (req, res) => {
	const { ids, roleLevel } = req.body as { ids: number[], roleLevel: number }
	if (!Array.isArray(ids) || ids.length === 0) return sendError(res, 400, 'ids must be non-empty array', 'VALIDATION_ERROR')
	if (!Number.isInteger(roleLevel) || roleLevel < 1 || roleLevel > 5) return sendError(res, 400, 'roleLevel must be 1..5', 'VALIDATION_ERROR')
	
	try {
		const result = await prisma.user.updateMany({ where: { id: { in: ids } }, data: { roleLevel } })
		// 记录审计日志（批量）
		await prisma.auditLog.createMany({
			data: ids.map(targetId => ({
				userId: req.user!.userId,
				action: 'batch_update_role',
				resource: 'user',
				targetId,
				result: 'success'
			}))
		})
		return res.json({ updated: result.count })
	} catch (e) {
		return sendError(res, 400, 'Batch role update failed', 'VALIDATION_ERROR')
	}
})

// POST /api/users/batch/delete - 批量删除用户（跳过管理员）
usersRouter.post('/batch/delete', requireAuth, requireRole(5), async (req, res) => {
	const { ids } = req.body as { ids: number[] }
	if (!Array.isArray(ids) || ids.length === 0) return sendError(res, 400, 'ids must be non-empty array', 'VALIDATION_ERROR')
	
	try {
		// 获取所有目标用户，区分管理员和非管理员
		const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, roleLevel: true } })
		const skippedAdminIds: number[] = []
		const deleteIds: number[] = []
		
		users.forEach(u => {
			if (u.roleLevel === 5) {
				skippedAdminIds.push(u.id)
			} else {
				deleteIds.push(u.id)
			}
		})
		
		if (deleteIds.length === 0) {
			return res.json({ deleted: 0, skippedAdminIds })
		}
		
		// 查找这些用户创建的albums和drawings
		const albums = await prisma.album.findMany({ where: { createdById: { in: deleteIds } }, select: { id: true } })
		const albumIds = albums.map(a => a.id)
		let drawingIds: number[] = []
		if (albumIds.length > 0) {
			const drawings = await prisma.drawing.findMany({ where: { albumId: { in: albumIds } }, select: { id: true } })
			drawingIds = drawings.map(d => d.id)
		}
		
		// 按外键顺序删除
		await prisma.$transaction([
			// 删除这些用户的意见和校审记录
			prisma.opinion.deleteMany({ where: { authorId: { in: deleteIds } } }),
			prisma.reviewRecord.deleteMany({ where: { authorId: { in: deleteIds } } }),
			// 删除这些用户创建的albums下的drawings的意见和校审记录
			...(drawingIds.length > 0 ? [
				prisma.opinion.deleteMany({ where: { drawingId: { in: drawingIds } } }),
				prisma.reviewRecord.deleteMany({ where: { drawingId: { in: drawingIds } } }),
				prisma.drawing.deleteMany({ where: { id: { in: drawingIds } } })
			] : []),
			...(albumIds.length > 0 ? [prisma.album.deleteMany({ where: { id: { in: albumIds } } })] : []),
			// 删除审计日志
			prisma.auditLog.deleteMany({ where: { userId: { in: deleteIds } } }),
			// 最后删除用户
			prisma.user.deleteMany({ where: { id: { in: deleteIds } } })
		])
		
		return res.json({ deleted: deleteIds.length, skippedAdminIds })
	} catch (e) {
		return sendError(res, 400, 'Batch delete failed', 'VALIDATION_ERROR')
	}
})

// POST /api/users/batch/reset-password - 批量重置密码
usersRouter.post('/batch/reset-password', requireAuth, requireRole(5), async (req, res) => {
	const { ids } = req.body as { ids: number[] }
	if (!Array.isArray(ids) || ids.length === 0) return sendError(res, 400, 'ids must be non-empty array', 'VALIDATION_ERROR')
	
	try {
		// 验证所有用户存在
		const users = await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true } })
		const existingIds = users.map(u => u.id)
		
		// 统一重置为'password'（忽略任何传入的newPassword参数）
		const plainPassword = 'password'
		const passwordHash = await bcrypt.hash(plainPassword, 10)
		await prisma.user.updateMany({ where: { id: { in: existingIds } }, data: { passwordHash } })
		
		// 审计日志
		await prisma.auditLog.createMany({
			data: existingIds.map(targetId => ({
				userId: req.user!.userId,
				action: 'batch_reset_password',
				resource: 'user',
				targetId,
				result: 'success'
			}))
		})
		
		// 返回每个用户的重置结果
		const results = existingIds.map(id => ({
			id,
			ok: true,
			newPassword: 'password'
		}))
		
		return res.json({ results })
	} catch (e: any) {
		return sendError(res, 400, 'Batch password reset failed', 'VALIDATION_ERROR', { detail: e.message })
	}
})

// POST /api/users/batch/assets - 批量获取用户资产统计（仅计数）
usersRouter.post('/batch/assets', requireAuth, requireRole(5), async (req, res) => {
	const { ids } = req.body as { ids: number[] }
	if (!Array.isArray(ids) || ids.length === 0) return sendError(res, 400, 'ids must be non-empty array', 'VALIDATION_ERROR')
	
	try {
		const items: Array<{ id: number, albumsTotal: number, drawingsTotal: number }> = []
		
		for (const id of ids) {
			const albumsTotal = await prisma.album.count({ where: { createdById: id } })
			// 查询该用户所有albums的ID
			const albumIds = await prisma.album.findMany({ where: { createdById: id }, select: { id: true } }).then(a => a.map(x => x.id))
			const drawingsTotal = albumIds.length > 0 ? await prisma.drawing.count({ where: { albumId: { in: albumIds } } }) : 0
			items.push({ id, albumsTotal, drawingsTotal })
		}
		
		return res.json({ items })
	} catch (e) {
		return sendError(res, 500, 'Failed to fetch batch assets', 'INTERNAL_ERROR')
	}
})

// POST /api/users/batch - 批量创建用户
usersRouter.post('/batch', requireAuth, requireRole(5), async (req, res) => {
	const { items } = req.body as { items: Array<{ username: string, roleLevel: number, name?: string, password?: string }> }
	
	// 验证基础格式
	if (!Array.isArray(items) || items.length === 0) {
		return sendError(res, 400, 'items must be non-empty array', 'VALIDATION_ERROR')
	}
	if (items.length > 1000) {
		return sendError(res, 400, 'items.length must be <= 1000', 'VALIDATION_ERROR')
	}
	
	// 验证每条数据格式
	for (let i = 0; i < items.length; i++) {
		const item = items[i]
		if (!item.username || typeof item.username !== 'string') {
			return sendError(res, 400, `items[${i}].username is required`, 'VALIDATION_ERROR')
		}
		if (!Number.isInteger(item.roleLevel) || item.roleLevel < 1 || item.roleLevel > 5) {
			return sendError(res, 400, `items[${i}].roleLevel must be 1..5`, 'VALIDATION_ERROR')
		}
	}
	
	// 同批内按username去重（保留首条）
	const seen = new Set<string>()
	const skipped: Array<{ username: string, reason: string }> = []
	const uniqueItems: typeof items = []
	for (const item of items) {
		if (seen.has(item.username)) {
			skipped.push({ username: item.username, reason: 'duplicate_in_batch' })
		} else {
			seen.add(item.username)
			uniqueItems.push(item)
		}
	}
	
	// 逐条创建
	const results: Array<{ username: string, ok: boolean, id?: number, initialPassword?: string, error?: { code: string, details: any } }> = []
	let created = 0
	
	for (const item of uniqueItems) {
		try {
			// 检查username是否已存在
			const existing = await prisma.user.findUnique({ where: { username: item.username } })
			if (existing) {
				results.push({
					username: item.username,
					ok: false,
					error: { code: 'CONFLICT', details: { reason: 'username_exists' } }
				})
				continue
			}
			
			// 确定实际使用的密码（每条可以不同；缺省/空白→'password'）
			const actualPassword = (item.password && item.password.trim()) ? item.password.trim() : 'password'
			const passwordHash = await bcrypt.hash(actualPassword, 10)
			
			// 创建用户
			const user = await (prisma as any).user.create({
				data: {
					username: item.username,
					passwordHash,
					name: item.name || null,
					roleLevel: item.roleLevel,
					isActive: true
				}
			})
			
			// 审计日志
			await (prisma as any).auditLog.create({
				data: {
					userId: req.user!.userId,
					action: 'create_user',
					resource: 'user',
					targetId: user.id,
					result: 'success'
				}
			})
			
			results.push({
				username: item.username,
				ok: true,
				id: user.id,
				initialPassword: actualPassword
			})
			created++
		} catch (e: any) {
			results.push({
				username: item.username,
				ok: false,
				error: { code: 'INTERNAL_ERROR', details: { message: e.message } }
			})
		}
	}
	
	return res.json({ created, results, skipped })
})

// ==================== 单个用户操作路由 ====================

// POST /api/users - 创建单个用户
usersRouter.post('/', requireAuth, requireRole(5), async (req, res) => {
	const { username, roleLevel, name, password } = req.body as { username: string, roleLevel: number, name?: string, password?: string }
	
	// 验证
	if (!username || typeof username !== 'string') {
		return sendError(res, 400, 'username is required', 'VALIDATION_ERROR', { fields: ['username'] })
	}
	if (!Number.isInteger(roleLevel) || roleLevel < 1 || roleLevel > 5) {
		return sendError(res, 400, 'roleLevel must be 1..5', 'VALIDATION_ERROR', { fields: ['roleLevel'] })
	}
	
	// 确定实际使用的密码（缺省/空白→'password'）
	const actualPassword = (password && password.trim()) ? password.trim() : 'password'
	
	try {
		// 检查username是否已存在
		const existing = await prisma.user.findUnique({ where: { username } })
		if (existing) {
			return sendError(res, 409, 'Username already exists', 'CONFLICT', { reason: 'username_exists' })
		}
		
		// 创建用户
		const passwordHash = await bcrypt.hash(actualPassword, 10)
		const user = await (prisma as any).user.create({
			data: {
				username,
				passwordHash,
				name: name || null,
				roleLevel,
				isActive: true
			}
		})
		
		// 审计日志
		await (prisma as any).auditLog.create({
			data: {
				userId: req.user!.userId,
				action: 'create_user',
				resource: 'user',
				targetId: user.id,
				result: 'success'
			}
		})
		
		return res.json({
			id: user.id,
			username: user.username,
			roleLevel: user.roleLevel,
			name: user.name,
			initialPassword: actualPassword
		})
	} catch (e) {
		return sendError(res, 500, 'Failed to create user', 'INTERNAL_ERROR')
	}
})

usersRouter.patch('/:id/role', requireAuth, requireRole(5), async (req, res) => {
	const id = Number(req.params.id)
	const { roleLevel } = req.body as { roleLevel: number }
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	if (!Number.isInteger(roleLevel) || roleLevel < 1 || roleLevel > 5) return sendError(res, 400, 'roleLevel must be 1..5', 'VALIDATION_ERROR')
	try {
		const updated = await prisma.user.update({ where: { id }, data: { roleLevel } })
		await (prisma as any).auditLog.create({ data: { userId: req.user!.userId, action: 'update_role', resource: 'user', targetId: id, result: 'success' } })
		return res.json({ id: updated.id, roleLevel: updated.roleLevel })
	} catch (e) {
		return sendError(res, 404, 'User not found', 'NOT_FOUND')
	}
})

usersRouter.post('/:id/reset-password', requireAuth, requireRole(5), async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	
	// 统一重置为'password'（忽略任何传入的newPassword参数）
	const plainPassword = 'password'
	const passwordHash = await bcrypt.hash(plainPassword, 10)
	
	try {
		await prisma.user.update({ where: { id }, data: { passwordHash } })
		await (prisma as any).auditLog.create({ data: { userId: req.user!.userId, action: 'reset_password', resource: 'user', targetId: id, result: 'success' } })
		return res.status(200).json({ ok: true, newPassword: 'password' })
	} catch (e) {
		return sendError(res, 404, 'User not found', 'NOT_FOUND')
	}
})

// Toggle active
usersRouter.patch('/:id/active', requireAuth, requireRole(5), async (req, res) => {
	const id = Number(req.params.id)
	const { isActive } = req.body as { isActive: boolean }
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	if (typeof isActive !== 'boolean') return sendError(res, 400, 'isActive must be boolean', 'VALIDATION_ERROR')
	try {
		const updated = await prisma.user.update({ where: { id }, data: { isActive } })
		await (prisma as any).auditLog.create({ data: { userId: req.user!.userId, action: 'toggle_active', resource: 'user', targetId: id, result: 'success' } })
		return res.json({ id: updated.id, isActive: updated.isActive })
	} catch (e) {
		return sendError(res, 404, 'User not found', 'NOT_FOUND')
	}
})

// Cleanup non-admin users (roleLevel<5)
usersRouter.post('/admin/cleanup-nonadmin', requireAuth, requireRole(5), async (_req, res) => {
	const nonAdmins = await prisma.user.findMany({ where: { roleLevel: { lt: 5 } }, select: { id: true } })
	const ids = nonAdmins.map(u => u.id)
	if (ids.length === 0) return res.json({ deleted: 0 })

	// find albums created by these users and their drawings
	const albums = await prisma.album.findMany({ where: { createdById: { in: ids } }, select: { id: true } })
	const albumIds = albums.map(a => a.id)
	let drawingIds: number[] = []
	if (albumIds.length > 0) {
		const drawings = await prisma.drawing.findMany({ where: { albumId: { in: albumIds } }, select: { id: true } })
		drawingIds = drawings.map(d => d.id)
	}

	await prisma.$transaction([
		// delete authored records by these users
		prisma.opinion.deleteMany({ where: { authorId: { in: ids } } }),
		prisma.reviewRecord.deleteMany({ where: { authorId: { in: ids } } }),
		// delete opinions/reviews under drawings of albums created by these users
		...(drawingIds.length > 0 ? [
			prisma.opinion.deleteMany({ where: { drawingId: { in: drawingIds } } }),
			prisma.reviewRecord.deleteMany({ where: { drawingId: { in: drawingIds } } })
		] : []),
		// delete drawings and albums
		...(drawingIds.length > 0 ? [prisma.drawing.deleteMany({ where: { id: { in: drawingIds } } })] : []),
		...(albumIds.length > 0 ? [prisma.album.deleteMany({ where: { id: { in: albumIds } } })] : []),
		// delete audit logs by these users
		prisma.auditLog.deleteMany({ where: { userId: { in: ids } } }),
		// finally delete users
		prisma.user.deleteMany({ where: { id: { in: ids } } })
	])

	return res.json({ deleted: ids.length })
})

// Delete single user (forbid deleting admin)
usersRouter.delete('/:id', requireAuth, requireRole(5), async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	const u = await prisma.user.findUnique({ where: { id } })
	if (!u) return sendError(res, 404, 'User not found', 'NOT_FOUND')
	if (u.roleLevel === 5) return sendError(res, 403, 'cannot delete admin', 'FORBIDDEN')

	// albums created by this user and their drawings
	const albums = await prisma.album.findMany({ where: { createdById: id }, select: { id: true } })
	const albumIds = albums.map(a => a.id)
	let drawingIds: number[] = []
	if (albumIds.length > 0) {
		const drawings = await prisma.drawing.findMany({ where: { albumId: { in: albumIds } }, select: { id: true } })
		drawingIds = drawings.map(d => d.id)
	}

	await prisma.$transaction([
		prisma.opinion.deleteMany({ where: { authorId: id } }),
		prisma.reviewRecord.deleteMany({ where: { authorId: id } }),
		...(drawingIds.length > 0 ? [
			prisma.opinion.deleteMany({ where: { drawingId: { in: drawingIds } } }),
			prisma.reviewRecord.deleteMany({ where: { drawingId: { in: drawingIds } } }),
			prisma.drawing.deleteMany({ where: { id: { in: drawingIds } } })
		] : []),
		...(albumIds.length > 0 ? [prisma.album.deleteMany({ where: { id: { in: albumIds } } })] : []),
		prisma.auditLog.deleteMany({ where: { userId: id } }),
		prisma.user.delete({ where: { id } })
	])

	return res.json({ ok: true })
})

// GET /api/users/:id/assets - 获取单个用户的资产统计（albums和drawings）
usersRouter.get('/:id/assets', requireAuth, requireRole(5), async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	
	try {
		const user = await prisma.user.findUnique({ where: { id } })
		if (!user) return sendError(res, 404, 'User not found', 'NOT_FOUND')
		
		// 查询该用户创建的albums
		const albumsTotal = await prisma.album.count({ where: { createdById: id } })
		const albumsSamples = await prisma.album.findMany({
			where: { createdById: id },
			select: { id: true, code: true, projectNo: true, plant: true },
			orderBy: { id: 'desc' },
			take: 10
		})
		
		// 查询该用户创建的albums下的所有drawings
		const albumIds = await prisma.album.findMany({ where: { createdById: id }, select: { id: true } }).then(a => a.map(x => x.id))
		const drawingsTotal = albumIds.length > 0 ? await prisma.drawing.count({ where: { albumId: { in: albumIds } } }) : 0
		const drawingsSamples = albumIds.length > 0 ? await prisma.drawing.findMany({
			where: { albumId: { in: albumIds } },
			select: { id: true, albumId: true, code: true, name: true, status: true },
			orderBy: { id: 'desc' },
			take: 10
		}) : []
		
		return res.json({
			albums: { total: albumsTotal, items: albumsSamples },
			drawings: { total: drawingsTotal, items: drawingsSamples }
		})
	} catch (e) {
		return sendError(res, 500, 'Failed to fetch assets', 'INTERNAL_ERROR')
	}
})


