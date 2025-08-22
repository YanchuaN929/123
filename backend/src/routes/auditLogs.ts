import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import { requireAuth, requireRole } from '../middleware/auth'

const prisma = new PrismaClient()
export const auditLogsRouter = Router()

auditLogsRouter.get('/', requireAuth, requireRole(5), async (req, res) => {
	const { userId, action, page = '1', pageSize = '20' } = req.query as Record<string, string>
	const take = Math.min(Math.max(parseInt(pageSize) || 20, 1), 100)
	const currentPage = Math.max(parseInt(page) || 1, 1)
	const skip = (currentPage - 1) * take
	const where: any = {}
	if (userId) where.userId = Number(userId)
	if (action) where.action = String(action)
	const [items, total] = await Promise.all([
		prisma.auditLog.findMany({ where, orderBy: { timestamp: 'desc' }, skip, take }),
		prisma.auditLog.count({ where })
	])
	res.json({ items, total, page: currentPage, pageSize: take })
})


