import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import { requireAuth, requireRole } from '../middleware/auth'
import { sendError } from '../middleware/errors'

const prisma = new PrismaClient()
export const opinionsRouter = Router()

// GET /api/my/opinions
opinionsRouter.get('/my/opinions', requireAuth, async (req, res) => {
  const userId = req.user!.userId
  const page = Math.max(1, Number(req.query.page ?? 1))
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20)))
  const where: any = { authorId: userId }
  const [total, items] = await Promise.all([
    prisma.opinion.count({ where }),
    prisma.opinion.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page-1)*pageSize, take: pageSize })
  ])
  return res.json({ items, total, page, pageSize })
})

// GET /api/drawings/:id/opinions?authorId=
opinionsRouter.get('/drawings/:id/opinions', requireAuth, async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	const authorId = req.query.authorId ? Number(req.query.authorId) : undefined
	const where: any = { drawingId: id }
	if (authorId) where.authorId = authorId
	const page = Math.max(1, Number(req.query.page ?? 1))
	const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20)))
	const [total, items] = await Promise.all([
		prisma.opinion.count({ where }),
		prisma.opinion.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page-1)*pageSize, take: pageSize })
	])
	return res.json({ items, total, page, pageSize })
})

// POST /api/drawings/:id/opinions
opinionsRouter.post('/drawings/:id/opinions', requireAuth, requireRole(1), async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	const { content } = req.body as { content: string }
	if (!content) return sendError(res, 400, 'content is required', 'VALIDATION_ERROR', { missing: ['content'] })
	try {
		const created = await prisma.opinion.create({
			data: {
				drawingId: id,
				authorId: req.user!.userId,
				authorRoleLevel: req.user!.roleLevel,
				content
			}
		})
		return res.status(201).json(created)
	} catch (e) {
		return sendError(res, 400, 'invalid drawingId', 'VALIDATION_ERROR')
	}
})

// GET /api/drawings/:id/reviews
opinionsRouter.get('/drawings/:id/reviews', requireAuth, async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	const page = Math.max(1, Number(req.query.page ?? 1))
	const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20)))
	const [total, items] = await Promise.all([
		prisma.reviewRecord.count({ where: { drawingId: id } }),
		prisma.reviewRecord.findMany({ where: { drawingId: id }, orderBy: { createdAt: 'desc' }, skip: (page-1)*pageSize, take: pageSize })
	])
	return res.json({ items, total, page, pageSize })
})

// POST /api/drawings/:id/reviews
opinionsRouter.post('/drawings/:id/reviews', requireAuth, requireRole(2), async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	const { note } = req.body as { note: string }
	if (!note) return sendError(res, 400, 'note is required', 'VALIDATION_ERROR', { missing: ['note'] })
	try {
		const created = await prisma.reviewRecord.create({
			data: {
				drawingId: id,
				authorId: req.user!.userId,
				roleLevel: req.user!.roleLevel,
				note
			}
		})
		return res.status(201).json(created)
	} catch (e) {
		return sendError(res, 400, 'invalid drawingId', 'VALIDATION_ERROR')
	}
})


