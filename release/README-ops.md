# 内网运维手册（Offline/Intranet Ops Runbook）

## Env Vars（与 seq=21 对齐）
- PORT: 后端监听端口，默认 4000
- JWT_SECRET: JWT 签名密钥（必填，生产勿用示例值）
- COOKIE_NAME: 默认 `oa_token`
- COOKIE_SECURE: `true|false`（HTTPS 场景建议 true）
- CORS_ORIGIN: 允许的前端来源（示例 `http://localhost:4173`）
- PYTHON_SERVICE_URL: Python 服务地址（示例 `http://127.0.0.1:8000`）
- PY_GATEWAY_TIMEOUT_MS: 网关到 Python 的超时（默认 5000）
- RATE_LIMIT_WINDOW_MS: 速率窗口（默认 60000）
- RATE_LIMIT_MAX: 窗口内最大请求数（默认 120）
- DATABASE_URL: SQLite 连接（本地 `file:./dev.db`；共享盘示例 `file://///host/share/app.db`）

来源参考：`backend/env.sample`、`docs/role.json`

## Startup / Shutdown（启动/停止）
- 启动顺序：Python → Node 后端 → 前端
- PowerShell 示例：
  1) Python（FastAPI）
     - 运行：`release/scripts/start_python.ps1`
     - 监听：`http://127.0.0.1:8000`
  2) 后端（Node）
     - 运行：`release/scripts/start_backend.ps1`
     - 监听：`http://localhost:4000`
  3) 前端（预览）
     - 运行：`release/scripts/start_frontend.ps1`
     - 监听：`http://localhost:4173`
- 停止：在对应终端 Ctrl+C 或任务管理器结束 `node`/`python` 进程。

## Backup / Restore（备份/恢复）
- SQLite（共享盘 UNC 示例）：
  - 备份命令（PowerShell）：
    - `Copy-Item \\host\share\app.db \\host\share\backup\app-$(Get-Date -Format yyyyMMddHHmmss).db -Force`
  - 恢复命令（覆盖式）：
    - `Copy-Item \\host\share\backup\app-20250101010101.db \\host\share\app.db -Force`
- 建议：最小保留 7 份，按日期轮转。

## Migrations（数据库迁移）
- 部署执行：`npx prisma migrate deploy`
- 客户端已生成（离线可用）。
- 回滚建议：优先通过“备份/恢复”实现；严禁生产直接 `migrate reset`。

## Seeding（数据种子）
- 执行：`npm -w backend run seed`
- 种子文件：`release/seed.ts`

## Health Probes（健康探针）
- 后端：`GET http://localhost:4000/api/health` → `{ ok: true }`
- Python：`GET http://127.0.0.1:8000/py/health` → `{ ok: true }`

## Logs & Rotation（日志与轮转）
- 默认输出到控制台。内网可使用 PowerShell 将输出重定向到文件：
  - `npm -w backend run start *> backend.log`
- 建议：按天归档并清理超过 14 天的日志。

## Troubleshooting（排障矩阵）
- 429 Too Many Requests：
  - 现象：返回 `{ error:'Too Many Requests', code:'RATE_LIMITED', details:{ retryAfterMs, requestId } }`
  - 处理：调大 `RATE_LIMIT_MAX` 或延长 `RATE_LIMIT_WINDOW_MS`；记录 `X-Request-Id` 排查。
- 502 Bad Gateway（网关到 Python 下游 5xx）：
  - 现象：返回 `{ error:'Bad Gateway', code:'BAD_GATEWAY', details:{ downstreamStatus } }`
  - 处理：检查 Python 服务是否异常、查看 Python 日志；恢复后重试。
- 504 Gateway Timeout（网关超时）：
  - 现象：返回 `{ error:'Gateway Timeout', code:'GATEWAY_TIMEOUT' }`
  - 处理：调大 `PY_GATEWAY_TIMEOUT_MS` 或优化 Python 处理；确认网络连通。

## Security & RBAC（安全与权限）
- JWT 使用 HttpOnly Cookie（SameSite=lax）；HTTPS 建议 `COOKIE_SECURE=true`。
- RBAC：管理员（roleLevel=5）方可访问用户管理与审计。
- CORS：`CORS_ORIGIN` 限定受信任来源。

## Rate Limits（速率限制）
- 调整项：`RATE_LIMIT_WINDOW_MS`、`RATE_LIMIT_MAX`
- 观测：命中 429 时响应头含 `X-Request-Id`。

## OpenAPI Update（契约更新）
- 若后端已启动（Node 导出示例）：
```bash
node -e "(async()=>{try{const r=await fetch('http://localhost:4000/api/docs');const t=await r.text();require('fs').writeFileSync('release/openapi.json',t||'{}')}catch(e){const f={openapi:'3.0.0',info:{title:'OA API',version:'0.1.0'},paths:{}};require('fs').writeFileSync('release/openapi.json',JSON.stringify(f))}})()"
```
- 未启动时：使用上面命令自动写入最小占位 JSON。

## 附录（端口与顺序）
- Python: 8000 → 后端: 4000 → 前端: 4173
- 与 seq=21 部署计划一致；不新增前端 env。
