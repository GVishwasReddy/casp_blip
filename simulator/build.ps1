# Builds the simulator and tests. Usage: .\build.ps1 [-Test] [-Run]
param([switch]$Test, [switch]$Run)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$gxx = (Get-Command g++ -ErrorAction SilentlyContinue).Source
if (-not $gxx) { $gxx = (Get-Item "$PSScriptRoot\..\*\.tools\mingw64\bin\g++.exe", "$PSScriptRoot\..\..\*\.tools\mingw64\bin\g++.exe" -ErrorAction SilentlyContinue | Select-Object -First 1).FullName }
if (-not $gxx) { throw 'g++ was not found. Install MinGW-w64 and put it on PATH.' }
$env:PATH = "$(Split-Path $gxx);$env:PATH"
New-Item -ItemType Directory -Force build | Out-Null
$core = (Get-ChildItem core\*.cpp).FullName
& $gxx -std=c++17 -O2 -Wall -static tests\test_core.cpp $core -o build\test_core.exe; if ($LASTEXITCODE) { exit 1 }
& $gxx -std=c++17 -O2 -Wall -static sim\main.cpp $core -lws2_32 -o build\clasp-dot-sim.exe; if ($LASTEXITCODE) { exit 1 }
Write-Output 'Built build\clasp-dot-sim.exe'
if ($Test) { & build\test_core.exe; if ($LASTEXITCODE) { exit 1 } }
if ($Run) { Start-Process 'http://localhost:5190'; & build\clasp-dot-sim.exe }
