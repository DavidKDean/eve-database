@echo off
setlocal
set "EVE_PROJECT_DIR=%~dp0"
powershell.exe -NoProfile -Command ^
  "$ErrorActionPreference = 'Stop';" ^
  "$url = 'http://127.0.0.1:47654/index.html';" ^
  "function Test-EveServer { try { $page = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 2; return ($page.StatusCode -eq 200 -and $page.Content -match '<title>EVE Database</title>') } catch { return $false } };" ^
  "$chromePaths = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ } | ForEach-Object { Join-Path $_ 'Google\Chrome\Application\chrome.exe' };" ^
  "$chrome = $chromePaths | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1;" ^
  "if (-not $chrome) { throw 'Google Chrome was not found in the standard installation locations.' };" ^
  "if (-not (Test-EveServer)) {" ^
  "  $electron = Join-Path $env:EVE_PROJECT_DIR 'node_modules\electron\dist\electron.exe';" ^
  "  if (-not (Test-Path -LiteralPath $electron -PathType Leaf)) { throw 'Run npm install in the project folder before using this shortcut.' };" ^
  "  Start-Process -FilePath $electron -WorkingDirectory $env:EVE_PROJECT_DIR -ArgumentList '.', '--browser', '--no-open-browser' -WindowStyle Hidden;" ^
  "  $deadline = [DateTime]::UtcNow.AddSeconds(30);" ^
  "  do { Start-Sleep -Milliseconds 250; $ready = Test-EveServer } until ($ready -or [DateTime]::UtcNow -ge $deadline);" ^
  "  if (-not $ready) { throw 'The EVE Database server did not respond on port 47654.' };" ^
  "};" ^
  "Start-Process -FilePath $chrome -ArgumentList $url"
if errorlevel 1 pause
