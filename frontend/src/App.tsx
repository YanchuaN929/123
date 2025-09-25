import { Fragment, useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { Dialog, Transition } from '@headlessui/react'

type User = { id: number, email?: string, username?: string, name?: string, roleLevel: number }
type Album = { id: number, code: string, projectNo: string, plant: string }
type Drawing = { id: number, albumId: number, code: string, name: string, status: string }
type Opinion = { id: number, drawingId: number, content: string, createdAt: string }

type AuditLog = { id: number, userId: number, action: string, resource: string, targetId: number, result: string, timestamp: string }

type Paged<T> = { items: T[], total: number, page: number, pageSize: number }

// 在 preview(构建后由 Vite 预览 4173 提供静态) 场景下，预览服务器不支持代理。
// 为避免 /api/* 命中 4173 导致 404，这里在生产(预览)模式且端口为 4173 时，将 API 基址指向后端 4000。
const API_BASE = (import.meta as any).env?.DEV ? '' : ((window.location?.port === '4173') ? 'http://localhost:4000' : '')
const resolveUrl = (input: RequestInfo): RequestInfo => {
    if (typeof input === 'string' && input.startsWith('/')) return (API_BASE + input)
    return input
}

async function api<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
	const res = await fetch(resolveUrl(input), {
		credentials: 'include',
		headers: { 'Content-Type': 'application/json' },
		...init
	})
	if (res.status === 429) {
		let requestId = res.headers.get('X-Request-Id') || ''
		try {
			const data = await res.json().catch(() => ({} as any))
			requestId = requestId || (data as any)?.details?.requestId || ''
			const retryAfterMs = (data as any)?.details?.retryAfterMs
			console.log(`[429] requestId=${requestId}${retryAfterMs ? ` retryAfterMs=${retryAfterMs}` : ''}`)
		} catch {}
		throw new Error('请求过于频繁')
	}
	if (res.status === 401) throw new Error('http 401')
	if (res.status === 403) throw new Error('http 403')
	if (!res.ok) throw new Error(`http ${res.status}`)
	return res.json() as Promise<T>
}

function useAuth() {
	const [user, setUser] = useState<User | null>(null)
	const [loading, setLoading] = useState(true)
	useEffect(() => {
		api<User>('/api/auth/me')
			.then(setUser)
			.catch(() => setUser(null))
			.finally(() => setLoading(false))
	}, [])
	return { user, setUser, loading }
}

function RequireAuth({ children }: { children: JSX.Element }) {
	const { user, loading } = useAuth()
	const location = useLocation()
	if (loading) return <div className="p-6">Loading...</div>
	if (!user) return <Navigate to="/login" state={{ from: location }} replace />
	return children
}

