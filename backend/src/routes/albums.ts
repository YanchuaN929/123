import { Router } from 'express'
import { PrismaClient } from '@prisma/client'
import { requireAuth, requireRole } from '../middleware/auth'
import { sendError } from '../middleware/errors'

const prisma = new PrismaClient()
export const albumsRouter = Router()

// GET /api/albums?page=&pageSize=&projectNo?=&plant?=
albumsRouter.get('/', requireAuth, async (req, res) => {
	const page = Math.max(1, Number(req.query.page ?? 1))
	const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20)))
	const projectNo = (req.query.projectNo as string | undefined) || undefined
	const plant = (req.query.plant as string | undefined) || undefined

	const where: any = {}
	if (projectNo) where.projectNo = projectNo
	if (plant) where.plant = plant

	const [total, items] = await Promise.all([
		prisma.album.count({ where }),
		prisma.album.findMany({
			where,
			skip: (page - 1) * pageSize,
			take: pageSize,
			orderBy: { id: 'desc' }
		})
	])

	res.json({ page, pageSize, total, items })
})

// POST /api/albums
albumsRouter.post('/', requireAuth, requireRole(2), async (req, res) => {
	const { code, projectNo, plant } = req.body as { code: string, projectNo: string, plant: string }
	if (!code || !projectNo || !plant) return sendError(res, 400, 'Invalid Request', 'VALIDATION_ERROR', { missing: ['code','projectNo','plant'] })
	const created = await prisma.album.create({ data: { code, projectNo, plant, createdById: req.user!.userId } })
	return res.status(201).json(created)
})

// GET /api/albums/:id
albumsRouter.get('/:id', requireAuth, async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	const album = await prisma.album.findUnique({ where: { id } })
	if (!album) return sendError(res, 404, 'Album not found', 'NOT_FOUND')
	return res.json(album)
})

// GET /api/albums/:id/drawings
albumsRouter.get('/:id/drawings', requireAuth, async (req, res) => {
	const id = Number(req.params.id)
	if (!Number.isInteger(id)) return sendError(res, 400, 'Invalid id', 'VALIDATION_ERROR')
	const page = Math.max(1, Number(req.query.page ?? 1))
	const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20)))

	const [total, items] = await Promise.all([
		prisma.drawing.count({ where: { albumId: id } }),
		prisma.drawing.findMany({
			where: { albumId: id },
			skip: (page - 1) * pageSize,
			take: pageSize,
			orderBy: { id: 'desc' }
		})
	])

	return res.json({ page, pageSize, total, items })
})


