@echo off
rem Double-click to back up Vamira. Docker Desktop must be running.
cd /d "%~dp0"
set "DEST=%USERPROFILE%\Vamira backups"
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyy-MM-dd-HHmmss"') do set "STAMP=%%i"
set "NAME=Vamira %STAMP%.vamira-backup"
if not exist "%DEST%" mkdir "%DEST%"

docker compose exec app npx tsx src/scripts/backup.ts create "/data/%NAME%"
if errorlevel 1 goto failed
docker compose cp "app:/data/%NAME%" "%DEST%\%NAME%"
if errorlevel 1 goto failed
docker compose exec app rm "/data/%NAME%"
echo.
echo Backup saved to "%DEST%\%NAME%"
echo Copy it to an external drive or cloud folder, and keep the passphrase in your password manager.
pause
exit /b 0

:failed
echo.
echo The backup did not finish. Check that Docker Desktop is running and Vamira is started, then try again.
pause
exit /b 1
