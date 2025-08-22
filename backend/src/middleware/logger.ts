import type { Request, Response, NextFunction } from 'express'

export function requestLogger(req: Request, _res: Response, next: NextFunction) {
	const id = (req as any).requestId
	console.log(`[req] id=${id} ${req.method} ${req.path}`)
	next()
}


