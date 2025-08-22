import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import { requireAuth, requireRole } from '../middleware/auth'
import { sendError } from '../middleware/errors'

const prisma = new PrismaClient()
export const drawingsRouter = Router()

// POST /api/drawings
drawingsRouter.post('/', requireAuth, requireRole(2), async (req, res) => {
	const { albumId, code, name, status } = req.body as { albumId: number, code: string, name: string, status: string }
	if (!albumId || !code || !name || !status) return sendError(res, 400, 'Invalid Request', 'VALIDATION_ERROR', { missing: ['albumId','code','name','status'] })
	try {
		const created = await prisma.drawing.create({ data: { albumId: Number(albumId), code, name, status } })
		return res.status(201).json(created)
	} catch (e) {
		return sendError(res, 400, 'Invalid albumId or payload', 'VALIDATION_ERROR')
	}
})

// PATCH /api/drawings/:id
drawingsRouter.patch('/:id', requireAuth, requireRole(2), async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	const { code, name, status } = req.body as { code?: string, name?: string, status?: string }
	if (!code && !name && !status) return sendError(res, 400, 'Nothing to update', 'VALIDATION_ERROR')
	try {
		const updated = await prisma.drawing.update({ where: { id }, data: { code, name, status } })
		return res.json(updated)
	} catch (e) {
		return sendError(res, 404, 'Drawing not found', 'NOT_FOUND')
	}
})


