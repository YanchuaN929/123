import request from 'supertest'
import { createServer } from '../src/server'

const app = createServer()

describe('health', () => {
	it('GET /api/health ok', async () => {
		const res = await request(app).get('/api/health')
		expect(res.status).toBe(200)
		expect(res.body.ok).toBe(true)
	})
})


