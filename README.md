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


npm -w backend run prisma:generate
# 生成 prisma client

npm -w backend run prisma:migrate
# 迁移数据库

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

# 启动浏览器
Start-Process "http://localhost:4173"

# 管理员登陆并验证身份
$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$loginBody = @{ email = 'admin@example.com'; password = 'Admin123!' } | ConvertTo-Json
Invoke-RestMethod -Uri 'http://localhost:4000/api/auth/login' -Method Post -ContentType 'application/json' -Body $loginBody -WebSession $s | Out-Null
$me = Invoke-RestMethod -Uri 'http://localhost:4000/api/auth/me' -Method Get -WebSession $s
$me | ConvertTo-Json -Compress

# 批量注册5个用户
# 前置：确保已完成步骤1，变量 $s 为管理员已登录的 WebRequestSession
$ts = Get-Date -UFormat %s
$users = 'wangrca','mengzy','liangqd','yanwei','wangdd'
$domain = '@ex.com'
$emails = @()
$ids = @()

for ($i=0; $i -lt $users.Count; $i++) {
  $email = "$($users[$i])$ts$domain"
  $emails += $email
  $regBody = @{ email = $email; password = 'Abcdef1!'; name = $users[$i] } | ConvertTo-Json
  $res = Invoke-RestMethod -Uri 'http://localhost:4000/api/auth/register' -Method Post -ContentType 'application/json' -Body $regBody
  $ids += $res.id
}

"REGISTERED:"
for ($i=0; $i -lt $users.Count; $i++) {
  "{0} -> {1} (id={2})" -f $users[$i], $emails[$i], $ids[$i]
}

# 账户创建图纸

$ts = Get-Date -UFormat %s

# 登录 mengzy（应为 roleLevel=2）
$sMeng = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$bodyMeng = @{ email = $EmailMeng; password = 'Abcdef1!' } | ConvertTo-Json
Invoke-RestMethod -Uri 'http://localhost:4000/api/auth/login' -Method Post -ContentType 'application/json' -Body $bodyMeng -WebSession $sMeng | Out-Null

# 创建图册
$alb = Invoke-RestMethod -Uri 'http://localhost:4000/api/albums' -Method Post -ContentType 'application/json' -Body (@{ code = "ALB_$ts"; projectNo = 'P100'; plant = 'A' } | ConvertTo-Json) -WebSession $sMeng
$albumId = $alb.id
"ALBUM_ID=$albumId"

# 创建 3 张图纸
$drawIds = @()
1..3 | ForEach-Object {
  $dr = Invoke-RestMethod -Uri 'http://localhost:4000/api/drawings' -Method Post -ContentType 'application/json' -Body (@{ albumId = $albumId; code = ("D{0}_{1}" -f $_,$ts); name = ("Drawing {0}" -f $_); status = 'new' } | ConvertTo-Json) -WebSession $sMeng
  $drawIds += $dr.id
}
"DRAW_IDS=" + ($drawIds -join ',')
# 选定其中一张用来评论
$TargetDrawId = $drawIds[0]
"TARGET_DRAW=$TargetDrawId"

# 验证图纸 28 的评论数量≥3
$opinions = Invoke-RestMethod -Uri 'http://localhost:4000/api/drawings/28/opinions' -Method Get
$opinions | ConvertTo-Json -Compress

# 可选：查看相册与图纸
Invoke-RestMethod -Uri 'http://localhost:4000/api/albums/27' -Method Get | ConvertTo-Json -Compress
Invoke-RestMethod -Uri 'http://localhost:4000/api/albums/27/drawings?page=1&pageSize=10' -Method Get | ConvertTo-Json -Compress

# 登录管理员拿到会话
$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$body = @{ email = 'mengzy1755862173.02506@ex.com'; password = 'Admin123!' } | ConvertTo-Json
Invoke-WebRequest -Uri 'http://localhost:4000/api/auth/login' -Method Post -ContentType 'application/json' -Body $body -WebSession $s | Out-Null

# 带会话获取图纸 28 的评论
$opinions = Invoke-RestMethod -Uri 'http://localhost:4000/api/drawings/28/opinions' -Method Get -WebSession $s
$opinions | ConvertTo-Json -Compress

# 临时检测
node scripts/set_admin_password.js password --force
$s = New-Object Microsoft.PowerShell.Commands.WebRequestSession
$body = @{ username='admin'; password='password' } | ConvertTo-Json
Invoke-WebRequest -Uri 'http://localhost:4000/api/auth/login' -Method Post -ContentType 'application/json' -Body $body -WebSession $s | Out-Null
Invoke-WebRequest -Uri 'http://localhost:4000/api/auth/me' -Method Get -WebSession $s | Select-Object -ExpandProperty Content