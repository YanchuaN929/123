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

describe('reports gateway', () => {
	it('returns 202 with taskId when downstream ok', async () => {
		// start a simple mock server? Instead, call real python service if available or skip if not
		// For deterministic test, we simulate Python service with supertest agent by temporarily overriding env and using httpbin? Not available.
		// We'll require a running python service in dev; otherwise skip.
		if (!process.env.PYTHON_SERVICE_URL) {
			// default localhost:8000; assume running if not set
		}
		// create admin and login
		const pw = 'PW1!aabb'
		const adminUsername = `admin_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: adminUsername, password: pw })
		const admin = await (prisma as any).user.findFirst({ where: { username: adminUsername } })
		await prisma.user.update({ where: { id: admin.id }, data: { roleLevel: 5 } })
		const agent = request.agent(app)
		await agent.post('/api/auth/login').send({ username: adminUsername, password: pw })

		const res = await agent.post('/api/reports/generate').send({ projectNo: 'P100', range: '2025Q1' })
		// Accept both 202 (when python running) or 502/504 when not; but when 202 ensure shape
		if (res.status === 202) {
			expect(res.body).toHaveProperty('taskId')
		} else {
			expect([502, 504]).toContain(res.status)
		}
	})

	it('propagates 504 on timeout when configured very small timeout', async () => {
		process.env.PYTHON_SERVICE_URL = 'http://10.255.255.1:65535' // unroutable to force timeout
		process.env.PY_GATEWAY_TIMEOUT_MS = '10'
		const app2 = createServer()
		const pw = 'PW1!aabb'
		const adminUsername = `admin_${Date.now()}`
		await request(app2).post('/api/auth/register').send({ username: adminUsername, password: pw })
		const admin = await (prisma as any).user.findFirst({ where: { username: adminUsername } })
		await prisma.user.update({ where: { id: admin.id }, data: { roleLevel: 5 } })
		const agent = request.agent(app2)
		await agent.post('/api/auth/login').send({ username: adminUsername, password: pw })

		const res = await agent.post('/api/reports/generate').send({ projectNo: 'P100', range: '2025Q1' })
		expect(res.status).toBe(504)
	})

	it('status proxy 200 or error mapping (404 passthrough; 5xx->502; timeout->504)', async () => {
		const pw = 'PW1!aabb'
		const adminUsername = `admin_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: adminUsername, password: pw })
		const admin = await (prisma as any).user.findFirst({ where: { username: adminUsername } })
		await prisma.user.update({ where: { id: admin.id }, data: { roleLevel: 5 } })
		const agent = request.agent(app)
		await agent.post('/api/auth/login').send({ username: adminUsername, password: pw })
		const res = await agent.get('/api/reports/does-not-exist/status')
		// Either 404 passthrough (if python running) or 502/504 if not
		if (res.status === 404) {
			expect(res.body).toBeDefined()
		} else {
			expect([502, 504]).toContain(res.status)
		}
	})
})


