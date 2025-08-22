import type { Request, Response, NextFunction } from 'express'

export function exposeRequestId(req: Request, res: Response, next: NextFunction) {
  const id = (req as any).requestId
  if (id) {
    res.setHeader('X-Request-Id', String(id))
  }
  next()
}


