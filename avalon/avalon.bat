@echo off
rem ==========================================================================
rem  Tainted Grail: Fall of Avalon - LAN server. Needs Node.js only.
rem    avalon.bat          -> port 8085 (or next free), opens browser
rem    avalon.bat 9000     -> port 9000
rem ==========================================================================
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo   [x] Node.js not found in PATH. Install it from https://nodejs.org/
    pause
    exit /b 1
)
set "PORT=8085"
if not "%~1"=="" set "PORT=%~1"
node server.mjs --port=%PORT%
if errorlevel 1 pause
endlocal
