import request from 'supertest'
import { createServer } from '../src/server'
import { PrismaClient } from '@prisma/client'
import { execSync } from 'child_process'
import path from 'path'

const app = createServer()
const prisma = new PrismaClient()

beforeAll(async () => {
	process.env.DATABASE_URL = process.env.DATABASE_URL || 'file:./dev.test.db'
	const backendDir = path.resolve(__dirname, '..')
	execSync('npx prisma migrate deploy', { stdio: 'inherit', cwd: backendDir })
})

afterAll(async () => {
	await prisma.$disconnect()
})

describe('albums & drawings', () => {
	it('album-create-201 and albums-list-paginated', async () => {
		const pw = 'PW1!aabb'
		const adminUsername = `admin_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: adminUsername, password: pw })
		const admin = await (prisma as any).user.findFirst({ where: { username: adminUsername } })
		await prisma.user.update({ where: { id: admin.id }, data: { roleLevel: 5 } })
		const agent = request.agent(app)
		const login = await agent.post('/api/auth/login').send({ username: adminUsername, password: pw })
		expect(login.status).toBe(200)

		const create = await agent.post('/api/albums').send({ code: 'A001', projectNo: 'P100', plant: 'PL1' })
		expect(create.status).toBe(201)
		const albumId = create.body.id

		const list = await agent.get('/api/albums?page=1&pageSize=10&projectNo=P100')
		expect(list.status).toBe(200)
		expect(Array.isArray(list.body.items)).toBe(true)
		expect(list.body.items.length).toBeGreaterThanOrEqual(1)

		const drCreate = await agent.post('/api/drawings').send({ albumId, code: 'D001', name: '图纸1', status: 'new' })
		expect(drCreate.status).toBe(201)

		const drList = await agent.get(`/api/albums/${albumId}/drawings?page=1&pageSize=10`)
		expect(drList.status).toBe(200)
		expect(Array.isArray(drList.body.items)).toBe(true)

		const drawingId = drCreate.body.id
		const drUpd = await agent.patch(`/api/drawings/${drawingId}`).send({ status: 'updated' })
		expect(drUpd.status).toBe(200)
		expect(drUpd.body.status).toBe('updated')
	})
})


