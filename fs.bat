@echo off
rem ==========================================================================
rem  ArcEngine - Forbidden Stars: the ONE file to run
rem
rem  Starts the LAN server, checks the firewall and opens the port if needed,
rem  then opens a browser. The printed invite link (with the room code) is for
rem  the friends in the same network; the plain address also lands in the common
rem  room. Needs Node.js only - the kit itself has zero dependencies.
rem
rem    fs.bat                 -> port 8080 (or the next free one), browser opens
rem    fs.bat 9000            -> port 9000
rem    fs.bat 9000 --no-open  -> do not open a browser
rem    fs.bat --diag          -> connection check instead of the game
rem    fs.bat --link          -> the link to send friends (game already running)
rem    fs.bat --no-firewall   -> do not touch the firewall rules
rem
rem  Why the firewall is handled here. Windows allows Node.js only on the ports
rem  it was asked about once, and only for the network it was asked on. A game
rem  that already works on another port (say Nemesis on 8090) keeps its rule
rem  while this one stays closed - and on the host's own machine everything
rem  looks fine, because localhost never reaches the firewall. Opening a port
rem  needs administrator rights, so this file asks for them; if they are refused
rem  the game still starts and says what the friends will face.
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

rem --- collect the arguments (no delayed expansion: paths may contain !) ------
set "PORT_ARG="
set "EXTRA="
for %%A in (%*) do (
    echo %%A | findstr /r "^[0-9][0-9]*$" >nul && set "PORT_ARG=--port=%%A"
)
echo %* | findstr /i /c:"--no-open" >nul && set "EXTRA=%EXTRA% --no-open"
echo %* | findstr /i /c:"--no-firewall" >nul && set "EXTRA=%EXTRA% --no-firewall"
echo %* | findstr /i /c:"--diag" >nul && set "EXTRA=%EXTRA% --diag"
echo %* | findstr /i /c:"--link" >nul && set "EXTRA=%EXTRA% --link"

rem --- administrator rights: needed only to open the firewall port -----------
rem Only reading commands (--diag, --link) never ask for elevation.
set "READ_ONLY="
echo %* | findstr /i /c:"--diag" >nul && set "READ_ONLY=1"
echo %* | findstr /i /c:"--link" >nul && set "READ_ONLY=1"
if not defined READ_ONLY (
    net session >nul 2>&1
    if errorlevel 1 (
        if not defined FS_ELEVATED (
            echo.
            echo   Windows Firewall: чтобы друзья могли войти, нужно открыть порт,
            echo   а для этого нужны права администратора. Сейчас будет запрос UAC.
            echo   Откажетесь - игра запустится, но друзья не смогут подключиться.
            echo.
            rem FS_ELEVATED tells the elevated copy to skip the browser tab (the
            rem original window already opened one) and not to elevate again.
            set "FS_ELEVATED=1"
            powershell -NoProfile -ExecutionPolicy Bypass -Command "$env:FS_ELEVATED='1'; Start-Process -FilePath '%~f0' -ArgumentList '%*' -Verb RunAs -ErrorAction Stop" 2>nul
            if not errorlevel 1 exit /b
            echo   [i] Без прав администратора: продолжаю как есть.
            echo.
        )
    )
)

node tools\fs-launch.mjs %PORT_ARG% %EXTRA%

if errorlevel 1 (
    echo.
    echo   [x] Сервер завершился с ошибкой - смотрите сообщение выше.
    pause
)
endlocal
