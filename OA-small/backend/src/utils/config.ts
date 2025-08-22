import dotenv from 'dotenv'
dotenv.config()

export function getConfig() {
	const port = Number(process.env.PORT ?? 4000)
	const jwtSecret = process.env.JWT_SECRET || 'dev_secret_change_me'
	const cookieName = process.env.COOKIE_NAME || 'oa_token'
	const cookieSecure = String(process.env.COOKIE_SECURE || 'false') === 'true'
	const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173'

	return { port, jwtSecret, cookieName, cookieSecure, corsOrigin }
}


