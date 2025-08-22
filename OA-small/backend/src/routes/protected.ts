import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth'

export const protectedRouter = Router()

protectedRouter.get('/level1', requireAuth, requireRole(1), (_req, res) => {
	res.json({ ok: true, level: 1 })
})

protectedRouter.get('/level5', requireAuth, requireRole(5), (_req, res) => {
	res.json({ ok: true, level: 5 })
})


