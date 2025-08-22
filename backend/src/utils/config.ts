import dotenv from 'dotenv'
dotenv.config()

export function getConfig() {
	const port = Number(process.env.PORT ?? 4000)
	const jwtSecret = process.env.JWT_SECRET || 'dev_secret_change_me'
	const cookieName = process.env.COOKIE_NAME || 'oa_token'
	const cookieSecure = String(process.env.COOKIE_SECURE || 'false') === 'true'
	const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173'
	const pythonServiceUrl = process.env.PYTHON_SERVICE_URL || 'http://localhost:8000'
	const pythonGatewayTimeoutMs = Number(process.env.PY_GATEWAY_TIMEOUT_MS || 5000)
	const rateLimitWindowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000)
	const rateLimitMax = Number(process.env.RATE_LIMIT_MAX || 120)

	return { port, jwtSecret, cookieName, cookieSecure, corsOrigin, pythonServiceUrl, pythonGatewayTimeoutMs, rateLimitWindowMs, rateLimitMax }
}


