# PowerShell sample to start Node backend (offline/intranet)
$ErrorActionPreference = 'Stop'
$env:PORT = '4000'
# Required envs (align with seq=21)
if (-not $env:JWT_SECRET) { $env:JWT_SECRET = 'please_set_in_env' }
if (-not $env:CORS_ORIGIN) { $env:CORS_ORIGIN = 'http://localhost:4173' }
if (-not $env:PYTHON_SERVICE_URL) { $env:PYTHON_SERVICE_URL = 'http://127.0.0.1:8000' }
if (-not $env:DATABASE_URL) { $env:DATABASE_URL = 'file:./dev.db' }
# Start
npm -w backend run start
