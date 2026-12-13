@echo off
rem ==========================================================================
rem  ArcEngine - Forbidden Stars: open the LAN port in Windows Firewall
rem
rem  Why this file exists. Windows Firewall allows Node.js only on the ports it
rem  was asked about once, and only for the network it was asked on. A game that
rem  already works (say, Nemesis on 8090) keeps its rule, while Forbidden Stars
rem  on 8080 stays closed - and from the host's own browser everything looks
rem  fine, because localhost never reaches the firewall.
rem
rem  This adds one inbound rule for TCP 8080 (private networks) and shows the
rem  result. Administrator rights are requested automatically.
rem
rem    fs-open-port.bat        -> open port 8080
rem    fs-open-port.bat 9000   -> open port 9000
rem    fs-open-port.bat --remove  -> delete the rule again
rem ==========================================================================
setlocal
cd /d "%~dp0"

set "PORT=8080"
set "REMOVE="
for %%A in (%*) do (
    if /i "%%A"=="--remove" (set "REMOVE=1") else (
        echo %%A | findstr /r "^[0-9][0-9]*$" >nul && set "PORT=%%A"
    )
)

rem --- Administrator check: relaunch elevated if needed -----------------------
net session >nul 2>&1
if errorlevel 1 (
    echo.
    echo   Нужны права администратора — запрашиваю...
    if defined REMOVE (
        powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -Verb RunAs -FilePath '%~f0' -ArgumentList '%PORT%','--remove'"
    ) else (
        powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process -Verb RunAs -FilePath '%~f0' -ArgumentList '%PORT%'"
    )
    exit /b
)

set "RULE=FS LAN %PORT%"

if defined REMOVE (
    echo.
    echo   Удаляю правило "%RULE%"...
    netsh advfirewall firewall delete rule name="%RULE%" >nul 2>&1
    netsh advfirewall firewall delete rule name="Forbidden Stars %PORT%" >nul 2>&1
    echo   Готово. Порт %PORT% снова закрыт для входящих.
    echo.
    pause
    exit /b 0
)

echo.
echo   Открываю входящий TCP-порт %PORT% для частных сетей...
netsh advfirewall firewall delete rule name="%RULE%" >nul 2>&1
netsh advfirewall firewall add rule name="%RULE%" dir=in action=allow protocol=TCP localport=%PORT% profile=private
if errorlevel 1 (
    echo.
    echo   [x] Не удалось добавить правило. Скопируйте и выполните вручную в PowerShell
    echo       от имени администратора:
    echo       netsh advfirewall firewall add rule name="%RULE%" dir=in action=allow protocol=TCP localport=%PORT% profile=private
    echo.
    pause
    exit /b 1
)

echo.
echo   ==========================================================
echo    Порт %PORT% открыт для входящих подключений (частная сеть).
echo   ==========================================================
echo.
echo   Теперь запустите fs.bat и отправьте друзьям ссылку из его окна.
echo.
echo   Важно: правило действует для сетей, помеченных в Windows как
echo   "Частная". Если ваша Wi-Fi помечена как "Общедоступная", Windows
echo   спрашивает про сеть при первом подключении — выберите "Частная".
echo   Проверить: Параметры - Сеть и Интернет - Свойства сети.
echo.
echo   Если друзья по-прежнему не заходят, проверьте: у них должна быть
echo   та же домашняя сеть (не гостевая Wi-Fi и не мобильный интернет).
echo.
pause
endlocal
