import type { Request, Response, NextFunction } from 'express'

export function rateLimitErrorHandler(err: any, req: Request, res: Response, next: NextFunction) {
  // express-rate-limit sets err.status or err.statusCode = 429
  const status = err?.status || err?.statusCode
  if (status === 429) {
    const requestId = (req as any).requestId
    const retryAfterMs = typeof err?.headers?.['Retry-After'] !== 'undefined' ? Number(err.headers['Retry-After']) * 1000 : undefined
    const payload: any = { error: 'Too Many Requests', code: 'RATE_LIMITED' }
    const details: any = {}
    if (typeof retryAfterMs === 'number' && !Number.isNaN(retryAfterMs)) details.retryAfterMs = retryAfterMs
    if (requestId) details.requestId = requestId
    if (Object.keys(details).length > 0) payload.details = details
    return res.status(429).json(payload)
  }
  return next(err)
}