function ReportsPage({ user }: { user: User }) {
	const [projectNo, setProjectNo] = useState('P100')
	const [range, setRange] = useState('2025Q1')
	const [message, setMessage] = useState<string>('')
	const [statusText, setStatusText] = useState<string>('')
	const [taskId, setTaskId] = useState<string>('')
	const [submitting, setSubmitting] = useState(false)
	const [polling, setPolling] = useState(false)

	async function onSubmit(e: React.FormEvent) {
		e.preventDefault()
		setMessage('')
		setStatusText('')
		setSubmitting(true)
		try {
			const res = await fetch(resolveUrl('/api/reports/generate'), {
				method: 'POST',
				credentials: 'include',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ projectNo, range })
			})
			if (res.status === 202) {
				let id = ''
				try {
					const data = await res.json()
					id = data?.taskId ?? ''
				} catch {}
				if (id) setTaskId(id)
				setMessage('任务已受理')
				return
			}
			if (res.status === 429) {
				let requestId = res.headers.get('X-Request-Id') || ''
				try {
					const data = await res.json().catch(() => ({} as any))
					requestId = requestId || (data as any)?.details?.requestId || ''
				} catch {}
				console.log(`[429] requestId=${requestId}`)
				setMessage('请求过于频繁')
				return
			}
			if (res.status === 502) {
				const data = await res.json().catch(() => ({}))
				setMessage(`报表服务错误(502): ${data?.error ?? 'Bad Gateway'}`)
				return
			}
			if (res.status === 504) {
				const data = await res.json().catch(() => ({}))
				setMessage(`请求超时(504): ${data?.error ?? 'Gateway Timeout'}`)
				return
			}
			setMessage(`请求失败(${res.status})`)
		} catch (err: any) {
			setMessage(`网络错误: ${err.message}`)
		} finally {
			setSubmitting(false)
		}
	}

	async function refreshStatus() {
		if (!taskId) return
		setStatusText('')
		try {
			const res = await fetch(resolveUrl(`/api/reports/${taskId}/status`), {
				method: 'GET',
				credentials: 'include'
			})
			if (res.status === 200) {
				const data = await res.json().catch(() => ({}))
				setStatusText(String(data?.status ?? 'unknown'))
				return
			}
			if (res.status === 429) {
				let requestId = res.headers.get('X-Request-Id') || ''
				try {
					const data = await res.json().catch(() => ({} as any))
					requestId = requestId || (data as any)?.details?.requestId || ''
				} catch {}
				console.log(`[429] requestId=${requestId}`)
				setStatusText('请求过于频繁')
				return
			}
			if (res.status === 404) {
				setStatusText('未找到')
				return
			}
			if (res.status === 502) {
				setStatusText('错误 502')
				return
			}
			if (res.status === 504) {
				setStatusText('错误 504')
				return
			}
			setStatusText(`错误 ${res.status}`)
		} catch (err: any) {
			setStatusText(`网络错误: ${err.message}`)
		}
	}

	useEffect(() => {
		if (!polling || !taskId) return
		const intervalMs = (globalThis as any).__TEST_POLL_INTERVAL_MS ?? 10000
		refreshStatus()
		const handle = setInterval(() => {
			refreshStatus()
		}, intervalMs)
		return () => clearInterval(handle)
	}, [polling, taskId])

	if (user.roleLevel < 2) {
		return <div className="p-6">无权限访问</div>
	}

	return (
		<div className="max-w-xl space-y-4">
			<h2 className="text-lg font-semibold">生成报表</h2>
			<form onSubmit={onSubmit} className="bg-white shadow rounded p-4 space-y-3">
				<div>
					<label className="block text-sm text-gray-700">Project No</label>
					<input className="w-full border rounded px-3 py-2" value={projectNo} onChange={e => setProjectNo(e.target.value)} />
				</div>
				<div>
					<label className="block text-sm text-gray-700">Range</label>
					<input className="w-full border rounded px-3 py-2" value={range} onChange={e => setRange(e.target.value)} />
				</div>
				<button disabled={submitting} className="rounded bg-blue-600 text-white px-4 py-2 disabled:opacity-50">{submitting ? '提交中…' : '生成报表'}</button>
			</form>
			{message && <div role="status" className="text-sm text-gray-800">{message}</div>}

			<div className="bg-white shadow rounded p-4 space-y-3">
				<h3 className="font-medium">任务状态</h3>
				<div className="text-sm">Task ID: <span data-testid="task-id">{taskId || '-'}</span></div>
				<div className="flex items-center gap-3">
					<button onClick={refreshStatus} disabled={!taskId} className="rounded bg-gray-700 text-white px-3 py-1 disabled:opacity-50">刷新</button>
					<label className="inline-flex items-center gap-2 text-sm">
						<input type="checkbox" checked={polling} onChange={e => setPolling(e.target.checked)} />
						每10秒自动刷新
					</label>
				</div>
				{statusText && <div role="status" data-testid="status-text" className="text-sm text-gray-800">{statusText}</div>}
			</div>
		</div>
	)
}

