# PowerShell sample to start FastAPI (offline/intranet)
# Prereqs: Python 3.10+, prefer venv at repo root .venv
$ErrorActionPreference = 'Stop'

# Resolve repo root (two levels up from scripts folder)
$repoRoot = Split-Path -Path (Split-Path -Path $PSScriptRoot -Parent) -Parent

# Prefer venv python; fallback to system python if not found
$venvPython = [System.IO.Path]::Combine($repoRoot, '.venv', 'Scripts', 'python.exe')
if (Test-Path $venvPython) {
    $python = $venvPython
} else {
    $python = 'python'
}

# Start FastAPI from python/ working directory
$pyAppDir = [System.IO.Path]::Combine($repoRoot, 'python')
Start-Process -FilePath $python -ArgumentList '-m','uvicorn','app.main:app','--host','127.0.0.1','--port','8000' -WorkingDirectory $pyAppDir
Write-Host 'FastAPI started at http://127.0.0.1:8000'
