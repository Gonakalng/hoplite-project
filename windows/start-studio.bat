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
  if errorlevel 1 goto failed
)
echo Запускаю Remotion Studio. Она откроется в браузере. Чтобы остановить, закройте это окно.
call npx --yes pnpm@10 dev
goto end
:failed
echo Не получилось установить зависимости. Пришлите скриншот этого окна.
:end
pause
