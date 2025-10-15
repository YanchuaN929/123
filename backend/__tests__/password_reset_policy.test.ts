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

describe('Password Reset Policy', () => {
	let adminAgent: any
	let adminId: number
	let testUserId: number

	beforeAll(async () => {
		// 创建管理员用户
		const pw = 'PW1!aabb'
		const adminUsername = `admin_reset_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: adminUsername, password: pw })
		const admin = await (prisma as any).user.findUnique({ where: { username: adminUsername } })
		adminId = admin.id
		await prisma.user.update({ where: { id: adminId }, data: { roleLevel: 5 } })
		
		// 登录管理员
		adminAgent = request.agent(app)
		await adminAgent.post('/api/auth/login').send({ username: adminUsername, password: pw })
		
		// 创建测试用户
		const testUsername = `test_${Date.now()}`
		const testUser = await (prisma as any).user.create({
			data: {
				username: testUsername,
				passwordHash: await require('bcryptjs').hash('oldPassword', 10),
				roleLevel: 2,
				isActive: true
			}
		})
		testUserId = testUser.id
	})

	afterAll(async () => {
		// 清理测试数据
		await prisma.auditLog.deleteMany({ where: { userId: adminId } })
		await prisma.user.deleteMany({ where: { id: { in: [adminId, testUserId] } } })
	})

	describe('GET /api/users - users-list-no-password-hash', () => {
		it('响应不包含passwordHash字段', async () => {
			const res = await adminAgent.get('/api/users')
			expect(res.status).toBe(200)
			
			// 验证是数组或分页格式
			let users = Array.isArray(res.body) ? res.body : res.body.items
			expect(Array.isArray(users)).toBe(true)
			expect(users.length).toBeGreaterThan(0)
			
			// 验证每个用户对象都不包含passwordHash
			users.forEach((user: any) => {
				expect(user.passwordHash).toBeUndefined()
				expect(user).toHaveProperty('id')
				expect(user).toHaveProperty('username')
				expect(user).toHaveProperty('roleLevel')
			})
		})
	})

	describe('POST /api/users/:id/reset-password - reset-password-returns-password', () => {
		it('统一返回newPassword为password', async () => {
			const res = await adminAgent.post(`/api/users/${testUserId}/reset-password`).send({})
			expect(res.status).toBe(200)
			expect(res.body).toEqual({
				ok: true,
				newPassword: 'password'
			})
			
			// 验证密码确实被重置为'password'
			const updatedUser = await prisma.user.findUnique({ where: { id: testUserId } })
			expect(updatedUser).toBeTruthy()
			
			// 尝试用新密码登录
			const loginRes = await request(app).post('/api/auth/login').send({
				username: updatedUser!.username,
				password: 'password'
			})
			expect(loginRes.status).toBe(200)
		})

		it('忽略传入的newPassword参数', async () => {
			const res = await adminAgent.post(`/api/users/${testUserId}/reset-password`).send({
				newPassword: 'ShouldBeIgnored123!'
			})
			expect(res.status).toBe(200)
			expect(res.body).toEqual({
				ok: true,
				newPassword: 'password'
			})
			
			// 验证密码是'password'而不是传入的值
			const loginRes = await request(app).post('/api/auth/login').send({
				username: (await prisma.user.findUnique({ where: { id: testUserId } }))!.username,
				password: 'password'
			})
			expect(loginRes.status).toBe(200)
		})
	})

	describe('POST /api/users/batch/reset-password - batch-reset-password-returns-passwords', () => {
		let batchTestUserIds: number[]

		beforeAll(async () => {
			// 创建几个测试用户
			const users = await Promise.all([
				prisma.user.create({
					data: {
						username: `batch1_${Date.now()}`,
						passwordHash: await require('bcryptjs').hash('old1', 10),
						roleLevel: 1,
						isActive: true
					}
				}),
				prisma.user.create({
					data: {
						username: `batch2_${Date.now()}`,
						passwordHash: await require('bcryptjs').hash('old2', 10),
						roleLevel: 1,
						isActive: true
					}
				})
			])
			batchTestUserIds = users.map(u => u.id)
		})

		afterAll(async () => {
			await prisma.user.deleteMany({ where: { id: { in: batchTestUserIds } } })
		})

		it('批量重置所有用户密码为password', async () => {
			const res = await adminAgent.post('/api/users/batch/reset-password').send({
				ids: batchTestUserIds
			})
			expect(res.status).toBe(200)
			expect(res.body.results).toHaveLength(2)
			
			res.body.results.forEach((result: any) => {
				expect(result.ok).toBe(true)
				expect(result.newPassword).toBe('password')
				expect(batchTestUserIds).toContain(result.id)
			})
			
			// 验证所有用户都可以用'password'登录
			const users = await prisma.user.findMany({
				where: { id: { in: batchTestUserIds } }
			})
			
			for (const user of users) {
				const loginRes = await request(app).post('/api/auth/login').send({
					username: user.username,
					password: 'password'
				})
				expect(loginRes.status).toBe(200)
			}
		})

		it('忽略传入的newPassword参数', async () => {
			const res = await adminAgent.post('/api/users/batch/reset-password').send({
				ids: batchTestUserIds,
				newPassword: 'ShouldBeIgnored123!'
			})
			expect(res.status).toBe(200)
			expect(res.body.results).toHaveLength(2)
			
			res.body.results.forEach((result: any) => {
				expect(result.newPassword).toBe('password')
			})
		})
	})
})

