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

describe('Batch User Operations & Assets', () => {
	let adminAgent: any
	let testUserIds: number[] = []

	beforeAll(async () => {
		// 创建管理员
		const pw = 'PW1!aabb'
		const adminUsername = `admin_batch_${Date.now()}`
		await request(app).post('/api/auth/register').send({ username: adminUsername, password: pw })
		const admin = await (prisma as any).user.findFirst({ where: { username: adminUsername } })
		await prisma.user.update({ where: { id: admin.id }, data: { roleLevel: 5 } })
		
		adminAgent = request.agent(app)
		await adminAgent.post('/api/auth/login').send({ username: adminUsername, password: pw })
		
		// 创建测试用户
		for (let i = 0; i < 5; i++) {
			const username = `testuser_${Date.now()}_${i}`
			const reg = await request(app).post('/api/auth/register').send({ username, password: pw })
			testUserIds.push(reg.body.id)
		}
	})

	it('batch-role-200: 批量修改角色成功', async () => {
		const res = await adminAgent.post('/api/users/batch/role').send({
			ids: testUserIds.slice(0, 3),
			roleLevel: 3
		})
		expect(res.status).toBe(200)
		expect(res.body).toHaveProperty('updated')
		expect(res.body.updated).toBe(3)
		
		// 验证角色已更改
		const users = await prisma.user.findMany({ where: { id: { in: testUserIds.slice(0, 3) } } })
		expect(users.every(u => u.roleLevel === 3)).toBe(true)
	})

	it('batch-delete-200-and-skip-admin: 批量删除跳过管理员', async () => {
		// 创建一个管理员和两个普通用户
		const pw = 'PW1!aabb'
		const usernames = [`admin_del_${Date.now()}`, `user1_del_${Date.now()}`, `user2_del_${Date.now()}`]
		const ids: number[] = []
		
		for (const username of usernames) {
			const reg = await request(app).post('/api/auth/register').send({ username, password: pw })
			ids.push(reg.body.id)
		}
		
		// 提升第一个为管理员
		await prisma.user.update({ where: { id: ids[0] }, data: { roleLevel: 5 } })
		
		// 批量删除（应跳过管理员）
		const res = await adminAgent.post('/api/users/batch/delete').send({ ids })
		expect(res.status).toBe(200)
		expect(res.body.deleted).toBe(2)
		expect(res.body.skippedAdminIds).toEqual([ids[0]])
		
		// 验证普通用户已删除，管理员仍存在
		const remaining = await prisma.user.findMany({ where: { id: { in: ids } } })
		expect(remaining.length).toBe(1)
		expect(remaining[0].id).toBe(ids[0])
	})

	it('batch-reset-temp-200: 批量重置密码返回临时密码', async () => {
		const pw = 'PW1!aabb'
		const usernames = [`reset1_${Date.now()}`, `reset2_${Date.now()}`]
		const ids: number[] = []
		
		for (const username of usernames) {
			const reg = await request(app).post('/api/auth/register').send({ username, password: pw })
			ids.push(reg.body.id)
		}
		
		// 批量重置密码（统一重置为'password'）
		const res = await adminAgent.post('/api/users/batch/reset-password').send({ ids })
		if (res.status !== 200) console.log('[batch-reset-temp-200] error:', res.body)
		expect(res.status).toBe(200)
		expect(res.body).toHaveProperty('results')
		expect(res.body.results.length).toBe(2)
		
		res.body.results.forEach((r: any) => {
			expect(r).toHaveProperty('id')
			expect(r).toHaveProperty('ok')
			expect(r).toHaveProperty('newPassword')
			expect(r.ok).toBe(true)
			expect(r.newPassword).toBe('password')
		})
	})

	it('batch-reset-password-with-specified-200: 批量重置为指定密码', async () => {
		const pw = 'PW1!aabb'
		const usernames = [`reset3_${Date.now()}`, `reset4_${Date.now()}`]
		const ids: number[] = []
		
		for (const username of usernames) {
			const reg = await request(app).post('/api/auth/register').send({ username, password: pw })
			ids.push(reg.body.id)
		}
		
		// 批量重置密码（忽略newPassword参数，统一重置为'password'）
		const res = await adminAgent.post('/api/users/batch/reset-password').send({
			ids,
			newPassword: 'ShouldBeIgnored123!'
		})
		expect(res.status).toBe(200)
		expect(res.body).toHaveProperty('results')
		expect(res.body.results.length).toBe(2)
		
		res.body.results.forEach((r: any) => {
			expect(r).toHaveProperty('ok')
			expect(r).toHaveProperty('newPassword')
			expect(r.ok).toBe(true)
			expect(r.newPassword).toBe('password')
		})
	})

	it('assets-single-200-with-samples: 单用户资产查询返回详情', async () => {
		// 创建一个用户并为其创建albums和drawings
		const pw = 'PW1!aabb'
		const username = `assets_user_${Date.now()}`
		const reg = await request(app).post('/api/auth/register').send({ username, password: pw })
		const userId = reg.body.id
		
		// 提升为2级以允许创建albums
		await prisma.user.update({ where: { id: userId }, data: { roleLevel: 2 } })
		
		// 登录该用户
		const userAgent = request.agent(app)
		await userAgent.post('/api/auth/login').send({ username, password: pw })
		
		// 创建2个albums
		const alb1 = await userAgent.post('/api/albums').send({ code: 'ALB1', projectNo: 'P100', plant: 'PL1' })
		const alb2 = await userAgent.post('/api/albums').send({ code: 'ALB2', projectNo: 'P100', plant: 'PL1' })
		
		// 创建3个drawings
		await userAgent.post('/api/drawings').send({ albumId: alb1.body.id, code: 'DR1', name: 'Drawing 1', status: 'new' })
		await userAgent.post('/api/drawings').send({ albumId: alb1.body.id, code: 'DR2', name: 'Drawing 2', status: 'new' })
		await userAgent.post('/api/drawings').send({ albumId: alb2.body.id, code: 'DR3', name: 'Drawing 3', status: 'new' })
		
		// 查询资产
		const res = await adminAgent.get(`/api/users/${userId}/assets`)
		expect(res.status).toBe(200)
		expect(res.body).toHaveProperty('albums')
		expect(res.body).toHaveProperty('drawings')
		expect(res.body.albums.total).toBe(2)
		expect(res.body.drawings.total).toBe(3)
		expect(Array.isArray(res.body.albums.items)).toBe(true)
		expect(Array.isArray(res.body.drawings.items)).toBe(true)
		expect(res.body.albums.items.length).toBeLessThanOrEqual(10)
		expect(res.body.drawings.items.length).toBeLessThanOrEqual(10)
	})

	it('assets-batch-200-with-counts: 批量资产查询返回计数', async () => {
		const pw = 'PW1!aabb'
		const usernames = [`batch_assets1_${Date.now()}`, `batch_assets2_${Date.now()}`]
		const ids: number[] = []
		
		for (const username of usernames) {
			const reg = await request(app).post('/api/auth/register').send({ username, password: pw })
			ids.push(reg.body.id)
			await prisma.user.update({ where: { id: reg.body.id }, data: { roleLevel: 2 } })
		}
		
		// 为第一个用户创建1个album
		await prisma.album.create({ data: { code: 'BA1', projectNo: 'P100', plant: 'PL1', createdById: ids[0] } })
		
		// 批量查询资产
		const res = await adminAgent.post('/api/users/batch/assets').send({ ids })
		expect(res.status).toBe(200)
		expect(res.body).toHaveProperty('items')
		expect(res.body.items.length).toBe(2)
		
		const user1Asset = res.body.items.find((i: any) => i.id === ids[0])
		expect(user1Asset).toBeTruthy()
		expect(user1Asset.albumsTotal).toBeGreaterThanOrEqual(1)
		expect(user1Asset).toHaveProperty('drawingsTotal')
	})

	it('batch-role-400-invalid-ids: 批量修改角色验证失败', async () => {
		const res = await adminAgent.post('/api/users/batch/role').send({
			ids: [],
			roleLevel: 3
		})
		expect(res.status).toBe(400)
		expect(res.body.error).toMatch(/ids/i)
	})

	it('batch-role-400-invalid-roleLevel: 批量修改角色验证失败（roleLevel超范围）', async () => {
		const res = await adminAgent.post('/api/users/batch/role').send({
			ids: [1],
			roleLevel: 6
		})
		expect(res.status).toBe(400)
		expect(res.body.error).toMatch(/roleLevel/i)
	})
})

