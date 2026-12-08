@echo off
chcp 65001 >nul
cd /d "%~dp0.."
where node >nul 2>nul
if errorlevel 1 (
  echo Не найден Node.js. Сейчас откроется сайт: скачайте версию LTS, установите и запустите этот файл снова.
  start https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules (
  echo Первый запуск: устанавливаю зависимости, это займёт пару минут...
  call npx --yes pnpm@10 install
  if errorlevel 1 goto end
)
echo Запускаю нарезку стримов. Панель управления откроется в браузере: http://127.0.0.1:4545
echo Чтобы остановить, закройте это окно.
call npx --yes pnpm@10 clipper
:end
pause
