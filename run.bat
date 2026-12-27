@echo off
rem ==========================================================================
rem  ArcEngine - EU4: The Grand Campaign (S2-01)
rem
rem  Starts the GAME server (tools/eu-server.mjs) and opens the browser.
rem  This is the one that serves the page AND holds the live table, so the
rem  lobby, the seats and the game state all work.
rem
rem  Needs Node.js only - the kit has zero dependencies.
rem
rem    run.bat                  -> port 8090 (or the next free one), opens browser
rem    run.bat 9000             -> port 9000
rem    run.bat 9000 --no-open   -> do not open a browser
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

set "PORT_ARG="
set "OPEN_ARG="
for %%A in (%*) do (
    echo %%A | findstr /r "^[0-9][0-9]*$" >nul && set "PORT_ARG=--port=%%A"
    if /i "%%A"=="--no-open" set "OPEN_ARG=--no-open"
)

echo.
echo   EU4: The Grand Campaign - game server
echo   ----------------------------------------------
echo   The browser will open on the game table.
echo   Ctrl+C stops the server.
echo.

node tools\eu-server.mjs %PORT_ARG% %OPEN_ARG%

if errorlevel 1 (
    echo.
    echo   [x] The server exited with an error - see the message above.
    pause
)
endlocal
