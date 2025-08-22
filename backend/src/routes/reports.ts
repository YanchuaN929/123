import { Router } from 'express'
import { requireAuth, requireRole } from '../middleware/auth'
import { getConfig } from '../utils/config'
import { sendError } from '../middleware/errors'

export const reportsRouter = Router()

reportsRouter.post('/generate', requireAuth, requireRole(2), async (req, res) => {
	const { pythonServiceUrl, pythonGatewayTimeoutMs } = getConfig()
	const controller = new AbortController()
	const timeout = setTimeout(() => controller.abort(), pythonGatewayTimeoutMs)
	try {
		const url = `${pythonServiceUrl}/py/report/generate`
		const init: any = {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(req.body || {}),
			signal: controller.signal
		}
		const r = await fetch(url, init)
		clearTimeout(timeout)
		const text = await r.text()
		let data: any
		try { data = text ? JSON.parse(text) : {} } catch { data = { raw: text } }
		if (r.status >= 500) {
			return sendError(res, 502, 'Bad Gateway', 'BAD_GATEWAY', { downstreamStatus: r.status, downstreamBody: data })
		}
		return res.status(r.status).json(data)
	} catch (e: any) {
		if (e?.name === 'AbortError') {
			return sendError(res, 504, 'Gateway Timeout', 'GATEWAY_TIMEOUT')
		}
		return sendError(res, 502, 'Bad Gateway', 'BAD_GATEWAY')
	} finally {
		clearTimeout(timeout)
	}
})

reportsRouter.get('/:taskId/status', requireAuth, requireRole(2), async (req, res) => {
    const { pythonServiceUrl, pythonGatewayTimeoutMs } = getConfig()
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), pythonGatewayTimeoutMs)
    try {
        const url = `${pythonServiceUrl}/py/report/${encodeURIComponent(req.params.taskId)}`
        const r = await fetch(url, { method: 'GET', signal: controller.signal } as any)
        clearTimeout(timeout)
        const text = await r.text()
        let data: any
        try { data = text ? JSON.parse(text) : {} } catch { data = { raw: text } }
        if (r.status >= 500) {
            return sendError(res, 502, 'Bad Gateway', 'BAD_GATEWAY', { downstreamStatus: r.status, downstreamBody: data })
        }
        return res.status(r.status).json(data)
    } catch (e: any) {
        if (e?.name === 'AbortError') {
            return sendError(res, 504, 'Gateway Timeout', 'GATEWAY_TIMEOUT')
        }
        return sendError(res, 502, 'Bad Gateway', 'BAD_GATEWAY')
    } finally {
        clearTimeout(timeout)
    }
})


