@echo off
chcp 65001 >nul
cd /d "%~dp0.."
if not exist node_modules (
  echo Сначала запустите start-clipper.bat один раз.
  pause
  exit /b 1
)
echo Подключаю канал YouTube для публикации клипов...
call npx --yes pnpm@10 clipper:youtube-login
pause