function AlbumsPage() {
    const [items, setItems] = useState<Album[]>([])
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [pageSize, setPageSize] = useState(10)
    const [projectNo, setProjectNo] = useState('')
    const [plant, setPlant] = useState('')
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    async function load(nextPage = page, nextPageSize = pageSize, nextProjectNo = projectNo, nextPlant = plant) {
        setLoading(true)
        setError('')
        try {
            const q = new URLSearchParams()
            q.set('page', String(nextPage))
            q.set('pageSize', String(nextPageSize))
            if (nextProjectNo) q.set('projectNo', nextProjectNo)
            if (nextPlant) q.set('plant', nextPlant)
            const data = await api<Paged<Album>>(`/api/albums?${q.toString()}`)
            setItems(data.items)
            setTotal(data.total)
            setPage(data.page)
            setPageSize(data.pageSize)
        } catch (err: any) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        load(1, pageSize, '', '')
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const totalPages = Math.max(1, Math.ceil(total / pageSize))

    return (
        <div className="max-w-4xl space-y-4">
            <h2 className="text-lg font-semibold">图册</h2>
            <div className="bg-white shadow rounded p-4 space-y-3">
                <div className="flex gap-2 items-end">
                    <div>
                        <label className="block text-sm">项目号</label>
                        <input className="border rounded px-2 py-1" value={projectNo} onChange={e => setProjectNo(e.target.value)} />
                    </div>
                    <div>
                        <label className="block text-sm">厂房</label>
                        <input className="border rounded px-2 py-1" value={plant} onChange={e => setPlant(e.target.value)} />
                    </div>
                    <button onClick={() => load(1, pageSize, projectNo, plant)} className="rounded bg-blue-600 text-white px-3 py-1">查询</button>
                </div>
            </div>
            {loading && <div role="status">Loading...</div>}
            {error && <div role="status" className="text-red-600">加载失败: {error}</div>}
            {!loading && !error && items.length === 0 && <div role="status">暂无数据</div>}
            {!loading && !error && items.length > 0 && (
                <table className="w-full border text-sm">
                    <thead>
                        <tr className="bg-gray-100">
                            <th className="border px-2 py-1 text-left">ID</th>
                            <th className="border px-2 py-1 text-left">Code</th>
                            <th className="border px-2 py-1 text-left">ProjectNo</th>
                            <th className="border px-2 py-1 text-left">Plant</th>
                            <th className="border px-2 py-1 text-left">Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map(a => (
                            <tr key={a.id}>
                                <td className="border px-2 py-1">{a.id}</td>
                                <td className="border px-2 py-1">{a.code}</td>
                                <td className="border px-2 py-1">{a.projectNo}</td>
                                <td className="border px-2 py-1">{a.plant}</td>
                                <td className="border px-2 py-1"><Link className="text-blue-600 underline" to={`/albums/${a.id}`}>查看图纸</Link></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <div className="flex items-center gap-2">
                <button aria-label="prev-page" disabled={page <= 1} onClick={() => load(page - 1)} className="rounded bg-gray-700 text-white px-2 py-1 disabled:opacity-50">Prev</button>
                <div className="text-sm">Page {page} / {totalPages}</div>
                <button aria-label="next-page" disabled={page >= totalPages} onClick={() => load(page + 1)} className="rounded bg-gray-700 text-white px-2 py-1 disabled:opacity-50">Next</button>
            </div>
        </div>
    )
}

function AlbumDetailPage() {
    const { id } = useParams() as { id?: string }
    const [items, setItems] = useState<Drawing[]>([])
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [pageSize, setPageSize] = useState(10)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    async function load(nextPage = page, nextPageSize = pageSize) {
        setLoading(true)
        setError('')
        try {
            const q = new URLSearchParams()
            q.set('page', String(nextPage))
            q.set('pageSize', String(nextPageSize))
            const data = await api<Paged<Drawing>>(`/api/albums/${id}/drawings?${q.toString()}`)
            setItems(data.items)
            setTotal(data.total)
            setPage(data.page)
            setPageSize(data.pageSize)
        } catch (err: any) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        if (id) load(1, pageSize)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id])

    const totalPages = Math.max(1, Math.ceil(total / pageSize))

    return (
        <div className="max-w-4xl space-y-4">
            <h2 className="text-lg font-semibold">图纸（图册 {id}）</h2>
            {loading && <div role="status">Loading...</div>}
            {error && <div role="status" className="text-red-600">加载失败: {error}</div>}
            {!loading && !error && items.length === 0 && <div role="status">暂无数据</div>}
            {!loading && !error && items.length > 0 && (
                <table className="w-full border text-sm">
                    <thead>
                        <tr className="bg-gray-100">
                            <th className="border px-2 py-1 text-left">ID</th>
                            <th className="border px-2 py-1 text-left">Code</th>
                            <th className="border px-2 py-1 text-left">Name</th>
                            <th className="border px-2 py-1 text-left">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map(d => (
                            <tr key={d.id}>
                                <td className="border px-2 py-1">{d.id}</td>
                                <td className="border px-2 py-1">{d.code}</td>
                                <td className="border px-2 py-1">{d.name}</td>
                                <td className="border px-2 py-1">{d.status}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <div className="flex items-center gap-2">
                <button aria-label="prev-page" disabled={page <= 1} onClick={() => load(page - 1)} className="rounded bg-gray-700 text-white px-2 py-1 disabled:opacity-50">Prev</button>
                <div className="text-sm">Page {page} / {totalPages}</div>
                <button aria-label="next-page" disabled={page >= totalPages} onClick={() => load(page + 1)} className="rounded bg-gray-700 text-white px-2 py-1 disabled:opacity-50">Next</button>
            </div>
        </div>
    )
}

function MyOpinionsPage() {
    const [items, setItems] = useState<Opinion[]>([])
    const [total, setTotal] = useState(0)
    const [page, setPage] = useState(1)
    const [pageSize, setPageSize] = useState(10)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    async function load(nextPage = page, nextPageSize = pageSize) {
        setLoading(true)
        setError('')
        try {
            const q = new URLSearchParams()
            q.set('page', String(nextPage))
            q.set('pageSize', String(nextPageSize))
            const data = await api<Paged<Opinion>>(`/api/my/opinions?${q.toString()}`)
            setItems(data.items)
            setTotal(data.total)
            setPage(data.page)
            setPageSize(data.pageSize)
        } catch (err: any) {
            setError(err.message)
        } finally {
            setLoading(false)
        }
    }

    useEffect(() => {
        load(1, pageSize)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const totalPages = Math.max(1, Math.ceil(total / pageSize))

    return (
        <div className="max-w-3xl space-y-4">
            <h2 className="text-lg font-semibold">我的意见</h2>
            {loading && <div role="status">Loading...</div>}
            {error && <div role="status" className="text-red-600">加载失败: {error}</div>}
            {!loading && !error && items.length === 0 && <div role="status">暂无数据</div>}
            {!loading && !error && items.length > 0 && (
                <table className="w-full border text-sm">
                    <thead>
                        <tr className="bg-gray-100">
                            <th className="border px-2 py-1 text-left">drawingId</th>
                            <th className="border px-2 py-1 text-left">content</th>
                            <th className="border px-2 py-1 text-left">createdAt</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map(o => (
                            <tr key={o.id}>
                                <td className="border px-2 py-1">{o.drawingId}</td>
                                <td className="border px-2 py-1">{o.content}</td>
                                <td className="border px-2 py-1">{new Date(o.createdAt).toLocaleString()}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
            <div className="flex items-center gap-2">
                <button aria-label="prev-page" disabled={page <= 1} onClick={() => load(page - 1)} className="rounded bg-gray-700 text-white px-2 py-1 disabled:opacity-50">Prev</button>
                <div className="text-sm">Page {page} / {totalPages}</div>
                <button aria-label="next-page" disabled={page >= totalPages} onClick={() => load(page + 1)} className="rounded bg-gray-700 text-white px-2 py-1 disabled:opacity-50">Next</button>
            </div>
        </div>
    )
}
function UserAdminPage({ user }: { user: User }) {
	const [users, setUsers] = useState<Array<User & { isActive?: boolean }>>([])
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState<string>('')
	const [statusMsg, setStatusMsg] = useState<string>('')

	async function loadUsers() {
		setLoading(true)
		setError('')
		try {
			const list = await api<Array<User & { isActive?: boolean }>>('/api/users')
			setUsers(list)
		} catch (err: any) {
			setError(err.message)
		} finally {
			setLoading(false)
		}
	}

	useEffect(() => {
		loadUsers()
	}, [])

	async function onUpdateRole(targetId: number, roleLevel: number) {
		setStatusMsg('')
		try {
			await api(`/api/users/${targetId}/role`, {
				method: 'PATCH',
				body: JSON.stringify({ roleLevel })
			})
			setStatusMsg('角色已更新')
			await loadUsers()
		} catch (err: any) {
			setStatusMsg(`更新失败: ${err.message}`)
		}
	}

	async function onResetPassword(targetId: number) {
		setStatusMsg('')
		try {
			const data = await api<{ temporaryPassword: string }>(`/api/users/${targetId}/reset-password`, { method: 'POST' })
			setStatusMsg(`临时密码: ${data?.temporaryPassword ?? '已重置'}`)
		} catch (err: any) {
			setStatusMsg(`重置失败: ${err.message}`)
		}
	}

	async function onDeleteUser(targetId: number, roleLevel: number) {
		if (roleLevel === 5) {
			setStatusMsg('禁止删除管理员')
			return
		}
		setStatusMsg('')
		try {
			await api(`/api/users/${targetId}`, { method: 'DELETE' })
			setStatusMsg('已删除')
			await loadUsers()
		} catch (err: any) {
			setStatusMsg(`删除失败: ${err.message}`)
		}
	}

	if (user.roleLevel !== 5) {
		return <div className="p-6">无权限访问</div>
	}

	return (
		<div className="max-w-3xl space-y-4">
			<h2 className="text-lg font-semibold">用户管理</h2>
			{loading && <div role="status">Loading...</div>}
			{error && <div role="status" className="text-red-600">加载失败: {error}</div>}
			{!loading && !error && users.length === 0 && <div role="status">暂无用户</div>}
			{!loading && !error && users.length > 0 && (
				<table className="w-full border text-sm">
					<thead>
						<tr className="bg-gray-100">
							<th className="border px-2 py-1 text-left">ID</th>
							<th className="border px-2 py-1 text-left">Username</th>
							<th className="border px-2 py-1 text-left">Role</th>
							<th className="border px-2 py-1 text-left">Actions</th>
						</tr>
					</thead>
					<tbody>
						{users.map(u => (
							<tr key={u.id}>
								<td className="border px-2 py-1">{u.id}</td>
								<td className="border px-2 py-1">{u.username || u.email || '-'}</td>
								<td className="border px-2 py-1">
									<select aria-label={`role-${u.id}`} defaultValue={u.roleLevel} onChange={e => onUpdateRole(u.id, Number(e.target.value))} className="border rounded px-1 py-0.5">
										{[1,2,3,4,5].map(l => (
											<option key={l} value={l}>{l}</option>
										))}
									</select>
								</td>
								<td className="border px-2 py-1">
									<button className="mr-2 rounded bg-blue-600 text-white px-2 py-1" onClick={() => onResetPassword(u.id)}>重置密码</button>
									<button disabled={u.roleLevel === 5} className="rounded bg-red-600 text-white px-2 py-1 disabled:opacity-50" onClick={() => onDeleteUser(u.id, u.roleLevel)}>删除</button>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
			{statusMsg && <div role="status" className="text-sm text-gray-800">{statusMsg}</div>}
		</div>
	)
}

function AuditLogsPage({ user }: { user: User }) {
	const [items, setItems] = useState<AuditLog[]>([])
	const [total, setTotal] = useState(0)
	const [page, setPage] = useState(1)
	const [pageSize, setPageSize] = useState(10)
	const [userId, setUserId] = useState('')
	const [action, setAction] = useState('')
	const [loading, setLoading] = useState(true)
	const [error, setError] = useState('')

	async function loadLogs(nextPage = page, nextPageSize = pageSize, nextUserId = userId, nextAction = action) {
		setLoading(true)
		setError('')
		try {
			const q = new URLSearchParams()
			q.set('page', String(nextPage))
			q.set('pageSize', String(nextPageSize))
			if (nextUserId) q.set('userId', nextUserId)
			if (nextAction) q.set('action', nextAction)
			const data = await api<Paged<AuditLog>>(`/api/audit-logs?${q.toString()}`)
			setItems(data.items)
			setTotal(data.total)
			setPage(data.page)
			setPageSize(data.pageSize)
		} catch (err: any) {
			setError(err.message)
		} finally {
			setLoading(false)
		}
	}

	useEffect(() => {
		if (user.roleLevel !== 5) return
		loadLogs(1, pageSize, '', '')
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [])

	if (user.roleLevel !== 5) return <div className="p-6">无权限访问</div>

	const totalPages = Math.max(1, Math.ceil(total / pageSize))

	return (
		<div className="max-w-4xl space-y-4">
			<h2 className="text-lg font-semibold">审计日志</h2>
			<div className="bg-white shadow rounded p-4 space-y-3">
				<div className="flex gap-2 items-end">
					<div>
						<label className="block text-sm">User ID</label>
						<input aria-label="filter-userId" className="border rounded px-2 py-1" value={userId} onChange={e => setUserId(e.target.value)} />
					</div>
					<div>
						<label className="block text-sm">Action</label>
						<input aria-label="filter-action" className="border rounded px-2 py-1" value={action} onChange={e => setAction(e.target.value)} />
					</div>
					<button onClick={() => loadLogs(1, pageSize, userId, action)} className="rounded bg-blue-600 text-white px-3 py-1">Apply</button>
				</div>
			</div>
			{loading && <div role="status">Loading...</div>}
			{error && <div role="status" className="text-red-600">加载失败: {error}</div>}
			{!loading && !error && items.length === 0 && <div role="status">暂无数据</div>}
			{!loading && !error && items.length > 0 && (
				<table className="w-full border text-sm">
					<thead>
						<tr className="bg-gray-100">
							<th className="border px-2 py-1 text-left">userId</th>
							<th className="border px-2 py-1 text-left">action</th>
							<th className="border px-2 py-1 text-left">resource</th>
							<th className="border px-2 py-1 text-left">targetId</th>
							<th className="border px-2 py-1 text-left">result</th>
							<th className="border px-2 py-1 text-left">timestamp</th>
						</tr>
					</thead>
					<tbody>
						{items.map(it => (
							<tr key={it.id}>
								<td className="border px-2 py-1">{it.userId}</td>
								<td className="border px-2 py-1">{it.action}</td>
								<td className="border px-2 py-1">{it.resource}</td>
								<td className="border px-2 py-1">{it.targetId}</td>
								<td className="border px-2 py-1">{it.result}</td>
								<td className="border px-2 py-1">{new Date(it.timestamp).toLocaleString()}</td>
							</tr>
						))}
					</tbody>
				</table>
			)}
			<div className="flex items-center gap-2">
				<button aria-label="prev-page" disabled={page <= 1} onClick={() => loadLogs(page - 1)} className="rounded bg-gray-700 text-white px-2 py-1 disabled:opacity-50">Prev</button>
				<div className="text-sm">Page {page} / {totalPages}</div>
				<button aria-label="next-page" disabled={page >= totalPages} onClick={() => loadLogs(page + 1)} className="rounded bg-gray-700 text-white px-2 py-1 disabled:opacity-50">Next</button>
			</div>
		</div>
	)
}

function LayoutShell() {
    const { user, loading } = useAuth()
    const [open, setOpen] = useState(false)
    if (loading) return <div className="p-6">Loading...</div>
    async function onLogout() {
        try {
            await api('/api/auth/logout', { method: 'POST' })
            window.history.replaceState(null, '', '/login')
            window.dispatchEvent(new PopStateEvent('popstate'))
        } catch {}
    }
    return (
        <div className="min-h-screen bg-gray-50 text-gray-900">
            <header className="px-4 py-3 shadow bg-white flex items-center justify-between">
                <h1 className="text-lg font-semibold">OA Frontend</h1>
                <nav className="space-x-4">
                    <Link to="/albums" className="text-blue-600 hover:underline">Albums</Link>
                    <Link to="/my-opinions" className="text-blue-600 hover:underline">My Opinions</Link>
                    {(user?.roleLevel ?? 0) >= 2 && (
                        <Link to="/reports" className="text-blue-600 hover:underline">Reports</Link>
                    )}
                    {user?.roleLevel === 5 && (
                        <>
                            <Link to="/admin" className="text-blue-600 hover:underline">Admin</Link>
                            <Link to="/admin/audit-logs" className="text-blue-600 hover:underline">AuditLogs</Link>
                        </>
                    )}
                    <button className="ml-4 px-3 py-1 rounded bg-gray-700 text-white" onClick={onLogout}>Logout</button>
                    <button className="ml-4 px-3 py-1 rounded bg-blue-600 text-white" onClick={() => setOpen(true)}>Open Modal</button>
                </nav>
            </header>
            <main className="p-6">
                <Routes>
                    <Route path="/albums" element={<AlbumsPage />} />
                    <Route path="/albums/:id" element={<AlbumDetailPage />} />
                    <Route path="/my-opinions" element={<MyOpinionsPage />} />
                    {user && <Route path="/reports" element={<ReportsPage user={user} />} />}
                    {user && <Route path="/admin" element={<UserAdminPage user={user} />} />}
                    {user && <Route path="/admin/audit-logs" element={<AuditLogsPage user={user} />} />}
                </Routes>
            </main>
            <Transition.Root show={open} as={Fragment}>
                <Dialog as="div" className="relative z-10" onClose={setOpen}>
                    <Transition.Child as={Fragment} enter="ease-out duration-300" enterFrom="opacity-0" enterTo="opacity-100" leave="ease-in duration-200" leaveFrom="opacity-100" leaveTo="opacity-0">
                        <div className="fixed inset-0 bg-gray-500 bg-opacity-75 transition-opacity" />
                    </Transition.Child>
                    <div className="fixed inset-0 z-10 overflow-y-auto">
                        <div className="flex min-h-full items-end justify-center p-4 text-center sm:items-center sm:p-0">
                            <Transition.Child as={Fragment} enter="ease-out duration-300" enterFrom="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95" enterTo="opacity-100 translate-y-0 sm:scale-100" leave="ease-in duration-200" leaveFrom="opacity-100 translate-y-0 sm:scale-100" leaveTo="opacity-0 translate-y-4 sm:translate-y-0 sm:scale-95">
                                <Dialog.Panel className="relative transform overflow-hidden rounded-lg bg-white px-4 pb-4 pt-5 text-left shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-lg sm:p-6">
                                    <Dialog.Title as="h3" className="text-base font-semibold leading-6 text-gray-900">Hello Headless UI</Dialog.Title>
                                    <div className="mt-5 sm:mt-6">
                                        <button className="inline-flex w-full justify-center rounded-md bg-blue-600 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700" onClick={() => setOpen(false)}>Close</button>
                                    </div>
                                </Dialog.Panel>
                            </Transition.Child>
                        </div>
                    </div>
                </Dialog>
            </Transition.Root>
        </div>
    )
}

function LoginPage() {
	const { setUser } = useAuth()
	const location = useLocation() as any
	const from = location.state?.from?.pathname || '/albums'
	const [username, setUsername] = useState('admin')
	const [password, setPassword] = useState('password')
	const [error, setError] = useState<string | null>(null)
	async function onSubmit(e: React.FormEvent) {
		e.preventDefault()
		setError(null)
		try {
			await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) })
			const me = await api<User>('/api/auth/me')
			setUser(me)
			window.history.replaceState(null, '', from)
			window.dispatchEvent(new PopStateEvent('popstate'))
		} catch (err: any) {
			setError(err.message)
		}
	}
	return (
		<div className="min-h-screen flex items-center justify-center bg-gray-50">
			<form onSubmit={onSubmit} className="bg-white shadow rounded p-6 space-y-4 w-full max-w-sm">
				<h2 className="text-lg font-semibold">Login</h2>
				{error && <div className="text-red-600 text-sm">{error}</div>}
				<input className="w-full border rounded px-3 py-2" placeholder="Username" value={username} onChange={e => setUsername(e.target.value)} />
				<input className="w-full border rounded px-3 py-2" placeholder="Password" type="password" value={password} onChange={e => setPassword(e.target.value)} />
				<button className="w-full rounded bg-blue-600 text-white py-2 hover:bg-blue-700">Sign in</button>
			</form>
		</div>
	)
}

export default function App() {
    return (
        <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/*" element={<RequireAuth><LayoutShell /></RequireAuth>} />
        </Routes>
    )
}


