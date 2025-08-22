# PowerShell sample to preview frontend build (offline/intranet)
$ErrorActionPreference = 'Stop'
# Requires frontend/dist already built
npm -w frontend run preview
