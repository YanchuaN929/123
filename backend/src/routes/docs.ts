import { Router } from 'express'

export const docsRouter = Router()

const openapi = {
	openapi: '3.0.0',
	info: { title: 'OA Backend API', version: '1.0.0' },
	paths: {
		'/api/health': { get: { responses: { '200': { description: 'ok' } } } },
		'/api/albums': {
			get: { parameters: [], responses: { '200': { description: 'list' } } },
			post: { responses: { '201': { description: 'created' } } }
		},
		'/api/albums/{id}': { get: { responses: { '200': { description: 'detail' }, '404': { description: 'not found' } } } },
		'/api/albums/{id}/drawings': { get: { responses: { '200': { description: 'list' } } } },
		'/api/drawings': { post: { responses: { '201': { description: 'created' }, '400': { description: 'validation' } } } },
		'/api/drawings/{id}': { patch: { responses: { '200': { description: 'updated' }, '404': { description: 'not found' } } } },
		'/api/drawings/{id}/opinions': {
			get: { responses: { '200': { description: 'list' } } },
			post: { responses: { '201': { description: 'created' }, '400': { description: 'validation' } } }
		},
		'/api/drawings/{id}/reviews': {
			get: { responses: { '200': { description: 'list' } } },
			post: { responses: { '201': { description: 'created' }, '400': { description: 'validation' } } }
		},
		'/api/reports/generate': { post: { responses: { '202': { description: 'accepted' }, '502': { description: 'bad gateway' }, '504': { description: 'timeout' } } } },
		'/api/reports/{taskId}/status': { get: { responses: { '200': { description: 'status' }, '404': { description: 'not found' } } } }
	}
}

docsRouter.get('/', (_req, res) => {
	res.json(openapi)
})


