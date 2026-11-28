# Егор делает

Мультфильм для канала «Егор делает»: анимация на [Remotion](https://www.remotion.dev) (React), голоса — [ElevenLabs](https://elevenlabs.io).

## Запуск на Windows

1. Установите [Node.js](https://nodejs.org/) версии LTS (24 или новее), если его ещё нет.
2. Распакуйте архив, например на рабочий стол.
3. Дважды щёлкните `windows\start-studio.bat`. В первый раз он скачает зависимости (несколько минут), потом откроет Remotion Studio в браузере.

Остальные кнопки в папке `windows`:

- `generate-voices.bat` — заново озвучить реплики, которые вы поменяли в сценарии. В первый раз попросит ключ ElevenLabs и сохранит его в файл `.env` (в git он не попадает).
- `render-video.bat` — собрать готовое видео в `out\episode.mp4`.

## Где что лежит

- `src/episode/script.ts` — сценарий: сцены, реплики и какой голос ElevenLabs у какого персонажа.
- `public/voiceover/` — готовая озвучка (по файлу на реплику) и `manifest.json` с длительностями и таймингом каждого слова.
- `src/episode/Episode.tsx` — сам ролик: композиция `Episode` в Studio.
- `src/characters/` — Егор и Степан (спереди, сбоку, сзади), композиции `Characters` и `Turnaround-*`.
- `src/locations/` — класс, коридор, туалет, кабинки, учительский туалет; композиции `Location-*` и `Locations`.

## Команды для терминала

```console
pnpm i                    # зависимости
pnpm dev                  # Remotion Studio
pnpm voiceover            # озвучить изменённые реплики
pnpm voiceover --only s3-05   # переозвучить одну реплику
pnpm voiceover --force    # переозвучить всё
pnpm render               # out/episode.mp4
```

Озвучке нужен `ELEVENLABS_API_KEY` с правом Text to Speech: создайте `.env` по образцу `.env.example`. Ключ читается только скриптом озвучки и в видео не попадает.

Текст в квадратных скобках в репликах (`[whispers]`, `[shouting]`) — подсказка модели `eleven_v3`, как произносить. Он не озвучивается и не попадает в субтитры.

`.mcp.json` подключает MCP-сервер ElevenLabs для Claude Code (вход через аккаунт ElevenLabs). Аудио, сделанное там, можно привязать к реплике: `pnpm voiceover --import s3-05=<файл или ссылка>`.

## Лицензия

Remotion для некоторых компаний требует платную лицензию: [условия](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md). Для одного автора или команды до трёх человек он бесплатный.
