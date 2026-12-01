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

## Нарезка стримов в прямом эфире

Программа в папке `clipper/` смотрит стримы прямо во время эфира. Она хранит последние 10 минут записи, сама находит яркие моменты, вырезает вертикальные клипы 9:16 (стрим по центру, размытый фон по краям) и может сразу публиковать их в YouTube Shorts.

Как она находит моменты:

- **чат** (только Twitch): за 10 секунд пришло намного больше сообщений, чем обычно. Сообщения со словами из `keywords` (KEKW, «ору», «клип»...) считаются за два;
- **звук** (любая площадка): кусок стрима заметно громче обычного (крик, смех, взрыв);
- **вручную**: нажмите Enter в окне программы, и она вырежет клип из всех идущих стримов.

В клип попадает 25 секунд до момента и 10 после. Чтобы не было по клипу каждую секунду, следующий момент ловится не раньше чем через 90 секунд.

Запуск: `windows\start-clipper.bat` или `pnpm clipper`. При первом запуске программа создаст `clipper.config.json`: впишите туда ссылки на каналы (Twitch, YouTube, Kick — всё, что открывает [yt-dlp](https://github.com/yt-dlp/yt-dlp)). ffmpeg и yt-dlp скачаются в папку `tools` автоматически, на Mac ffmpeg ставится через `brew install ffmpeg`. Клипы сохраняются в `out\clipper\clips`, список с причинами — в `clips.jsonl`.

Настройки в `clipper.config.json` (всё необязательно):

| Поле | Что значит |
| --- | --- |
| `quality` | качество записи, например `best[height<=720]/best` для слабого компьютера |
| `clip.preRollSeconds`, `clip.postRollSeconds` | сколько секунд до и после момента |
| `clip.vertical` | `false` — оставить исходный горизонтальный кадр |
| `detector.cooldownSeconds` | минимум секунд между клипами одного канала |
| `detector.chat.minMessages`, `multiplier` | сколько сообщений за 10 с и во сколько раз больше обычного нужно для клипа |
| `detector.audio.thresholdDb` | на сколько дБ громче обычного должен быть звук |
| `publish.youtube` | публикация: `enabled`, `privacy` (`private` / `unlisted` / `public`), `maxPerHour`, `title`, `description`, `tags` |

### Публикация в YouTube Shorts

1. В [Google Cloud Console](https://console.cloud.google.com/) создайте проект, включите **YouTube Data API v3**, затем в **Credentials** создайте **OAuth client ID** типа **Desktop app**.
2. Запустите `windows\youtube-login.bat` (или `pnpm clipper:youtube-login`), вставьте Client ID и Client Secret и войдите в аккаунт канала. Ключи сохранятся в `.env`.
3. В `clipper.config.json` поставьте `"publish": { "youtube": { "enabled": true } }`.

Пока Google не проверит ваше приложение, YouTube делает загруженные через API видео приватными, а квоты хватает примерно на 6 загрузок в сутки. По умолчанию клипы и так загружаются приватными (`privacy: "private"`): сначала посмотрите несколько штук, потом переключите на `public`.

Чужие стримы — чужой контент. Публикуйте клипы только с разрешения стримеров, иначе канал получит жалобы на нарушение авторских прав.

## Лицензия

Remotion для некоторых компаний требует платную лицензию: [условия](https://github.com/remotion-dev/remotion/blob/main/LICENSE.md). Для одного автора или команды до трёх человек он бесплатный.
