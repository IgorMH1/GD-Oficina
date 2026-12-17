$ErrorActionPreference = "SilentlyContinue"
$Port = if ($env:OFICINA_PORT) { $env:OFICINA_PORT } else { "3456" }
$BaseUrl = "http://127.0.0.1:$Port"
$HealthUrl = "$BaseUrl/api/v1/health"
$ProjectRoot = Split-Path -Parent $PSScriptRoot

function Test-LocalServerReady {
  try {
    $response = Invoke-RestMethod -Uri $HealthUrl -TimeoutSec 1
    return ($response.status -eq "ok")
  } catch {
    return $false
  }
}

if (-not (Test-LocalServerReady)) {
  Start-Process -FilePath "node" `
    -ArgumentList "codigo-do-sistema/infraestrutura-do-programa/servidor-local/iniciar-servidor.js" `
    -WorkingDirectory $ProjectRoot `
    -WindowStyle Hidden

  for ($attempt = 0; $attempt -lt 40; $attempt++) {
    Start-Sleep -Milliseconds 150
    if (Test-LocalServerReady) {
      break
    }
  }
}

$edgePath = Get-Command "msedge.exe" -ErrorAction SilentlyContinue
if ($edgePath) {
  Start-Process -FilePath $edgePath.Source -ArgumentList "--app=$BaseUrl", "--start-maximized"
} else {
  Start-Process $BaseUrl
}