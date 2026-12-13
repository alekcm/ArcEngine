@echo off
rem ==========================================================================
rem  ArcEngine - Forbidden Stars: why friends cannot connect
rem  Runs the connection check on THIS computer (the one with the server up).
rem  It looks at the running server, the LAN addresses and the firewall.
rem
rem    fs-diag.bat          -> check the server on port 8080
rem    fs-diag.bat 9000     -> another port
rem ==========================================================================
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
    echo.
    echo   [x] Node.js not found in PATH.
    echo       Install it from https://nodejs.org/ ^(LTS^) and run this file again.
    echo.
    pause
    exit /b 1
)

node tools\fs-net-diagnose.mjs %*
set "RC=%ERRORLEVEL%"
echo.
pause
exit /b %RC%
