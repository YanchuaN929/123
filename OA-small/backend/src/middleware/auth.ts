import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { getConfig } from '../utils/config'

export interface JwtPayload {
	userId: number
	roleLevel: number
}

declare module 'express-serve-static-core' {
	interface Request {
		user?: JwtPayload
	}
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
	const { cookieName, jwtSecret } = getConfig()
	const token = req.cookies?.[cookieName]
	if (!token) return res.status(401).json({ error: 'Unauthorized' })
	try {
		const decoded = jwt.verify(token, jwtSecret) as JwtPayload
		req.user = decoded
		return next()
	} catch {
		return res.status(401).json({ error: 'Invalid token' })
	}
}

export function requireRole(minLevel: number) {
	return function (req: Request, res: Response, next: NextFunction) {
		if (!req.user) return res.status(401).json({ error: 'Unauthorized' })
		if ((req.user.roleLevel ?? 0) < minLevel) {
			return res.status(403).json({ error: 'Forbidden' })
		}
		return next()
	}
}


