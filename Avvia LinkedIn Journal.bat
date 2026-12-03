@echo off
setlocal
cd /d "%~dp0"
set "PORT=3000"
start "" /min cmd /c "npm start"
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:3000"
