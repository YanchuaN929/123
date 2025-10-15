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

describe('User Creation', () => {
	let adminAgent: any
	let adminId: number

	beforeAll(async () => {
		// 创建管理员用户
		const pw = 'PW1!aabb'
		const adminUsername = `admin_create_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: adminUsername, password: pw })
		const admin = await (prisma as any).user.findUnique({ where: { username: adminUsername } })
		adminId = admin.id
		await prisma.user.update({ where: { id: adminId }, data: { roleLevel: 5 } })
		
		// 登录管理员
		adminAgent = request.agent(app)
		await adminAgent.post('/api/auth/login').send({ username: adminUsername, password: pw })
	})

	afterAll(async () => {
		// 清理测试数据（先删除外键关联的审计日志）
		await prisma.auditLog.deleteMany({ where: { userId: adminId } })
		await prisma.user.deleteMany({ where: { id: adminId } })
	})

	describe('POST /api/users - 单用户创建', () => {
		it('user-create-200-admin-only: 管理员可创建单个用户', async () => {
			const username = `newuser_${Date.now()}`
			const res = await adminAgent.post('/api/users').send({
				username,
				roleLevel: 2,
				name: '测试用户'
			})
			
			expect(res.status).toBe(200)
			expect(res.body).toMatchObject({
				username,
				roleLevel: 2,
				name: '测试用户',
				initialPassword: 'password'
			})
			expect(res.body.id).toBeDefined()
			
			// 验证审计日志
			const auditLog = await prisma.auditLog.findFirst({
				where: { action: 'create_user', targetId: res.body.id }
			})
			expect(auditLog).toBeTruthy()
			expect(auditLog?.result).toBe('success')
			
			// 清理
			await prisma.user.delete({ where: { id: res.body.id } })
		})

		it('user-create-409-username-exists: username已存在返回409', async () => {
			const username = `duplicate_${Date.now()}`
			
			// 创建第一个用户
			const res1 = await adminAgent.post('/api/users').send({
				username,
				roleLevel: 2
			})
			expect(res1.status).toBe(200)
			
			// 尝试创建重复username
			const res2 = await adminAgent.post('/api/users').send({
				username,
				roleLevel: 3
			})
			expect(res2.status).toBe(409)
			expect(res2.body.error).toMatch(/already exists/i)
			expect(res2.body.code).toBe('CONFLICT')
			
			// 清理
			await prisma.user.delete({ where: { id: res1.body.id } })
		})

		it('user-create-400-missing-username: 缺少username返回400', async () => {
			const res = await adminAgent.post('/api/users').send({
				roleLevel: 2
			})
			expect(res.status).toBe(400)
			expect(res.body.code).toBe('VALIDATION_ERROR')
		})

		it('user-create-400-invalid-roleLevel: roleLevel超范围返回400', async () => {
			const res = await adminAgent.post('/api/users').send({
				username: `test_${Date.now()}`,
				roleLevel: 6
			})
			expect(res.status).toBe(400)
			expect(res.body.code).toBe('VALIDATION_ERROR')
		})
	})

	describe('POST /api/users/batch - 批量用户创建', () => {
		it('user-batch-create-200-partial-success: 部分成功，逐条返回结果', async () => {
			const username1 = `batch1_${Date.now()}`
			const username2 = `batch2_${Date.now()}`
			const existingUsername = `existing_${Date.now()}`
			
			// 预先创建一个用户，用于测试冲突
			const existingUser = await adminAgent.post('/api/users').send({
				username: existingUsername,
				roleLevel: 1
			})
			expect(existingUser.status).toBe(200)
			
			// 批量创建（包含一个已存在的username）
			const res = await adminAgent.post('/api/users/batch').send({
				items: [
					{ username: username1, roleLevel: 2, name: '批量用户1' },
					{ username: username2, roleLevel: 3 },
					{ username: existingUsername, roleLevel: 4 } // 冲突
				]
			})
			
			expect(res.status).toBe(200)
			expect(res.body.created).toBe(2)
			expect(res.body.results).toHaveLength(3)
			
			// 验证成功的条目
			const success1 = res.body.results.find((r: any) => r.username === username1)
			expect(success1.ok).toBe(true)
			expect(success1.initialPassword).toBe('password')
			expect(success1.id).toBeDefined()
			
			// 验证冲突的条目
			const conflict = res.body.results.find((r: any) => r.username === existingUsername)
			expect(conflict.ok).toBe(false)
			expect(conflict.error.code).toBe('CONFLICT')
			expect(conflict.error.details.reason).toBe('username_exists')
			
			// 清理
			await prisma.user.delete({ where: { id: existingUser.body.id } })
			await prisma.user.delete({ where: { id: success1.id } })
			const success2 = res.body.results.find((r: any) => r.username === username2)
			await prisma.user.delete({ where: { id: success2.id } })
		})

		it('user-batch-create-400-invalid-roleLevel: roleLevel无效返回400', async () => {
			const res = await adminAgent.post('/api/users/batch').send({
				items: [
					{ username: `test_${Date.now()}`, roleLevel: 10 }
				]
			})
			expect(res.status).toBe(400)
			expect(res.body.code).toBe('VALIDATION_ERROR')
			expect(res.body.error).toMatch(/roleLevel/)
		})

		it('user-batch-create-400-empty-items: items为空返回400', async () => {
			const res = await adminAgent.post('/api/users/batch').send({
				items: []
			})
			expect(res.status).toBe(400)
			expect(res.body.code).toBe('VALIDATION_ERROR')
		})

		it('user-batch-create-skip-duplicates: 同批内重复username跳过', async () => {
			const username = `dup_${Date.now()}`
			
			const res = await adminAgent.post('/api/users/batch').send({
				items: [
					{ username, roleLevel: 2, name: '第一次' },
					{ username, roleLevel: 3, name: '重复' },
					{ username, roleLevel: 4, name: '又重复' }
				]
			})
			
			expect(res.status).toBe(200)
			expect(res.body.created).toBe(1)
			expect(res.body.results).toHaveLength(1)
			expect(res.body.skipped).toHaveLength(2)
			expect(res.body.skipped[0].reason).toBe('duplicate_in_batch')
			
			// 清理
			const createdUser = res.body.results[0]
			await prisma.user.delete({ where: { id: createdUser.id } })
		})

		it('audit-log-on-create-written: 创建用户写入审计日志', async () => {
			const username = `audit_${Date.now()}`
			
			const res = await adminAgent.post('/api/users').send({
				username,
				roleLevel: 2
			})
			expect(res.status).toBe(200)
			
			// 验证审计日志
			const auditLog = await prisma.auditLog.findFirst({
				where: {
					action: 'create_user',
					resource: 'user',
					targetId: res.body.id,
					userId: adminId
				}
			})
			expect(auditLog).toBeTruthy()
			expect(auditLog?.result).toBe('success')
			
			// 清理
			await prisma.user.delete({ where: { id: res.body.id } })
		})
	})
})

