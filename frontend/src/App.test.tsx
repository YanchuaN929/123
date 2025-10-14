import React from 'react'
import '@testing-library/jest-dom'
import { render, screen, waitForElementToBeRemoved, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { MemoryRouter } from 'react-router-dom'

test('rate-limit-429-ui-feedback', async () => {
    const originalFetch = global.fetch
    ;(global as any).fetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
        const url = typeof input === 'string' ? input : input.toString()
        if (url.includes('/api/auth/me')) return new Response(JSON.stringify({ id: 2, email: 'u@example.com', roleLevel: 2 }), { status: 200 }) as any
        if (url.includes('/api/reports/generate') && init?.method === 'POST') {
            const headers = new Headers({ 'X-Request-Id': 'req-abc' })
            return new Response(JSON.stringify({ error: 'RATE_LIMITED', code: 'RATE_LIMITED', details: { retryAfterMs: 60000, requestId: 'req-abc' } }), { status: 429, headers }) as any
        }
        return new Response(JSON.stringify({}), { status: 200 }) as any
    }) as any

    const consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {})

    render(
        <MemoryRouter initialEntries={['/reports']}>
            <App />
        </MemoryRouter>
    )

    await userEvent.click(await screen.findByRole('button', { name: /生成报表/i }))
    expect(await screen.findByRole('status')).toHaveTextContent(/请求过于频繁/i)
    expect(consoleSpy).toHaveBeenCalledWith(expect.stringMatching(/\[429\] requestId=req-abc/))

    consoleSpy.mockRestore()
    ;(global as any).fetch = originalFetch as any
})

test('route guard redirects to login when unauthenticated', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(null, { status: 401 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/albums']}>
			<App />
		</MemoryRouter>
	)

	expect(await screen.findByText(/login/i)).toBeInTheDocument()
	;(global as any).fetch = originalFetch as any
})

test('admin menu is visible when roleLevel=5', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 1, email: 'admin@example.com', roleLevel: 5 }), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/albums']}>
			<App />
		</MemoryRouter>
	)

	expect(await screen.findByRole('link', { name: /admin/i })).toBeInTheDocument()
	;(global as any).fetch = originalFetch as any
})

test('renders albums list placeholder after auth', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 2, email: 'u@example.com', roleLevel: 2 }), { status: 200 }) as any
		}
		if (url.includes('/api/albums')) {
			return new Response(JSON.stringify({ items: [], total: 0, page: 1, pageSize: 10 }), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/albums']}>
			<App />
		</MemoryRouter>
	)

	expect(await screen.findByText(/图册/i)).toBeInTheDocument()
	;(global as any).fetch = originalFetch as any
})

test('modal-open-close', async () => {
    const originalFetch = global.fetch
    ;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
        const url = typeof input === 'string' ? input : input.toString()
        if (url.includes('/api/auth/me')) {
            return new Response(JSON.stringify({ id: 3, email: 'x@example.com', roleLevel: 2 }), { status: 200 }) as any
        }
        if (url.includes('/api/albums')) {
            return new Response(JSON.stringify({ items: [], total: 0, page: 1, pageSize: 10 }), { status: 200 }) as any
        }
        return new Response(JSON.stringify({}), { status: 200 }) as any
    }) as any

    render(
        <MemoryRouter initialEntries={['/albums']}>
            <App />
        </MemoryRouter>
    )

    const btn = await screen.findByRole('button', { name: /open modal/i })
	await userEvent.click(btn)
	expect(await screen.findByText(/hello headless ui/i)).toBeInTheDocument()
	await userEvent.click(screen.getByRole('button', { name: /close/i }))
    await waitForElementToBeRemoved(() => screen.queryByText(/hello headless ui/i))

    ;(global as any).fetch = originalFetch as any
})

// Reports tests

test('reports link visible only when roleLevel>=2', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 3, email: 'x@example.com', roleLevel: 1 }), { status: 200 }) as any
		}
		if (url.includes('/api/albums')) {
			return new Response(JSON.stringify({ items: [], total: 0, page: 1, pageSize: 10 }), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/albums']}>
			<App />
		</MemoryRouter>
	)

	expect(await screen.findByText(/图册/i)).toBeInTheDocument()
	expect(screen.queryByRole('link', { name: /reports/i })).not.toBeInTheDocument()
	;(global as any).fetch = originalFetch as any
})

