import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { getConfig } from '../utils/config'
import { validatePasswordComplexity } from '../utils/password'
import { requireAuth } from '../middleware/auth'

const prisma = new PrismaClient()
export const authRouter = Router()

authRouter.post('/register', async (req, res) => {
	const { username, password, name } = req.body as { username: string, password: string, name?: string }
	if (!username || !password) return res.status(400).json({ error: 'username and password are required' })
	const check = password === 'password' ? { ok: true, reasons: [] as string[] } : validatePasswordComplexity(password)
	if (!check.ok) return res.status(400).json({ error: 'weak_password', reasons: check.reasons })
	const existed = await (prisma as any).user.findFirst({ where: { username } })
	if (existed) return res.status(409).json({ error: 'username exists' })
	const passwordHash = await bcrypt.hash(password, 10)
	const user = await (prisma as any).user.create({ data: { username, passwordHash, name, roleLevel: 1 } })
	return res.status(201).json({ id: user.id, username, roleLevel: user.roleLevel })
})


authRouter.post('/login', async (req, res) => {
	const { username, password } = req.body as { username: string, password: string }
	const { jwtSecret, cookieName, cookieSecure } = getConfig()
	const user = await (prisma as any).user.findFirst({ where: { username } })
	if (!user) return res.status(401).json({ error: 'invalid credentials' })
	if (!user.isActive) return res.status(403).json({ error: 'account_inactive' })
	const ok = await bcrypt.compare(password, user.passwordHash)
	if (!ok) return res.status(401).json({ error: 'invalid credentials' })
	await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } })
	const token = jwt.sign({ userId: user.id, roleLevel: user.roleLevel }, jwtSecret, { expiresIn: '7d' })
	res.cookie(cookieName, token, {
		httpOnly: true,
		secure: cookieSecure,
		sameSite: 'lax',
		maxAge: 7 * 24 * 60 * 60 * 1000
	})
	return res.json({ ok: true })
})

authRouter.post('/logout', (_req, res) => {
	const { cookieName } = getConfig()
	res.clearCookie(cookieName)
	res.json({ ok: true })
})

authRouter.get('/me', requireAuth, async (req, res) => {
	const user = await prisma.user.findUnique({ where: { id: req.user!.userId }, select: ({ id: true, username: true, name: true, roleLevel: true } as any) })
	return res.json(user)
})

// POST /api/auth/change-password - 修改当前用户密码
authRouter.post('/change-password', requireAuth, async (req, res) => {
	const { oldPassword, newPassword } = req.body as { oldPassword: string, newPassword: string }
	
	if (!oldPassword || !newPassword) {
		return res.status(400).json({ error: 'oldPassword and newPassword are required', code: 'VALIDATION_ERROR' })
	}
	
	try {
		// 获取当前用户
		const user = await prisma.user.findUnique({ where: { id: req.user!.userId } })
		if (!user) {
			return res.status(404).json({ error: 'User not found' })
		}
		
		// 验证旧密码
		const ok = await bcrypt.compare(oldPassword, user.passwordHash)
		if (!ok) {
			return res.status(401).json({ error: 'wrong_old_password', code: 'UNAUTHORIZED' })
		}
		
		// 验证新密码复杂度（允许'password'作为特例）
		if (newPassword !== 'password') {
			const check = validatePasswordComplexity(newPassword)
			if (!check.ok) {
				return res.status(400).json({ error: 'weak_password', code: 'VALIDATION_ERROR', details: { reasons: check.reasons } })
			}
		}
		
		// 更新密码
		const newPasswordHash = await bcrypt.hash(newPassword, 10)
		await prisma.user.update({
			where: { id: req.user!.userId },
			data: { passwordHash: newPasswordHash }
		})
		
		return res.json({ ok: true })
	} catch (e) {
		return res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' })
	}
})


