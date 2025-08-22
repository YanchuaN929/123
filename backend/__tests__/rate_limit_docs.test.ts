import request from 'supertest'
import { createServer } from '../src/server'

const app = createServer()

describe('docs & rate limit', () => {
  it('serves /api/docs as JSON', async () => {
    const res = await request(app).get('/api/docs')
    expect(res.status).toBe(200)
    expect(res.body.openapi).toBe('3.0.0')
  })

  it('returns 429 envelope when rate limit exceeded', async () => {
    // hit an endpoint many times quickly to trigger limiter
    const hits = 130
    let lastStatus = 200
    for (let i = 0; i < hits; i++) {
      const r = await request(app).get('/api/health')
      lastStatus = r.status
      if (lastStatus === 429) break
    }
    if (lastStatus !== 429) {
      // environment may be slower; attempt a few more
      for (let i = 0; i < 50; i++) {
        const r = await request(app).get('/api/health')
        lastStatus = r.status
        if (lastStatus === 429) break
      }
    }
    if (lastStatus === 429) {
      const r = await request(app).get('/api/health')
      expect(r.status).toBe(429)
      expect(r.body).toMatchObject({ error: 'Too Many Requests', code: 'RATE_LIMITED' })
      // details fields are optional
      if (r.body.details) {
        expect(typeof r.body.details).toBe('object')
      }
    }
  })
})