test('reports submit success 202 shows accepted message and sets taskId', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 4, email: 'm@example.com', roleLevel: 2 }), { status: 200 }) as any
		}
		if (url.includes('/api/reports/generate') && init?.method === 'POST') {
			return new Response(JSON.stringify({ taskId: 'task-1' }), { status: 202 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/reports']}>
			<App />
		</MemoryRouter>
	)

	await screen.findByRole('button', { name: /生成报表/i })
	await userEvent.click(screen.getByRole('button', { name: /生成报表/i }))
	expect(await screen.findByRole('status')).toHaveTextContent(/任务已受理/i)
	expect(screen.getByTestId('task-id')).toHaveTextContent('task-1')
	;(global as any).fetch = originalFetch as any
})

test('report status 200/404/502/504 handling via Refresh', async () => {
	const originalFetch = global.fetch
	let mode: '200' | '404' | '502' | '504' = '200'
	;(global as any).fetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 6, email: 'm@example.com', roleLevel: 2 }), { status: 200 }) as any
		}
		if (url.includes('/api/reports/generate') && init?.method === 'POST') {
			return new Response(JSON.stringify({ taskId: 'task-2' }), { status: 202 }) as any
		}
		if (url.includes('/api/reports/task-2/status')) {
			if (mode === '200') return new Response(JSON.stringify({ taskId: 'task-2', status: 'accepted' }), { status: 200 }) as any
			if (mode === '404') return new Response(JSON.stringify({ detail: 'task not found' }), { status: 404 }) as any
			if (mode === '502') return new Response(JSON.stringify({ error: 'Bad Gateway', downstreamStatus: 500 }), { status: 502 }) as any
			return new Response(JSON.stringify({ error: 'Gateway Timeout' }), { status: 504 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/reports']}>
			<App />
		</MemoryRouter>
	)

	await userEvent.click(await screen.findByRole('button', { name: /生成报表/i }))
	// 200
	mode = '200'
	await userEvent.click(screen.getByRole('button', { name: /刷新/i }))
	expect(await screen.findByTestId('status-text')).toHaveTextContent(/accepted/i)
	// 404
	mode = '404'
	await userEvent.click(screen.getByRole('button', { name: /刷新/i }))
	expect(await screen.findByTestId('status-text')).toHaveTextContent(/未找到/i)
	// 502
	mode = '502'
	await userEvent.click(screen.getByRole('button', { name: /刷新/i }))
	expect(await screen.findByTestId('status-text')).toHaveTextContent(/502/i)
	// 504
	mode = '504'
	await userEvent.click(screen.getByRole('button', { name: /刷新/i }))
	expect(await screen.findByTestId('status-text')).toHaveTextContent(/504/i)

	;(global as any).fetch = originalFetch as any
})

test('polling toggle triggers immediate refresh when enabled', async () => {
	const originalFetch = global.fetch
	let count = 0
	const mockFetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 7, email: 'm@example.com', roleLevel: 2 }), { status: 200 }) as any
		}
		if (url.includes('/api/reports/generate') && init?.method === 'POST') {
			return new Response(JSON.stringify({ taskId: 'task-3' }), { status: 202 }) as any
		}
		if (url.includes('/api/reports/task-3/status')) {
			count += 1
			return new Response(JSON.stringify({ taskId: 'task-3', status: `tick-${count}` }), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any
	;(global as any).fetch = mockFetch
	;(global as any).__TEST_POLL_INTERVAL_MS = 1

	render(
		<MemoryRouter initialEntries={['/reports']}>
			<App />
		</MemoryRouter>
	)

	await userEvent.click(await screen.findByRole('button', { name: /生成报表/i }))
	const checkbox = screen.getByRole('checkbox') as HTMLInputElement
	await userEvent.click(checkbox)
	// immediate refresh should set status at least once (tick-N)
	expect(await screen.findByTestId('status-text')).toHaveTextContent(/tick-\d+/i)

	;(global as any).fetch = originalFetch as any
	delete (global as any).__TEST_POLL_INTERVAL_MS
})

test('user admin visibility: only admin can see and access', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 9, email: 'u@example.com', roleLevel: 2 }), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin']}>
			<App />
		</MemoryRouter>
	)

	expect(await screen.findByText(/无权限访问/i)).toBeInTheDocument()
	;(global as any).fetch = originalFetch as any
})

test('user admin list render (empty)', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 1, email: 'admin@example.com', roleLevel: 5 }), { status: 200 }) as any
		}
		if (url.endsWith('/api/users')) {
			return new Response(JSON.stringify([]), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin']}>
			<App />
		</MemoryRouter>
	)

	// wait until empty state appears
	expect(await screen.findByText(/暂无用户/i)).toBeInTheDocument()
	;(global as any).fetch = originalFetch as any
})

