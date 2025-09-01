import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import { requireAuth, requireRole } from '../middleware/auth'
import { sendError } from '../middleware/errors'
import bcrypt from 'bcryptjs'
import { validatePasswordComplexity, generateStrongTemporaryPassword } from '../utils/password'

const prisma = new PrismaClient()
export const usersRouter = Router()

usersRouter.get('/', requireAuth, requireRole(5), async (_req, res) => {
	const users = await (prisma as any).user.findMany({
		select: { id: true, username: true, name: true, roleLevel: true, isActive: true, lastLoginAt: true, createdAt: true, updatedAt: true }
	})
	res.json(users)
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
	const body = (req.body ?? {}) as { newPassword?: string }
	let responsePayload: any = { ok: true }
	let plainPassword: string
	if (body.newPassword) {
		// 允许将新口令设置为 'password'（放宽复杂度校验，仅限管理员操作）
		if (body.newPassword !== 'password') {
			const check = validatePasswordComplexity(body.newPassword)
			if (!check.ok) return sendError(res, 400, 'Validation failed', 'WEAK_PASSWORD', { reasons: check.reasons })
		}
		plainPassword = body.newPassword
	} else {
		plainPassword = generateStrongTemporaryPassword()
		responsePayload = { temporaryPassword: plainPassword }
	}
	const passwordHash = await bcrypt.hash(plainPassword, 10)
	try {
		await prisma.user.update({ where: { id }, data: { passwordHash } })
		await (prisma as any).auditLog.create({ data: { userId: req.user!.userId, action: 'reset_password', resource: 'user', targetId: id, result: 'success' } })
		return res.status(200).json(responsePayload)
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


