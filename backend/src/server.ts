import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import cookieParser from 'cookie-parser'
import { getConfig } from './utils/config'
import { authRouter } from './routes/auth'
import { protectedRouter } from './routes/protected'

export function createServer() {
	const app = express()
	const { corsOrigin, cookieName } = getConfig()

	app.use(helmet())
	app.use(cors({ origin: corsOrigin, credentials: true }))
	app.use(express.json())
	app.use(cookieParser())

	app.get('/api/health', (_req, res) => {
		res.json({ ok: true })
	})

	app.use('/api/auth', authRouter)
	app.use('/api/protected', protectedRouter)

	app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
		console.error(err)
		res.status(500).json({ error: 'Internal Server Error' })
	})

	return app
}