test('user admin list render (success)', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 1, email: 'admin@example.com', roleLevel: 5 }), { status: 200 }) as any
		}
		if (url.endsWith('/api/users')) {
			return new Response(JSON.stringify([
				{ id: 2, email: 'u1@example.com', roleLevel: 2 },
				{ id: 3, email: 'u2@example.com', roleLevel: 3 }
			]), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin']}>
			<App />
		</MemoryRouter>
	)

	expect(await screen.findByText(/u1@example.com/i)).toBeInTheDocument()
	expect(await screen.findByText(/u2@example.com/i)).toBeInTheDocument()
	;(global as any).fetch = originalFetch as any
})

test('user admin: update role success and 401/403 errors', async () => {
	const originalFetch = global.fetch
	let mode: 'ok' | '401' | '403' = 'ok'
	;(global as any).fetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 1, email: 'admin@example.com', roleLevel: 5 }), { status: 200 }) as any
		}
		if (url.endsWith('/api/users')) {
			return new Response(JSON.stringify([{ id: 2, email: 'u1@example.com', roleLevel: 2 }]), { status: 200 }) as any
		}
		if (url.includes('/api/users/2/role') && init?.method === 'PATCH') {
			if (mode === 'ok') return new Response(JSON.stringify({ id: 2, email: 'u1@example.com', roleLevel: 3 }), { status: 200 }) as any
			if (mode === '401') return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }) as any
			return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin']}>
			<App />
		</MemoryRouter>
	)

	expect(await screen.findByText(/u1@example.com/i)).toBeInTheDocument()
	const select = (await screen.findByLabelText('role-2')) as HTMLSelectElement
	// success
	await userEvent.selectOptions(select, '3')
	expect(await screen.findByRole('status')).toHaveTextContent(/角色已更新/i)
	// 401
	mode = '401'
	await userEvent.selectOptions(select, '2')
	expect(await screen.findByRole('status')).toHaveTextContent(/http 401/i)
	// 403
	mode = '403'
	await userEvent.selectOptions(select, '3')
	expect(await screen.findByRole('status')).toHaveTextContent(/http 403/i)

	;(global as any).fetch = originalFetch as any
})

test('user admin: reset password success and error', async () => {
	const originalFetch = global.fetch
	let mode: 'ok' | 'err' = 'ok'
	;(global as any).fetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 1, email: 'admin@example.com', roleLevel: 5 }), { status: 200 }) as any
		}
		if (url.endsWith('/api/users')) {
			return new Response(JSON.stringify([{ id: 2, email: 'u1@example.com', roleLevel: 2 }]), { status: 200 }) as any
		}
		if (url.includes('/api/users/2/reset-password') && init?.method === 'POST') {
			if (mode === 'ok') return new Response(JSON.stringify({ temporaryPassword: 'TMP-123' }), { status: 200 }) as any
			return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin']}>
			<App />
		</MemoryRouter>
	)

	await screen.findByText(/u1@example.com/i)
	await userEvent.click(screen.getByRole('button', { name: /重置密码/i }))
	expect(await screen.findByRole('status')).toHaveTextContent(/临时密码/i)
	mode = 'err'
	await userEvent.click(screen.getByRole('button', { name: /重置密码/i }))
	expect(await screen.findByRole('status')).toHaveTextContent(/重置失败.*http 403/i)

	;(global as any).fetch = originalFetch as any
})

test('audit logs visibility: only admin can access', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) return new Response(JSON.stringify({ id: 2, email: 'u@example.com', roleLevel: 2 }), { status: 200 }) as any
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin/audit-logs']}>
			<App />
		</MemoryRouter>
	)

	expect(await screen.findByText(/无权限访问/i)).toBeInTheDocument()
	;(global as any).fetch = originalFetch as any
})

test('audit logs list empty', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) return new Response(JSON.stringify({ id: 1, email: 'admin@example.com', roleLevel: 5 }), { status: 200 }) as any
		if (url.startsWith('/api/audit-logs')) return new Response(JSON.stringify({ items: [], total: 0, page: 1, pageSize: 10 }), { status: 200 }) as any
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin/audit-logs']}>
			<App />
		</MemoryRouter>
	)

	expect(await screen.findByText(/暂无数据/i)).toBeInTheDocument()
	;(global as any).fetch = originalFetch as any
})

