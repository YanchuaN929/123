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

describe('Self Profile and Custom Password', () => {
	let normalUserAgent: any
	let normalUserId: number
	let adminAgent: any
	let adminId: number

	beforeAll(async () => {
		// 创建普通用户
		const normalPw = 'PW1!aabb'
		const normalUsername = `normal_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: normalUsername, password: normalPw })
		const normalUser = await (prisma as any).user.findUnique({ where: { username: normalUsername } })
		normalUserId = normalUser.id
		
		// 登录普通用户
		normalUserAgent = request.agent(app)
		await normalUserAgent.post('/api/auth/login').send({ username: normalUsername, password: normalPw })
		
		// 创建管理员
		const adminPw = 'PW1!aabb'
		const adminUsername = `admin_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: adminUsername, password: adminPw })
		const admin = await (prisma as any).user.findUnique({ where: { username: adminUsername } })
		adminId = admin.id
		await prisma.user.update({ where: { id: adminId }, data: { roleLevel: 5 } })
		
		// 登录管理员
		adminAgent = request.agent(app)
		await adminAgent.post('/api/auth/login').send({ username: adminUsername, password: adminPw })
	})

	afterAll(async () => {
		// 清理测试数据
		await prisma.auditLog.deleteMany({ where: { userId: { in: [normalUserId, adminId] } } })
		await prisma.user.deleteMany({ where: { id: { in: [normalUserId, adminId] } } })
	})

	describe('PATCH /api/me - me-patch-name-200', () => {
		it('普通用户可以更新自己的姓名', async () => {
			const res = await normalUserAgent.patch('/api/me').send({
				name: '测试姓名'
			})
			
			expect(res.status).toBe(200)
			expect(res.body).toHaveProperty('id', normalUserId)
			expect(res.body).toHaveProperty('username')
			expect(res.body).toHaveProperty('name', '测试姓名')
			expect(res.body).toHaveProperty('roleLevel')
			
			// 验证数据库已更新
			const user = await prisma.user.findUnique({ where: { id: normalUserId } })
			expect(user?.name).toBe('测试姓名')
		})

		it('可以清空姓名', async () => {
			const res = await normalUserAgent.patch('/api/me').send({
				name: ''
			})
			
			expect(res.status).toBe(200)
			expect(res.body.name).toBeNull()
		})
	})

	describe('POST /api/auth/change-password - change-password-200-and-401', () => {
		it('使用正确的旧密码可以成功修改', async () => {
			const res = await normalUserAgent.post('/api/auth/change-password').send({
				oldPassword: 'PW1!aabb',
				newPassword: 'NewPW1!aabb'
			})
			
			expect(res.status).toBe(200)
			expect(res.body).toEqual({ ok: true })
			
			// 验证新密码可以登录
			const loginRes = await request(app).post('/api/auth/login').send({
				username: (await prisma.user.findUnique({ where: { id: normalUserId } }))!.username,
				password: 'NewPW1!aabb'
			})
			expect(loginRes.status).toBe(200)
			
			// 恢复密码
			await normalUserAgent.post('/api/auth/change-password').send({
				oldPassword: 'NewPW1!aabb',
				newPassword: 'PW1!aabb'
			})
		})

		it('允许将密码设置为password', async () => {
			const res = await normalUserAgent.post('/api/auth/change-password').send({
				oldPassword: 'PW1!aabb',
				newPassword: 'password'
			})
			
			expect(res.status).toBe(200)
			expect(res.body).toEqual({ ok: true })
			
			// 恢复密码
			await normalUserAgent.post('/api/auth/change-password').send({
				oldPassword: 'password',
				newPassword: 'PW1!aabb'
			})
		})

		it('使用错误的旧密码返回401', async () => {
			const res = await normalUserAgent.post('/api/auth/change-password').send({
				oldPassword: 'WrongPassword',
				newPassword: 'NewPW1!aabb'
			})
			
			expect(res.status).toBe(401)
			expect(res.body).toHaveProperty('error', 'wrong_old_password')
			expect(res.body).toHaveProperty('code', 'UNAUTHORIZED')
		})

		it('缺少必填字段返回400', async () => {
			const res = await normalUserAgent.post('/api/auth/change-password').send({
				oldPassword: 'PW1!aabb'
			})
			
			expect(res.status).toBe(400)
			expect(res.body).toHaveProperty('code', 'VALIDATION_ERROR')
		})

		it('弱密码返回400', async () => {
			const res = await normalUserAgent.post('/api/auth/change-password').send({
				oldPassword: 'PW1!aabb',
				newPassword: 'weak'
			})
			
			expect(res.status).toBe(400)
			expect(res.body).toHaveProperty('error', 'weak_password')
		})
	})

	describe('POST /api/users - user-create-with-password-200', () => {
		it('管理员可以创建用户并指定密码', async () => {
			const username = `user_pw_${Date.now()}`
			const customPassword = 'CustomPW1!aabb'
			
			const res = await adminAgent.post('/api/users').send({
				username,
				roleLevel: 2,
				name: '自定义密码用户',
				password: customPassword
			})
			
			expect(res.status).toBe(200)
			expect(res.body).toHaveProperty('id')
			expect(res.body).toHaveProperty('username', username)
			expect(res.body).toHaveProperty('initialPassword', customPassword)
			
			// 验证可以用自定义密码登录
			const loginRes = await request(app).post('/api/auth/login').send({
				username,
				password: customPassword
			})
			expect(loginRes.status).toBe(200)
			
			// 清理
			await prisma.user.delete({ where: { id: res.body.id } })
		})

		it('不指定密码则使用默认password', async () => {
			const username = `user_def_${Date.now()}`
			
			const res = await adminAgent.post('/api/users').send({
				username,
				roleLevel: 2
			})
			
			expect(res.status).toBe(200)
			expect(res.body).toHaveProperty('initialPassword', 'password')
			
			// 验证可以用password登录
			const loginRes = await request(app).post('/api/auth/login').send({
				username,
				password: 'password'
			})
			expect(loginRes.status).toBe(200)
			
			// 清理
			await prisma.user.delete({ where: { id: res.body.id } })
		})

		it('空白密码使用默认password', async () => {
			const username = `user_blank_${Date.now()}`
			
			const res = await adminAgent.post('/api/users').send({
				username,
				roleLevel: 2,
				password: '   '
			})
			
			expect(res.status).toBe(200)
			expect(res.body).toHaveProperty('initialPassword', 'password')
			
			// 清理
			await prisma.user.delete({ where: { id: res.body.id } })
		})
	})

	describe('POST /api/users/batch - user-batch-create-with-and-without-password-200', () => {
		it('批量创建支持每行自定义密码', async () => {
			const username1 = `batch_pw1_${Date.now()}`
			const username2 = `batch_pw2_${Date.now()}`
			const username3 = `batch_def_${Date.now()}`
			
			const res = await adminAgent.post('/api/users/batch').send({
				items: [
					{ username: username1, roleLevel: 2, name: '用户1', password: 'Custom1!PW' },
					{ username: username2, roleLevel: 2, name: '用户2', password: 'Custom2!PW' },
					{ username: username3, roleLevel: 2, name: '用户3' } // 无password
				]
			})
			
			expect(res.status).toBe(200)
			expect(res.body.created).toBe(3)
			expect(res.body.results).toHaveLength(3)
			
			// 验证第一个用户的密码
			const user1 = res.body.results.find((r: any) => r.username === username1)
			expect(user1.ok).toBe(true)
			expect(user1.initialPassword).toBe('Custom1!PW')
			
			const login1 = await request(app).post('/api/auth/login').send({
				username: username1,
				password: 'Custom1!PW'
			})
			expect(login1.status).toBe(200)
			
			// 验证第二个用户的密码
			const user2 = res.body.results.find((r: any) => r.username === username2)
			expect(user2.initialPassword).toBe('Custom2!PW')
			
			// 验证第三个用户使用默认密码
			const user3 = res.body.results.find((r: any) => r.username === username3)
			expect(user3.initialPassword).toBe('password')
			
			const login3 = await request(app).post('/api/auth/login').send({
				username: username3,
				password: 'password'
			})
			expect(login3.status).toBe(200)
			
			// 清理
			await prisma.user.deleteMany({
				where: { username: { in: [username1, username2, username3] } }
			})
		})

		it('空白密码使用默认password', async () => {
			const username = `batch_blank_${Date.now()}`
			
			const res = await adminAgent.post('/api/users/batch').send({
				items: [
					{ username, roleLevel: 2, password: '  ' }
				]
			})
			
			expect(res.status).toBe(200)
			expect(res.body.results[0].initialPassword).toBe('password')
			
			// 清理
			await prisma.user.delete({ where: { id: res.body.results[0].id } })
		})
	})
})

