import type { Request, Response, NextFunction } from 'express'

function simpleUuid() {
	return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
		const r = (Math.random() * 16) | 0
		const v = c === 'x' ? r : (r & 0x3) | 0x8
		return v.toString(16)
	})
}

export function attachRequestId(req: Request, _res: Response, next: NextFunction) {
	;(req as any).requestId = req.headers['x-request-id'] || simpleUuid()
	next()
}