test('audit logs list error 403', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) return new Response(JSON.stringify({ id: 1, email: 'admin@example.com', roleLevel: 5 }), { status: 200 }) as any
		if (url.startsWith('/api/audit-logs')) return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 }) as any
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin/audit-logs']}>
			<App />
		</MemoryRouter>
	)

	await waitForElementToBeRemoved(() => screen.queryByText(/Loading.../i))
	expect(await screen.findByRole('status')).toHaveTextContent(/http 403/i)
	;(global as any).fetch = originalFetch as any
})

test('audit logs list success + filters apply + pagination', async () => {
	const originalFetch = global.fetch
	let dataset = {
		page1: { items: [
			{ id: 1, userId: 1, action: 'toggle_active', resource: 'user', targetId: 2, result: 'success', timestamp: '2025-08-19T12:31:00Z' }
		], total: 2, page: 1, pageSize: 1 },
		page2: { items: [
			{ id: 2, userId: 1, action: 'update_role', resource: 'user', targetId: 3, result: 'success', timestamp: '2025-08-19T12:32:00Z' }
		], total: 2, page: 2, pageSize: 1 },
		filtered: { items: [
			{ id: 3, userId: 9, action: 'toggle_active', resource: 'user', targetId: 7, result: 'success', timestamp: '2025-08-19T12:33:00Z' }
		], total: 1, page: 1, pageSize: 10 }
	}
	let mode: 'page1' | 'page2' | 'filtered' = 'page1'
	;(global as any).fetch = jest.fn(async (input: RequestInfo) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) return new Response(JSON.stringify({ id: 1, email: 'admin@example.com', roleLevel: 5 }), { status: 200 }) as any
		if (url.startsWith('/api/audit-logs')) {
			if (mode === 'page1') return new Response(JSON.stringify(dataset.page1), { status: 200 }) as any
			if (mode === 'page2') return new Response(JSON.stringify(dataset.page2), { status: 200 }) as any
			return new Response(JSON.stringify(dataset.filtered), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin/audit-logs']}>
			<App />
		</MemoryRouter>
	)

	// first page
	expect(await screen.findByText(/toggle_active/i)).toBeInTheDocument()
	// next page
	mode = 'page2'
	await userEvent.click(screen.getByLabelText('next-page'))
	expect(await screen.findByText(/update_role/i)).toBeInTheDocument()
	// apply filters
	mode = 'filtered'
	await userEvent.clear(screen.getByLabelText('filter-userId'))
	await userEvent.clear(screen.getByLabelText('filter-action'))
	await userEvent.type(screen.getByLabelText('filter-userId'), '9')
	await userEvent.type(screen.getByLabelText('filter-action'), 'toggle_active')
	await userEvent.click(screen.getByRole('button', { name: /apply/i }))
	expect(await screen.findByText(/toggle_active/i)).toBeInTheDocument()
	// ensure resource cell exists
	expect(screen.getAllByText(/^user$/i).length).toBeGreaterThan(0)
	;(global as any).fetch = originalFetch as any
})

// Batch operations tests

test('admin-batch-role-rtl', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 1, username: 'admin', roleLevel: 5 }), { status: 200 }) as any
		}
		if (url.endsWith('/api/users') && (!init?.method || init?.method === 'GET')) {
			return new Response(JSON.stringify([
				{ id: 2, username: 'user1', roleLevel: 1 },
				{ id: 3, username: 'user2', roleLevel: 2 }
			]), { status: 200 }) as any
		}
		if (url.includes('/api/users/batch/role') && init?.method === 'POST') {
			const body = JSON.parse(init?.body as string || '{}')
			return new Response(JSON.stringify({ updated: body.ids.length }), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin']}>
			<App />
		</MemoryRouter>
	)

	// Wait for users to load
	await screen.findByText(/user1/)
	
	// Select multiple users
	const checkboxes = screen.getAllByRole('checkbox')
	await userEvent.click(checkboxes[1]) // user1
	await userEvent.click(checkboxes[2]) // user2
	
	// Batch update role - find the select with "批量改角色" option
	const selectElements = screen.getAllByRole('combobox')
	const roleSelect = selectElements.find(el => el.textContent?.includes('批量改角色'))
	if (!roleSelect) throw new Error('Could not find batch role select')
	await userEvent.selectOptions(roleSelect, '3')
	
	// Verify success message
	expect(await screen.findByText(/已更新 2 个用户角色/)).toBeInTheDocument()
	
	;(global as any).fetch = originalFetch as any
})

