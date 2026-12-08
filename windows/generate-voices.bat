@echo off
chcp 65001 >nul
cd /d "%~dp0.."
if not exist node_modules (
  echo Сначала запустите start-studio.bat один раз.
  pause
  exit /b 1
)
if not exist .env (
  set /p KEY=Вставьте ключ ElevenLabs ^(начинается с sk_^) и нажмите Enter: 
  call echo ELEVENLABS_API_KEY=%%KEY%%> .env
)
echo Озвучиваю реплики, которые изменились в src\episode\script.ts...
call npx --yes pnpm@10 voiceover
pause
