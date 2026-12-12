@echo off
rem ==========================================================================
rem  Nemesis - LAN server. Needs Node.js only (zero dependencies).
rem    nemesis.bat          -> port 8090 (or the next free one)
rem    nemesis.bat 9000     -> port 9000
rem  Friends connect to http://<your LAN IP>:<port> (printed at startup).
rem  This server is the ONLY entrance to the game: the kit's dev server
rem  (run.bat), the editor (editor.bat) and a file opened from disk show a
rem  note instead of the table - they have no /ws.
rem ==========================================================================
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
    echo   [x] Node.js not found in PATH. Install it from https://nodejs.org/ ^(LTS^).
    pause
    exit /b 1
)
set "PORT=8090"
if not "%~1"=="" set "PORT=%~1"
rem A checkout that came out of a bad merge dies on "Unexpected token '<<'" before the game
rem starts. The repair puts back any file that still carries conflict markers and says what it did;
rem it never touches a file that parses, and it is silent when everything is clean.
if exist "%~dp0..\tools\repair-checkout.mjs" node "%~dp0..\tools\repair-checkout.mjs"
rem The server walks up to the next free port when this one is taken and prints the port it took.
rem Opening localhost:%PORT% blindly landed on whatever else held the port (often the editor from
rem editor.bat, which also starts at 8090) - the owner then sat in the wrong window and read ITS
rem address to his friends. Server output is mirrored here and watched for the real "localhost:N".
set "LOG=%TEMP%\nemesis-server.log"
if exist "%LOG%" del "%LOG%" >nul 2>nul
start "" /b cmd /c "node server.mjs --port=%PORT% ^>^> ""%LOG%"" 2^>^&1"
set "URL="
for /L %%I in (1,1,90) do (
    if not defined URL (
        for /f "tokens=2 delims=:" %%P in ('findstr /r /c:"localhost:[0-9][0-9]*" "%LOG%"') do if not defined URL set "URL=http://localhost:%%P"
        if not defined URL ping -n 2 127.0.0.1 >nul
    )
)
type "%LOG%"
if defined URL (
    start "" "%URL%/client/"
) else (
    echo   [x] Сервер не напечатал адрес. Запустите вручную: node server.mjs --port=%PORT%
)
pause
endlocal
