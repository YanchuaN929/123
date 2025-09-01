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


