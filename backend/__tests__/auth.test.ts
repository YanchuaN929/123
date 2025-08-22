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

describe('health', () => {
	it('GET /api/health ok', async () => {
		const res = await request(app).get('/api/health')
		expect(res.status).toBe(200)
		expect(res.body.ok).toBe(true)
	})
})

describe('auth flow', () => {
	it('register-login-success', async () => {
		const email = `u_${Date.now()}@ex.com`
		const password = 'P@ssw0rd!'
		// register
		const r1 = await request(app).post('/api/auth/register').send({ email, password, name: 'User' })
		expect(r1.status).toBe(201)
		// login
		const agent = request.agent(app)
		const r2 = await agent.post('/api/auth/login').send({ email, password })
		expect(r2.status).toBe(200)
		expect(r2.headers['set-cookie']).toBeDefined()
		// me
		const r3 = await agent.get('/api/auth/me')
		expect(r3.status).toBe(200)
		expect(r3.body.email).toBe(email)
	})

	it('me-requires-auth-401', async () => {
		const res = await request(app).get('/api/auth/me')
		expect(res.status).toBe(401)
	})

	it('admin-update-role-200', async () => {
		// create target user
		const targetEmail = `t_${Date.now()}@ex.com`
		const pw = 'PW1!aabb'
		const tReg = await request(app).post('/api/auth/register').send({ email: targetEmail, password: pw })
		expect(tReg.status).toBe(201)
		const targetId = tReg.body.id

		// create admin and elevate via prisma
		const adminEmail = `admin_${Date.now()}@ex.com`
		await request(app).post('/api/auth/register').send({ email: adminEmail, password: pw })
		const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } })
		await prisma.user.update({ where: { id: admin.id }, data: { roleLevel: 5 } })

		// login as admin
		const agent = request.agent(app)
		const loginRes = await agent.post('/api/auth/login').send({ email: adminEmail, password: pw })
		expect(loginRes.status).toBe(200)

		// list users
		const list = await agent.get('/api/users')
		expect(list.status).toBe(200)
		expect(Array.isArray(list.body)).toBe(true)

		// update role
		const upd = await agent.patch(`/api/users/${targetId}/role`).send({ roleLevel: 3 })
		expect(upd.status).toBe(200)
		expect(upd.body.roleLevel).toBe(3)
	})

	it('login-disabled-403 and audit logs for actions', async () => {
		const pw = 'PW1!aabb'
		// create normal user
		const email = `disabled_${Date.now()}@ex.com`
		await request(app).post('/api/auth/register').send({ email, password: pw })
		const user = await prisma.user.findUniqueOrThrow({ where: { email } })

		// create admin and elevate
		const adminEmail = `admin2_${Date.now()}@ex.com`
		await request(app).post('/api/auth/register').send({ email: adminEmail, password: pw })
		const admin = await prisma.user.findUniqueOrThrow({ where: { email: adminEmail } })
		await prisma.user.update({ where: { id: admin.id }, data: { roleLevel: 5 } })

		const agent = request.agent(app)
		await agent.post('/api/auth/login').send({ email: adminEmail, password: pw })

		// disable the user
		const disableRes = await agent.patch(`/api/users/${user.id}/active`).send({ isActive: false })
		expect(disableRes.status).toBe(200)

		// login should be 403
		const login403 = await request(app).post('/api/auth/login').send({ email, password: pw })
		expect(login403.status).toBe(403)

		// reset password (should write audit)
		const rp = await agent.post(`/api/users/${user.id}/reset-password`).send({})
		expect(rp.status).toBe(200)

		// change role (should write audit)
		const role = await agent.patch(`/api/users/${user.id}/role`).send({ roleLevel: 2 })
		expect(role.status).toBe(200)

		// fetch audit logs with filter and pagination
		const logs = await agent.get('/api/audit-logs').query({ userId: admin.id, action: 'toggle_active', page: 1, pageSize: 10 })
		expect(logs.status).toBe(200)
		expect(Array.isArray(logs.body.items)).toBe(true)
		expect(logs.body.items.find((x: any) => x.action === 'toggle_active' && x.targetId === user.id)).toBeTruthy()
	})
})


