Param(
    [int[]]$Ports = @(4000, 4173)
)

$ErrorActionPreference = 'SilentlyContinue'

foreach ($port in $Ports) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($conns) {
        $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
        foreach ($procId in $pids) {
            try { Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue } catch {}
        }
        Write-Host ("Killed port {0} PIDs: {1}" -f $port, ($pids -join ','))
    } else {
        Write-Host ("No listener on {0}" -f $port)
    }
}

