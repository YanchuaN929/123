import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { getConfig } from './utils/config'
import { authRouter } from './routes/auth'
import { protectedRouter } from './routes/protected'
import { usersRouter } from './routes/users'
import { auditLogsRouter } from './routes/auditLogs'
import { albumsRouter } from './routes/albums'
import { drawingsRouter } from './routes/drawings'
import { opinionsRouter } from './routes/opinions'
import { reportsRouter } from './routes/reports'
import rateLimit from 'express-rate-limit'
import { attachRequestId } from './middleware/request_id'
import { errorHandler, sendError } from './middleware/errors'
import { requestLogger } from './middleware/logger'
import { docsRouter } from './routes/docs'
import { exposeRequestId } from './middleware/expose_request_id'

export function createServer() {
	const app = express()
	const { corsOrigin, cookieName } = getConfig()

	app.use(helmet())
	app.use(cors({ origin: corsOrigin, credentials: true }))
	app.use(attachRequestId)
	app.use(exposeRequestId)
	app.use(requestLogger)
	app.use(express.json({ limit: '1mb' }))
	app.use(cookieParser())
	app.use(rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false, handler: (req, res) => {
		const id = (req as any).requestId
		const resetSecHeader = res.getHeader('RateLimit-Reset') ?? res.getHeader('X-RateLimit-Reset')
		const resetSec = typeof resetSecHeader === 'string' ? Number(resetSecHeader) : (Array.isArray(resetSecHeader) ? Number(resetSecHeader[0]) : Number(resetSecHeader))
		const retryAfterMs = Number.isFinite(resetSec) ? resetSec * 1000 : undefined
		const details: any = {}
		if (typeof retryAfterMs === 'number') details.retryAfterMs = retryAfterMs
		if (id) details.requestId = id
		const payload: any = { error: 'Too Many Requests', code: 'RATE_LIMITED' }
		if (Object.keys(details).length > 0) payload.details = details
		return res.status(429).json(payload)
	} }))

	app.get('/api/health', async (_req, res) => {
		res.json({ ok: true })
	})

	app.use('/api/docs', docsRouter)

	app.use('/api/auth', authRouter)
	app.use('/api/protected', protectedRouter)
	app.use('/api/users', usersRouter)
	app.use('/api/audit-logs', auditLogsRouter)
	app.use('/api/albums', albumsRouter)
	app.use('/api/drawings', drawingsRouter)
	app.use('/api', opinionsRouter)
	app.use('/api/reports', reportsRouter)

	app.use((req, res) => {
		return sendError(res, 404, 'Not Found', 'NOT_FOUND')
	})

	app.use(errorHandler)

	return app
}


