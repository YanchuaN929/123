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
	const { email, password, name } = req.body as { email: string, password: string, name?: string }
	if (!email || !password) return res.status(400).json({ error: 'email and password are required' })
	const check = validatePasswordComplexity(password)
	if (!check.ok) return res.status(400).json({ error: 'weak_password', reasons: check.reasons })
	const existed = await prisma.user.findUnique({ where: { email } })
	if (existed) return res.status(409).json({ error: 'email exists' })
	const passwordHash = await bcrypt.hash(password, 10)
	const user = await prisma.user.create({ data: { email, passwordHash, name, roleLevel: 1 } })
	return res.status(201).json({ id: user.id, email: user.email, roleLevel: user.roleLevel })
})

authRouter.post('/login', async (req, res) => {
	const { email, password } = req.body as { email: string, password: string }
	const { jwtSecret, cookieName, cookieSecure } = getConfig()
	const user = await prisma.user.findUnique({ where: { email } })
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
	const user = await prisma.user.findUnique({ where: { id: req.user!.userId }, select: { id: true, email: true, name: true, roleLevel: true } })
	return res.json(user)
})


