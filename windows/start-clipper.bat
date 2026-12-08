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
node -e "const [a, b] = process.versions.node.split('.').map(Number); process.exit(a >= 24 || (a === 22 && b >= 18) ? 0 : 1)"
if errorlevel 1 (
  echo Установленный Node.js слишком старый. Сейчас откроется сайт: скачайте версию LTS, установите поверх старой и запустите этот файл снова.
  start https://nodejs.org/
  pause
  exit /b 1
)
rem Ставит зависимости заново после нового архива или прерванной установки. Если всё на месте, это секунды.
set HAD_MODULES=0
if exist node_modules set HAD_MODULES=1
if "%HAD_MODULES%"=="0" echo Первый запуск: устанавливаю зависимости, это займёт пару минут...
call npx --yes pnpm@10 install
if errorlevel 1 (
  if "%HAD_MODULES%"=="0" goto failed
  echo Не получилось проверить зависимости, запускаю с теми, что уже установлены.
)
echo Запускаю нарезку стримов. Панель управления откроется в браузере: http://127.0.0.1:4545
echo Чтобы остановить, закройте это окно.
call npx --yes pnpm@10 clipper
goto end
:failed
echo Не получилось установить зависимости. Проверьте интернет и запустите этот файл снова. Если не поможет, пришлите скриншот этого окна.
:end
pause
