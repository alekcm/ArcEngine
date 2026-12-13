@echo off
rem ==========================================================================
rem  ArcEngine - Forbidden Stars: why friends cannot connect
rem
rem  Shortcut for `fs.bat --diag`. Kept because "diag" is easier to remember
rem  in the middle of a game night. The check runs on THIS computer (the one
rem  with the server up) and reads the real Windows Firewall rules.
rem
rem    fs-diag.bat          -> check the server on port 8080
rem    fs-diag.bat 9000     -> another port
rem ==========================================================================
setlocal
cd /d "%~dp0"
call "%~dp0fs.bat" --diag %*
endlocal
