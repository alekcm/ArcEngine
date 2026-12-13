@echo off
rem ==========================================================================
rem  ArcEngine - Forbidden Stars: open the LAN port in Windows Firewall
rem
rem  This is a shortcut for the one thing fs.bat does automatically. Kept for
rem  people who already have the server running in another window and only need
rem  the firewall rule, or who want to close it again.
rem
rem    fs-open-port.bat            -> open port 8080
rem    fs-open-port.bat 9000       -> open port 9000
rem    fs-open-port.bat --remove   -> delete the rules again
rem ==========================================================================
setlocal
cd /d "%~dp0"

set "PORT=8080"
set "ACTION="
for %%A in (%*) do (
    if /i "%%A"=="--remove" (set "ACTION=remove") else (
        echo %%A | findstr /r "^[0-9][0-9]*$" >nul && set "PORT=%%A"
    )
)

where node >nul 2>nul
if errorlevel 1 (
    echo   [x] Node.js not found in PATH.
    pause
    exit /b 1
)

rem --- administrator rights --------------------------------------------------
net session >nul 2>&1
if errorlevel 1 (
    echo   Administrator rights are needed - asking for them...
    if defined ACTION (
        powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -ArgumentList '%PORT%','--remove' -Verb RunAs"
    ) else (
        powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -FilePath '%~f0' -ArgumentList '%PORT%' -Verb RunAs"
    )
    exit /b
)

if defined ACTION (
    node -e "import('./tools/fs-net-address.mjs').then(async m=>{const r=await m.closePort(%PORT%);console.log(r.ok?'  Port %PORT% is closed for inbound again.':'  Failed: '+r.error);})"
) else (
    node -e "import('./tools/fs-net-address.mjs').then(async m=>{const r=await m.openPort(%PORT%);console.log(r.ok?'  Port %PORT% is open for inbound (private networks).':'  Failed: '+r.error);})"
)
echo.
pause
endlocal
