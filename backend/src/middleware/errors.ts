import type { Response, Request, NextFunction } from 'express'

export function sendError(
	res: Response,
	status: number,
	errorMessage: string,
	code?: string,
	details?: any
) {
	const payload: any = { error: errorMessage }
	if (code) payload.code = code
	if (details !== undefined) payload.details = details
	return res.status(status).json(payload)
}

export function errorHandler(err: any, req: Request, res: Response, _next: NextFunction) {
	// Fallback 500 envelope
	console.error('[error]', { id: (req as any).requestId, err })
	return sendError(res, 500, 'Internal Server Error', 'INTERNAL_ERROR')
}


