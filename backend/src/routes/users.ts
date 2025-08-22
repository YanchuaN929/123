import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import { requireAuth, requireRole } from '../middleware/auth'
import { sendError } from '../middleware/errors'
import bcrypt from 'bcryptjs'
import { validatePasswordComplexity, generateStrongTemporaryPassword } from '../utils/password'

const prisma = new PrismaClient()
export const usersRouter = Router()

usersRouter.get('/', requireAuth, requireRole(5), async (_req, res) => {
	const users = await prisma.user.findMany({
		select: { id: true, email: true, name: true, roleLevel: true, isActive: true, lastLoginAt: true, createdAt: true, updatedAt: true }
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
		return res.json({ id: updated.id, email: updated.email, roleLevel: updated.roleLevel })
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
		const check = validatePasswordComplexity(body.newPassword)
		if (!check.ok) return sendError(res, 400, 'Validation failed', 'WEAK_PASSWORD', { reasons: check.reasons })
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
		return res.json({ id: updated.id, email: updated.email, isActive: updated.isActive })
	} catch (e) {
		return sendError(res, 404, 'User not found', 'NOT_FOUND')
	}
})


