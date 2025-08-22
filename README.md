## OA Monorepo

Monorepo with frontend (React + Vite + TS + Tailwind + Headless UI), backend (Express + TS + Prisma/SQLite), and Python microservice (FastAPI).

### Prerequisites
- Node.js 18+
- Python 3.10+
- SQLite (optional CLI)

### Install
1. Install Node deps:
   - Windows PowerShell: `npm install`
2. Create envs:
   - Copy `backend/env.sample` to `backend/.env` and set `DATABASE_URL` and `JWT_SECRET`.
3. Generate Prisma client:
   - `npm -w backend run prisma:generate`

### Dev
- Backend: `npm run dev`
- Frontend: `npm -w frontend run dev`
- Python: `cd python && python -m uvicorn app.main:app --reload`

### Tests
- All: `npm run test:all`
- Frontend only: `npm -w frontend test`
- Backend only: `npm -w backend test`
- Python only: `npm run test:py`
### 常用命令

.\release\scripts\kill_ports.ps1 -Ports 4000,4173 
# 停止指定端口进程 
powershell -NoProfile -ExecutionPolicy Bypass -File .\release\scripts\start_backend.ps1
# 启动后端服务
npm -w backend run dev
# 启动后端服务
powershell -NoProfile -ExecutionPolicy Bypass -File .\release\scripts\start_frontend.ps1
# 启动前端服务
npm -w frontend run dev
# 启动前端服务
powershell -NoProfile -ExecutionPolicy Bypass -File .\release\scripts\kill_ports.ps1 -Ports 4173
# 停止前端服务
powershell -NoProfile -Command "Start-Process -WindowStyle Hidden FilePath npm -ArgumentList '-w','frontend','run','preview'"
# 启动前端服务（preview）

# 启动3个服务：Python、Backend、Frontend
# Python（FastAPI）——仅首次需要创建 venv；若已在运行请跳过启动行，仅做健康检查
cd D:\Programs\OA\python
if (!(Test-Path .venv\Scripts\python.exe)) {
  python -m venv .venv
  .\.venv\Scripts\python.exe -m pip install --upgrade pip fastapi "uvicorn[standard]" pydantic
}
Start-Process -FilePath .\.venv\Scripts\python.exe -ArgumentList "-m","uvicorn","app.main:app","--host","127.0.0.1","--port","8000" -WindowStyle Hidden

# Backend（Node）
cd D:\Programs\OA\backend
Start-Process cmd -ArgumentList "/c","npm run dev"

# Frontend（dev@4173，已配置 proxy）
cd D:\Programs\OA\frontend
Start-Process cmd -ArgumentList "/c","npm run dev"

# 健康检查：Python、Node
(Invoke-WebRequest -Uri http://127.0.0.1:8000/py/health -UseBasicParsing).Content

(Invoke-WebRequest -Uri http://localhost:4000/api/health -UseBasicParsing).Content

Start-Process "http://localhost:4173"

# 管理员登陆并验证身份
$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginBody = @{ email = 'admin@example.com'; password = 'Admin123!' } | ConvertTo-Json
Invoke-RestMethod -Uri 'http://localhost:4000/api/auth/login' -Method Post -ContentType 'application/json' -Body $loginBody -WebSession $s | Out-Null
$me = Invoke-RestMethod -Uri 'http://localhost:4000/api/auth/me' -Method Get -WebSession $s
$me | ConvertTo-Json -Compress

# 批量注册5个用户
$ts = Get-Date -UFormat %s
$emails = @("u1_$ts@ex.com","u2_$ts@ex.com","u3_$ts@ex.com","u4_$ts@ex.com","u5_$ts@ex.com")
$ids = @()
1..5 | ForEach-Object {
  $regBody = @{ email = $emails[$_-1]; password = 'Abcdef1!'; name = "User$_" } | ConvertTo-Json
  $res = Invoke-RestMethod -Uri 'http://localhost:4000/api/auth/register' -Method Post -ContentType 'application/json' -Body $regBody
  $ids += $res.id
}
"REGISTER_IDS=" + ($ids -join ',')