@echo off
rem ==========================================================================
rem  Dune - game table (Windows launcher)
rem  Starts the Dune game table (tools/dev-server.mjs) and opens the browser.
rem  Needs Node.js only - no npm install or build step.
rem
rem    run.bat                  -> port 8090 (or the next free one), opens browser
rem    run.bat 9000             -> port 9000
rem    run.bat 9000 --no-open   -> do not open a browser
rem ==========================================================================
setlocal
cd /d "%~dp0" || exit /b 1

where node >nul 2>nul
if errorlevel 1 (
    echo.
    echo   [x] Node.js not found in PATH.
    echo       Install it from https://nodejs.org/ ^(LTS^) and run this file again.
    echo.
    pause
    exit /b 1
)

set "NO_OPEN="
for %%A in (%*) do if /i "%%~A"=="--no-open" set "NO_OPEN=1"

echo.
echo   Dune - game table
echo   ----------------------------------------------
if defined NO_OPEN (
    echo   Browser auto-open disabled. Open the URL printed below.
) else (
    echo   The browser will open automatically.
)
echo   Ctrl+C stops the server.
echo.

node tools\dev-server.mjs %*
set "RC=%ERRORLEVEL%"
if not "%RC%"=="0" if not "%RC%"=="130" if not "%RC%"=="-1073741510" (
    echo.
    echo   [x] The server exited with an error - see the message above.
    pause
)
endlocal & exit /b %RC%
