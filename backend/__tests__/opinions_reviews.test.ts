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

describe('opinions & review records', () => {
	it('opinion-create-201, opinions-list-by-drawing, my-opinions-filter, my-opinions-endpoint, review-records', async () => {
		const pw = 'PW1!aabb'
		// create admin
		const adminUsername = `admin_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: adminUsername, password: pw })
		const admin = await (prisma as any).user.findFirst({ where: { username: adminUsername } })
		await prisma.user.update({ where: { id: admin.id }, data: { roleLevel: 5 } })
		const adminAgent = request.agent(app)
		await adminAgent.post('/api/auth/login').send({ username: adminUsername, password: pw })

		// create album + drawing
		const albumRes = await adminAgent.post('/api/albums').send({ code: 'A100', projectNo: 'P200', plant: 'PL2' })
		expect(albumRes.status).toBe(201)
		const albumId = albumRes.body.id
		const drawingRes = await adminAgent.post('/api/drawings').send({ albumId, code: 'D200', name: '图纸200', status: 'new' })
		expect(drawingRes.status).toBe(201)
		const drawingId = drawingRes.body.id

		// create normal user and add opinion
		const userUsername = `u_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: userUsername, password: pw })
		const user = await (prisma as any).user.findFirst({ where: { username: userUsername } })
		const userAgent = request.agent(app)
		await userAgent.post('/api/auth/login').send({ username: userUsername, password: pw })

		const opCreate = await userAgent.post(`/api/drawings/${drawingId}/opinions`).send({ content: '看法1' })
		expect(opCreate.status).toBe(201)

		const listAll = await userAgent.get(`/api/drawings/${drawingId}/opinions?page=1&pageSize=10`)
		expect(listAll.status).toBe(200)
		expect(Array.isArray(listAll.body.items)).toBe(true)
		expect(listAll.body.items.length).toBeGreaterThanOrEqual(1)
		expect(listAll.body).toMatchObject({ page: 1, pageSize: 10 })

		const listMine = await userAgent.get(`/api/drawings/${drawingId}/opinions?authorId=${user.id}&page=1&pageSize=10`)
		expect(listMine.status).toBe(200)
		expect(Array.isArray(listMine.body.items)).toBe(true)
		expect(listMine.body.items.every((o: any) => o.authorId === user.id)).toBe(true)

		// /api/my/opinions should return only current user's opinions with pagination
		const myEmpty = await adminAgent.get('/api/my/opinions?page=1&pageSize=10')
		expect(myEmpty.status).toBe(200)
		expect(Array.isArray(myEmpty.body.items)).toBe(true)
		// admin likely has no opinions yet


		// single-page: currently user has 1 opinion
		const mySingle = await userAgent.get('/api/my/opinions?page=1&pageSize=10')
		expect(mySingle.status).toBe(200)
		expect(Array.isArray(mySingle.body.items)).toBe(true)
		expect(mySingle.body.items.length).toBeGreaterThanOrEqual(1)
		expect(mySingle.body.total).toBeGreaterThanOrEqual(1)
		expect(mySingle.body.total).toBeLessThanOrEqual(10)
		expect(mySingle.body.items.every((o: any) => o.authorId === user.id)).toBe(true)

		// create more opinions to ensure multi-page
		for (let i = 0; i < 15; i++) {
			await userAgent.post(`/api/drawings/${drawingId}/opinions`).send({ content: `更多意见${i}` })
		}

		const myList = await userAgent.get('/api/my/opinions?page=1&pageSize=10')
		expect(myList.status).toBe(200)
		expect(Array.isArray(myList.body.items)).toBe(true)
		expect(myList.body.items.length).toBeGreaterThanOrEqual(1)
		expect(myList.body.items.every((o: any) => o.authorId === user.id)).toBe(true)

		const myPage2 = await userAgent.get('/api/my/opinions?page=2&pageSize=10')
		expect(myPage2.status).toBe(200)
		expect(Array.isArray(myPage2.body.items)).toBe(true)
		expect(myPage2.body.items.length).toBeGreaterThanOrEqual(1)
		expect(myPage2.body.items.length).toBeLessThanOrEqual(10)
		expect(myPage2.body.total).toBeGreaterThanOrEqual(16)
		expect(myPage2.body.items.every((o: any) => o.authorId === user.id)).toBe(true)

		// review records by admin
		const rvCreate = await adminAgent.post(`/api/drawings/${drawingId}/reviews`).send({ note: '校审通过' })
		expect(rvCreate.status).toBe(201)

		const rvList = await adminAgent.get(`/api/drawings/${drawingId}/reviews?page=1&pageSize=10`)
		expect(rvList.status).toBe(200)
		expect(Array.isArray(rvList.body.items)).toBe(true)
		expect(rvList.body.items.length).toBeGreaterThanOrEqual(1)
	})
})


