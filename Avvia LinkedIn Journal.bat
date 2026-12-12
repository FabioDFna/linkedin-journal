@echo off
setlocal
cd /d "%~dp0"
set "LOG=%TEMP%\linkedin-journal-server.log"

where node >nul 2>nul
if errorlevel 1 goto :failed
where npm >nul 2>nul
if errorlevel 1 goto :failed

if not exist "node_modules\express\package.json" goto :install
if not exist "node_modules\pdfkit\package.json" goto :install
if not exist "node_modules\better-sqlite3\package.json" goto :install
goto :start_server

:install
echo Installazione o aggiornamento delle dipendenze...
call npm ci
if errorlevel 1 goto :failed

:start_server
for /f %%P in ('powershell -NoProfile -Command "$listener = [System.Net.Sockets.TcpListener]::new(0); $listener.Start(); $port = $listener.LocalEndpoint.Port; $listener.Stop(); $port"') do set "PORT=%%P"
if not defined PORT goto :failed

if exist "%LOG%" del /q "%LOG%" >nul 2>nul
start "" /min powershell -NoProfile -Command "npm start *> '%LOG%'"
powershell -NoProfile -Command "$url = 'http://127.0.0.1:%PORT%/'; $deadline = (Get-Date).AddSeconds(45); while ((Get-Date) -lt $deadline) { try { $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2; if ($response.StatusCode -eq 200) { exit 0 } } catch {}; Start-Sleep -Milliseconds 500 }; exit 1"
if errorlevel 1 goto :failed

echo LinkedIn Journal avviato su http://127.0.0.1:%PORT%/
start "" "http://127.0.0.1:%PORT%"
exit /b 0

:failed
echo Impossibile avviare LinkedIn Journal.
echo Controlla che Node.js e npm siano installati, poi riprova.
if exist "%LOG%" (
  echo.
  echo Ultime righe del log del server:
  powershell -NoProfile -Command "Get-Content -LiteralPath '%LOG%' -Tail 30"
)
pause
exit /b 1
