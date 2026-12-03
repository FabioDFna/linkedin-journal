@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules\express\package.json" (
  echo Installazione delle dipendenze...
  call npm ci
  if errorlevel 1 goto :failed
)

for /f %%P in ('powershell -NoProfile -Command "$listener = [System.Net.Sockets.TcpListener]::new(0); $listener.Start(); $port = $listener.LocalEndpoint.Port; $listener.Stop(); $port"') do set "PORT=%%P"
if not defined PORT goto :failed

start "" /min cmd /c "npm start"
powershell -NoProfile -Command "$url = 'http://127.0.0.1:%PORT%/'; $deadline = (Get-Date).AddSeconds(45); while ((Get-Date) -lt $deadline) { try { $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2; if ($response.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 goto :failed

echo LinkedIn Journal avviato su http://127.0.0.1:%PORT%/
start "" "http://127.0.0.1:%PORT%"
exit /b 0

:failed
echo Impossibile avviare LinkedIn Journal. Controlla che Node.js e npm siano installati e riprova.
pause
exit /b 1
