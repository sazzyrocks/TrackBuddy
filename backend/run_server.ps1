$ErrorActionPreference = 'Stop'
$env:PATH = "C:\msys64\ucrt64\bin;" + $env:PATH

$ServerExe = Join-Path $PSScriptRoot "build\trackbuddy_server.exe"
$EnvFile = Join-Path $PSScriptRoot ".env"

if (-not (Test-Path $ServerExe)) {
  throw "Server binary not found at $ServerExe. Build with CMake first."
}

& $ServerExe $EnvFile