test('admin-batch-delete-skip-admin-rtl', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 1, username: 'admin', roleLevel: 5 }), { status: 200 }) as any
		}
		if (url.endsWith('/api/users') && (!init?.method || init?.method === 'GET')) {
			return new Response(JSON.stringify([
				{ id: 1, username: 'admin', roleLevel: 5 },
				{ id: 2, username: 'user1', roleLevel: 1 },
				{ id: 3, username: 'user2', roleLevel: 2 }
			]), { status: 200 }) as any
		}
		if (url.includes('/api/users/batch/delete') && init?.method === 'POST') {
			return new Response(JSON.stringify({ deleted: 2, skippedAdminIds: [1] }), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin']}>
			<App />
		</MemoryRouter>
	)

	// Wait for users to load
	await screen.findByText(/admin/)
	
	// Select all users (including admin)
	const allCheckbox = screen.getAllByRole('checkbox')[0]
	await userEvent.click(allCheckbox)
	
	// Batch delete
	const deleteBtn = screen.getByRole('button', { name: /批量删除/ })
	await userEvent.click(deleteBtn)
	
	// Verify admin was skipped
	expect(await screen.findByText(/已删除 2 个用户.*跳过管理员.*1/)).toBeInTheDocument()
	
	;(global as any).fetch = originalFetch as any
})

test('admin-batch-reset-temp-rtl', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 1, username: 'admin', roleLevel: 5 }), { status: 200 }) as any
		}
		if (url.endsWith('/api/users') && (!init?.method || init?.method === 'GET')) {
			return new Response(JSON.stringify([
				{ id: 2, username: 'user1', roleLevel: 1 },
				{ id: 3, username: 'user2', roleLevel: 2 }
			]), { status: 200 }) as any
		}
		if (url.includes('/api/users/batch/reset-password') && init?.method === 'POST') {
			return new Response(JSON.stringify({
				results: [
					{ id: 2, temporaryPassword: 'Temp123!' },
					{ id: 3, temporaryPassword: 'Temp456!' }
				]
			}), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin']}>
			<App />
		</MemoryRouter>
	)

	// Wait for users to load
	await screen.findByText(/user1/)
	
	// Select users
	const checkboxes = screen.getAllByRole('checkbox')
	await userEvent.click(checkboxes[1]) // user1
	await userEvent.click(checkboxes[2]) // user2
	
	// Show temporary passwords
	const tempPwdBtn = screen.getByRole('button', { name: /显示临时密码/ })
	await userEvent.click(tempPwdBtn)
	
	// Verify temporary passwords shown
	expect(await screen.findByText(/临时密码.*ID 2: Temp123!.*ID 3: Temp456!/)).toBeInTheDocument()
	
	;(global as any).fetch = originalFetch as any
})

test('admin-username-hover-assets-tooltip-rtl', async () => {
	const originalFetch = global.fetch
	;(global as any).fetch = jest.fn(async (input: RequestInfo, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input.toString()
		if (url.includes('/api/auth/me')) {
			return new Response(JSON.stringify({ id: 1, username: 'admin', roleLevel: 5 }), { status: 200 }) as any
		}
		if (url.endsWith('/api/users') && (!init?.method || init?.method === 'GET')) {
			return new Response(JSON.stringify([
				{ id: 2, username: 'user1', roleLevel: 1 }
			]), { status: 200 }) as any
		}
		if (url.includes('/api/users/2/assets')) {
			return new Response(JSON.stringify({
				albums: {
					total: 5,
					items: [
						{ id: 10, code: 'ALB-001', projectNo: 'P100', plant: 'A' },
						{ id: 11, code: 'ALB-002', projectNo: 'P200', plant: 'B' }
					]
				},
				drawings: { total: 12, items: [] }
			}), { status: 200 }) as any
		}
		return new Response(JSON.stringify({}), { status: 200 }) as any
	}) as any

	render(
		<MemoryRouter initialEntries={['/admin']}>
			<App />
		</MemoryRouter>
	)

	// Wait for users to load
	const user1Cell = await screen.findByText(/user1/)
	
	// Hover over username
	await userEvent.hover(user1Cell)
	
	// Wait for tooltip to appear (500ms delay + fetch)
	await screen.findByText(/资产摘要/, {}, { timeout: 3000 })
	expect(screen.getByText(/图册: 5 个/)).toBeInTheDocument()
	expect(screen.getByText(/图纸: 12 个/)).toBeInTheDocument()
	expect(screen.getByText(/ALB-001.*P100/)).toBeInTheDocument()
	
	// Unhover to hide tooltip
	await userEvent.unhover(user1Cell)
	
	;(global as any).fetch = originalFetch as any
})


