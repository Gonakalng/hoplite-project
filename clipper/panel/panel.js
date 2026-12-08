// The clipper's control panel. Plain browser JavaScript, no build step:
// state comes from the server over /api/events, actions go to /api/*.

import { burst, burstAt, floaters, setupMascot, setupPointerFx, setupTabIndicator } from "./fx.js";

const $ = (selector, root = document) => root.querySelector(selector);

const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "class") node.className = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
};

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function toast(message, error = false, icon = null) {
  const node = el("div", { class: `toast${error ? " error" : ""}` }, icon ? el("span", { class: "toast-icon" }, icon) : null, el("span", {}, message));
  // An open dialog covers everything else on the page.
  ($("#channel-dialog").open ? $("#dialog-toasts") : $("#toasts")).append(node);
  setTimeout(
    () => {
      node.classList.add("out");
      setTimeout(() => node.remove(), reducedMotion.matches ? 0 : 300);
    },
    error ? 7000 : 3500,
  );
}

floaters($(".wallpaper"));
const mascot = setupMascot();
const placeTabIndicator = setupTabIndicator();
setupPointerFx();

// Put nodes in the given order, touching only those that are out of place so
// running animations and <video> players are not restarted.
function arrange(list, nodes) {
  nodes.forEach((node, index) => {
    if (list.children[index] !== node) list.insertBefore(node, list.children[index] ?? null);
  });
}

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Ошибка ${res.status}`);
  return json;
}

const run = (promise) => promise.catch((error) => toast(error.message, true));

const minutes = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const timeOf = (iso) =>
  new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

let state = null;

// Tabs ---------------------------------------------------------------------

function showTab(name) {
  for (const button of document.querySelectorAll("[data-tab]")) {
    button.setAttribute("aria-selected", String(button.dataset.tab === name));
  }
  for (const section of document.querySelectorAll(".tab")) section.hidden = section.id !== `tab-${name}`;
  history.replaceState(null, "", `#${name}`);
  placeTabIndicator();
}
for (const button of document.querySelectorAll("[data-tab]")) {
  button.addEventListener("click", () => showTab(button.dataset.tab));
}
const tabFromHash = () =>
  showTab(["channels", "clips", "settings", "log"].includes(location.hash.slice(1)) ? location.hash.slice(1) : "channels");
tabFromHash();
window.addEventListener("hashchange", tabFromHash);

// Status --------------------------------------------------------------------

function renderStatus() {
  const { setup } = state;
  const status = $("#status");
  status.className = `status ${setup.error ? "error" : setup.ready ? "ready" : "busy"}`;
  const live = state.channels.filter((c) => c.state === "live").length;
  $("#status-text").textContent = setup.error
    ? `Ошибка: ${setup.error}`
    : setup.ready
      ? `Слежу за каналами: ${state.channels.length}, в эфире: ${live}`
      : setup.message;
  const warning = $("#warning");
  warning.hidden = !setup.warning;
  $("span", warning).textContent = setup.warning ?? "";
  const ai = $("#ai-status");
  ai.hidden = !setup.ai;
  ai.classList.toggle("bad", Boolean(setup.ai && !setup.ai.ok));
  const builtin = state.config.ai?.engine === "builtin";
  $("span", ai).textContent = !setup.ai
    ? ""
    : !setup.ai.ok
      ? `Нейросеть включена, но не работает: ${setup.ai.error}. Пока режу без неё`
      : builtin
        ? `Нейросеть готова (${setup.ai.model ?? "модель скачается при первом моменте, 4,7 ГБ"}): запускается сама, когда найден момент, и выбирает начало и конец клипа, оценку и название`
        : `Нейросеть работает (${setup.ai.model}): сама выбирает начало и конец клипа, ставит оценку и пишет название`;
}

// Channels -------------------------------------------------------------------

const channelCards = new Map();

const STATE_LABEL = {
  live: "В эфире",
  offline: "Не в эфире",
  connecting: "Подключаюсь",
  starting: "Запускается",
  paused: "Остановлен",
};

function channelCard(name) {
  const card = el("article", { class: "channel", style: `--i:${Math.min(channelCards.size, 12)}` });
  card.innerHTML = `
    <div class="channel-head">
      <div class="channel-title"><h3></h3><div class="sub"><a target="_blank" rel="noreferrer"></a><button class="link-button remove">убрать</button> <span class="own-tag" hidden>свои настройки</span></div></div>
      <span class="badge"></span>
    </div>
    <div class="meters">
      <div class="meter rec"></div>
      <div class="meter chat"><span></span><div class="bar"><i></i></div></div>
      <div class="meter loud"><span></span><div class="bar"><i></i></div></div>
    </div>
    <div class="clipping" hidden><span class="snip" aria-hidden="true">✂</span><span></span></div>
    <div class="tally" hidden><div class="tally-nums"></div><div class="tally-last"></div></div>
    <div class="preview" hidden></div>
    <div class="actions">
      <button class="primary clip-now"><span class="sc" aria-hidden="true">✂</span> Клип сейчас</button>
      <button class="ghost show-preview">Предпросмотр</button>
      <button class="ghost channel-settings" title="Настройки только для этого стримера">⚙ Настройки</button>
      <button class="ghost pause" title="Не записывать и не резать, пока не запустите снова"></button>
    </div>`;
  $(".channel-settings", card).addEventListener("click", () => openChannelSettings(name));
  $(".pause", card).addEventListener("click", () => {
    const paused = state.channels.find((c) => c.name === name)?.state === "paused";
    run(api("POST", `/api/channels/${encodeURIComponent(name)}/${paused ? "resume" : "pause"}`));
  });
  $(".clip-now", card).addEventListener("click", () =>
    run(
      api("POST", `/api/channels/${encodeURIComponent(name)}/clip`).then((r) =>
        r.started ? toast(`Делаю клип: ${name}`) : toast("Сейчас нельзя: стрим не идёт или клип уже делается", true),
      ),
    ),
  );
  $(".show-preview", card).addEventListener("click", () => loadPreview(name, card));
  $(".remove", card).addEventListener("click", () => {
    if (confirm(`Перестать следить за ${name}?`)) run(api("DELETE", `/api/channels/${encodeURIComponent(name)}`));
  });
  return card;
}

const previewUrls = new WeakMap();

// One frame with the current settings, cut from the last 30 s of the stream.
// Fetched once: a failed attempt would cost another ffmpeg run if the image
// were asked for again just to read the error.
async function loadPreview(name, card) {
  const box = $(".preview", card);
  box.hidden = false;
  box.replaceChildren(el("span", { class: "clipping" }, el("span", { class: "spinner" }), "Собираю кадр с текущими настройками, это до минуты..."));
  const failed = (message) => box.replaceChildren(message || "Не получилось собрать кадр");
  const res = await fetch(`/api/channels/${encodeURIComponent(name)}/preview.jpg?t=${Date.now()}`).catch(() => null);
  if (!res) return failed();
  if (!res.ok) {
    const json = await res.json().catch(() => ({}));
    return failed(json.error && `Не получилось: ${json.error}`);
  }
  const url = window.URL.createObjectURL(await res.blob());
  if (previewUrls.has(box)) window.URL.revokeObjectURL(previewUrls.get(box));
  previewUrls.set(box, url);
  const img = new Image();
  img.alt = `Как будет выглядеть клип ${name}`;
  img.onload = () => box.replaceChildren(img, el("small", {}, "Пример с текущими настройками. Поменяли настройки — нажмите «Предпросмотр» ещё раз."));
  img.onerror = () => failed();
  img.src = url;
}

function renderChannels() {
  const list = $("#channels");
  const seen = new Set();
  const order = [];
  for (const ch of state.channels) {
    seen.add(ch.name);
    let card = channelCards.get(ch.name);
    if (!card) {
      card = channelCard(ch.name);
      channelCards.set(ch.name, card);
    }
    order.push(card);
    card.classList.toggle("live", ch.state === "live");
    $("h3", card).textContent = ch.name;
    $(".own-tag", card).hidden = Object.keys(ch.settings).length === 0;
    const link = $(".channel-head a", card);
    link.href = ch.url;
    link.textContent = ch.platform;
    const badge = $(".badge", card);
    badge.textContent = STATE_LABEL[ch.state];
    badge.classList.toggle("live", ch.state === "live");
    const paused = ch.state === "paused";
    badge.classList.toggle("paused", paused);
    card.classList.toggle("paused", paused);
    $(".pause", card).textContent = paused ? "▶ Запустить" : "■ Стоп";

    const buffer = state.config.bufferMinutes * 60;
    $(".rec", card).innerHTML = paused
      ? "Остановлен: не записываю и не режу. Нажмите «Запустить», когда стример выйдет в эфир"
      : `Записано <b>${minutes(Math.min(ch.recordedSeconds, buffer))}</b> из ${minutes(buffer)} — из этого режутся клипы`;

    const chat = $(".chat", card);
    chat.hidden = !ch.chat;
    if (ch.chat) {
      const { minMessages, multiplier, windowSeconds, enabled } = ch.detector.chat;
      const need = Math.max(minMessages, ch.chat.usual * multiplier) || 1;
      $("span", chat).innerHTML = enabled
        ? `Чат: <b>${ch.chat.now}</b> за ${windowSeconds} с, обычно ${ch.chat.usual}. Клип при ${Math.ceil(need)}`
        : "Чат: поиск по чату выключен";
      $(".bar", chat).classList.toggle("hot", ch.chat.now >= need);
      $(".bar i", chat).style.width = `${Math.min(100, (ch.chat.now / need) * 100)}%`;
    }

    const loud = $(".loud", card);
    loud.hidden = !ch.loudness;
    if (ch.loudness) {
      const { thresholdDb, enabled } = ch.detector.audio;
      const above = ch.loudness.usual === null ? 0 : ch.loudness.now - ch.loudness.usual;
      $("span", loud).innerHTML = enabled
        ? `Громкость: <b>${ch.loudness.now} дБ</b>${ch.loudness.usual === null ? "" : `, обычно ${ch.loudness.usual}. Клип при +${thresholdDb}`}`
        : "Громкость: поиск по звуку выключен";
      $(".bar", loud).classList.toggle("hot", above >= thresholdDb);
      $(".bar i", loud).style.width = `${Math.max(0, Math.min(100, (above / thresholdDb) * 100))}%`;
    }

    const tally = $(".tally", card);
    tally.hidden = !ch.counts;
    if (ch.counts) {
      const { found, weak, made, dropped } = ch.counts;
      const n = (v, label) => `<span><b>${v}</b> ${label}</span>`;
      $(".tally-nums", tally).innerHTML =
        n(found, "моментов найдено") + n(weak, "слабых пропущено") + n(dropped, "убрано в отборе") + n(made - dropped, "клипов");
      $(".tally-last", tally).textContent = ch.lastDecision
        ? `${timeOf(new Date(ch.lastDecision.at).toISOString())}: ${ch.lastDecision.text}`
        : found === 0
          ? ch.state === "live"
            ? "Пока ни одного всплеска: чат и звук не поднимались выше порога. Если так долго — выберите «Побольше клипов» в настройках"
            : "Ждёт эфира"
          : "Оцениваю первый момент...";
    }

    const clipping = $(".clipping", card);
    clipping.hidden = !ch.clipping;
    card.classList.toggle("clipping-now", Boolean(ch.clipping));
    if (ch.clipping) {
      clipping.lastElementChild.textContent = `Делаю клип (${ch.clipping.reason}): ${ch.clipping.stage}...`;
    }
    $(".clip-now", card).disabled = ch.state !== "live" || Boolean(ch.clipping);
    $(".show-preview", card).disabled = ch.state !== "live";
  }
  for (const [name, card] of channelCards) {
    if (!seen.has(name)) {
      card.remove();
      channelCards.delete(name);
    }
  }
  arrange(list, order);
  $("#no-channels").hidden = state.channels.length > 0;
}

$("#add-channel").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = event.target.elements.url;
  run(
    api("POST", "/api/channels", { url: input.value }).then((r) => {
      toast(`Добавлен канал ${r.name}`);
      input.value = "";
    }),
  );
});

// Clips ------------------------------------------------------------------------

const clipCards = new Map();
// Ids seen so far; null until the first state, so loading the page is not a celebration.
let knownClips = null;

function celebrate(clip, extra = 1) {
  const title = clip.title ? `«${clip.title}»` : `клип от ${clip.channel}`;
  toast(extra > 1 ? `Новых клипов: ${extra}! 🎉` : `Новый клип: ${title}`, false, "🎬");
  mascot.cheer(extra > 1 ? "Ура, сразу несколько!" : "Ура, новый клип!");
  burst(window.innerWidth / 2, window.innerHeight * 0.4, { count: 46 });
  setTimeout(() => burst(window.innerWidth * 0.18, window.innerHeight * 0.75, { count: 24 }), 220);
  setTimeout(() => burst(window.innerWidth * 0.82, window.innerHeight * 0.75, { count: 24 }), 380);
}
window.clipperFx = {
  celebrate: (title = "Тестовый момент") => celebrate({ title, channel: "test" }),
  burst,
  burstAt,
};

function clipCard(clip) {
  const card = el(
    "article",
    { class: "clip", style: `--i:${Math.min(clipCards.size, 12)}` },
    el("video", { src: `/clips/${encodeURIComponent(clip.file)}`, controls: true, preload: "metadata", playsinline: true }),
    el(
      "div",
      { class: "clip-body" },
      el("div", { class: "clip-title" }),
      el("div", { class: "clip-score", hidden: "" }),
      el("div", { class: "clip-why" }),
      el("div", { class: "clip-meta" }),
      el("div", { class: "clip-error", hidden: true }),
      el("div", { class: "actions" }),
    ),
  );
  return card;
}

const publishAttempts = new Map();

function renderClips() {
  const list = $("#clips");
  const seen = new Set();
  const order = [];
  const fresh = knownClips ? state.clips.filter((c) => !knownClips.has(c.id)) : [];
  for (const clip of state.clips) {
    seen.add(clip.id);
    let card = clipCards.get(clip.id);
    if (!card) {
      card = clipCard(clip);
      clipCards.set(clip.id, card);
      if (knownClips && !knownClips.has(clip.id)) {
        card.classList.add("fresh");
        card.addEventListener("pointerenter", () => card.classList.remove("fresh"), { once: true });
        setTimeout(() => card.classList.remove("fresh"), 90_000);
      }
    }
    order.push(card);
    const title = $(".clip-title", card);
    title.textContent = clip.title || "Без названия";
    title.classList.toggle("none", !clip.title);
    const badge = $(".clip-score", card);
    badge.hidden = clip.score == null;
    if (clip.score != null) {
      badge.dataset.level = clip.score >= 7 ? "high" : clip.score >= 4 ? "mid" : "low";
      badge.textContent = `★ ${clip.score}${clip.candidate ? " · ждёт отбора" : ""}`;
      badge.title = clip.why?.join(", ") ?? "";
    }
    $(".clip-why", card).textContent = clip.why?.length ? `Почему: ${clip.why.join(", ")}` : "";
    $(".clip-meta", card).textContent = `${clip.channel} · ${timeOf(clip.at)} · ${clip.durationSeconds} с · ${clip.reason}`;
    $(".clip-meta", card).title = clip.why?.join(", ") ?? "";
    const error = $(".clip-error", card);
    const errors = [
      clip.publishError && `YouTube: ${clip.publishError}`,
      clip.tiktokError && `TikTok: ${clip.tiktokError}`,
    ].filter(Boolean);
    error.hidden = errors.length === 0;
    error.textContent = errors.length ? `Не опубликовано. ${errors.join(". ")}` : "";

    // Rebuilt only when what it shows changes, so clicks aren't lost.
    const actions = $(".actions", card);
    const uploading = clip.uploading ?? [];
    const key = `${clip.youtubeId}|${clip.publishError}|${clip.tiktokId}|${clip.tiktokError}|${uploading}|${publishAttempts.get(clip.id) ?? 0}`;
    if (actions.dataset.key !== key) {
      actions.dataset.key = key;
      const publishButton = (platform, label) => {
        // While the program is uploading, the button says so and waits.
        const busy = uploading.includes(platform);
        return el(
          "button",
          {
            class: "primary",
            disabled: busy,
            title: `Опубликовать в ${platform === "tiktok" ? "TikTok" : "YouTube"}`,
            onclick: (event) => {
              event.currentTarget.disabled = true;
              event.currentTarget.textContent = "Загружаю...";
              // An attempt that leaves the clip's fields as they were (YouTube
              // still not connected) wouldn't rebuild the buttons by itself.
              const done = () => {
                publishAttempts.set(clip.id, (publishAttempts.get(clip.id) ?? 0) + 1);
                renderClips();
              };
              // Half a second later the state from the program has arrived:
              // the button is rebuilt as "uploading" or as ready to press again.
              api("POST", `/api/clips/${encodeURIComponent(clip.id)}/publish`, { platform }).then(
                () => setTimeout(done, 500),
                (error) => {
                  toast(error.message, true);
                  done();
                },
              );
            },
          },
          busy ? "Загружаю..." : label,
        );
      };
      actions.replaceChildren(
        clip.youtubeId
          ? el("a", { class: "ghost published", href: `https://youtube.com/shorts/${clip.youtubeId}`, target: "_blank", rel: "noreferrer" }, "✓ YouTube")
          : publishButton("youtube", "↑ YouTube"),
        clip.tiktokId ? el("span", { class: "ghost published" }, "✓ TikTok") : publishButton("tiktok", "↑ TikTok"),
        el(
          "a",
          { class: "ghost icon", href: `/clips/${encodeURIComponent(clip.file)}`, download: clip.file, title: "Скачать", "aria-label": "Скачать" },
          "⬇",
        ),
        el(
          "button",
          {
            class: "ghost danger icon",
            title: "Удалить клип",
            "aria-label": "Удалить клип",
            onclick: () => {
              if (confirm("Удалить этот клип?")) run(api("DELETE", `/api/clips/${encodeURIComponent(clip.id)}`));
            },
          },
          "✕",
        ),
      );
    }
  }
  for (const [id, card] of clipCards) {
    if (!seen.has(id)) {
      card.remove();
      clipCards.delete(id);
    }
  }
  arrange(list, order);
  $("#no-clips").hidden = state.clips.length > 0;
  const count = $("#clips-count");
  const countText = state.clips.length ? String(state.clips.length) : "";
  if (count.textContent !== countText) {
    count.textContent = countText;
    count.classList.remove("bump");
    void count.offsetWidth;
    count.classList.add("bump");
    placeTabIndicator();
  }
  knownClips = new Set(state.clips.map((c) => c.id));
  if (fresh.length) celebrate(fresh[0], fresh.length);
}

// Settings --------------------------------------------------------------------

const form = $("#settings");
const fields = [...form.querySelectorAll("[data-path]")];
const get = (obj, path) => path.split(".").reduce((o, k) => o?.[k], obj);
const set = (obj, path, value) => {
  const keys = path.split(".");
  const last = keys.pop();
  let o = obj;
  for (const k of keys) o = o[k] ??= {};
  o[last] = value;
};
let loadedConfig = null;

function updateOutputs(root = form) {
  for (const output of root.querySelectorAll("output[data-for]")) {
    const input = root.querySelector(`[data-path="${output.dataset.for}"]`);
    output.textContent = output.dataset.for === "clip.webcamZoom" ? `×${Number(input.value).toFixed(1)}` : input.value;
  }
  // Rows that only make sense for one choice, like the picture for the
  // "image instead of webcam" layout. In a streamer's dialog the row's "own"
  // switch sits outside it and has to go with it.
  for (const row of root.querySelectorAll("[data-show-if]")) {
    const [path, value] = row.dataset.showIf.split("=");
    (row.closest(".own-row") ?? row).hidden = root.querySelector(`[data-path="${path}"]`)?.value !== value;
  }
}

function writeField(field, value) {
  if (field.type === "checkbox") field.checked = Boolean(value);
  else if (field.dataset.type === "list") field.value = (value || []).join(", ");
  else {
    if (field.tagName === "SELECT" && ![...field.options].some((o) => o.value === String(value))) {
      field.append(el("option", { value: String(value) }, String(value)));
    }
    field.value = String(value ?? "");
  }
  field.refresh?.();
}

function readField(field) {
  if (field.type === "checkbox") return field.checked;
  // An empty box is left out of the settings so the default applies, not 0.
  if (field.dataset.type === "number") {
    const n = field.value.trim() === "" ? NaN : Number(field.value);
    return Number.isFinite(n) ? n : undefined;
  }
  if (field.dataset.type === "list") return field.value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
  return field.value;
}

// The picture is uploaded as soon as it's chosen; the form keeps only its
// file name until it's saved.
const isVideo = (file) => /\.(mp4|webm|mov)$/i.test(file);
const MB = 1024 * 1024;

// Also used for the clip banner, which may be a short video.
function setupImagePickers(root) {
  for (const box of root.querySelectorAll(".image-field")) {
    const hidden = $('input[type="hidden"][data-path]', box);
    const banner = hidden.dataset.path === "clip.banner";
    const media = $(".media", box);
    const file = $('input[type="file"]', box);
    const remove = $(".remove-media", box);
    hidden.refresh = () => {
      media.hidden = !hidden.value;
      if (remove) remove.hidden = !hidden.value;
      if (!hidden.value) {
        delete media.dataset.file;
        return media.replaceChildren();
      }
      if (media.dataset.file === hidden.value) return;
      media.dataset.file = hidden.value;
      const src = `/api/images/${encodeURIComponent(hidden.value)}`;
      media.replaceChildren(
        isVideo(hidden.value)
          ? el("video", { src, loop: true, autoplay: true, playsinline: true, "aria-label": "Баннер" })
          : el("img", { src, alt: banner ? "Баннер" : "Картинка вместо вебки" }),
      );
      const video = $("video", media);
      if (video) video.muted = true;
    };
    hidden.refresh();
    remove?.addEventListener("click", () => {
      hidden.value = "";
      hidden.refresh();
      hidden.dispatchEvent(new Event("input", { bubbles: true }));
    });
    file.addEventListener("change", () => {
      const chosen = file.files[0];
      file.value = "";
      if (!chosen) return;
      const video = chosen.type.startsWith("video/");
      if (chosen.size > (video ? 40 : 8) * MB) return toast(video ? "Видео больше 40 МБ" : "Картинка больше 8 МБ", true);
      const reader = new FileReader();
      reader.onload = () =>
        run(
          api("POST", "/api/images", { data: reader.result }).then((r) => {
            hidden.value = r.file;
            hidden.refresh();
            hidden.dispatchEvent(new Event("input", { bubbles: true }));
            toast(banner ? "Баннер загружен — не забудьте сохранить" : "Картинка загружена — не забудьте сохранить", false, "🖼️");
          }),
        );
      reader.readAsDataURL(chosen);
    });
  }
}

function fillSettings(config) {
  loadedConfig = config;
  for (const field of fields) writeField(field, get(config, field.dataset.path));
  updateOutputs();
  $("#dirty").hidden = true;
}

function readSettings() {
  const out = structuredClone(loadedConfig);
  for (const field of fields) set(out, field.dataset.path, readField(field));
  return out;
}

form.addEventListener("input", () => {
  updateOutputs();
  $("#dirty").hidden = false;
});

// Ready-made sets of the settings that decide how many and which moments
// become clips; the rest of the form stays as it is.
const PRESETS = {
  best: {
    "select.enabled": true, "select.roundMinutes": 15, "select.bestPerRound": 1, "select.minScore": 5.5, "select.publishScore": 7.5,
    "detector.chat.multiplier": 4, "detector.chat.minMessages": 10, "detector.audio.thresholdDb": 12, "detector.sustainSeconds": 4,
    "clip.minSeconds": 18, "clip.maxSeconds": 60, "clip.preRollSeconds": 50, "clip.postRollSeconds": 25, "clip.smartCut": true, "clip.title": true,
  },
  balance: {
    "select.enabled": true, "select.roundMinutes": 10, "select.bestPerRound": 2, "select.minScore": 4, "select.publishScore": 7,
    "detector.chat.multiplier": 3, "detector.chat.minMessages": 6, "detector.audio.thresholdDb": 10, "detector.sustainSeconds": 4,
    "clip.minSeconds": 15, "clip.maxSeconds": 60, "clip.preRollSeconds": 45, "clip.postRollSeconds": 20, "clip.smartCut": true, "clip.title": true,
  },
  many: {
    "select.enabled": true, "select.roundMinutes": 10, "select.bestPerRound": 4, "select.minScore": 3, "select.publishScore": 6.5,
    "detector.chat.multiplier": 2.2, "detector.chat.minMessages": 4, "detector.audio.thresholdDb": 7, "detector.sustainSeconds": 2,
    "clip.minSeconds": 15, "clip.maxSeconds": 60, "clip.preRollSeconds": 45, "clip.postRollSeconds": 20, "clip.smartCut": true, "clip.title": true,
  },
};
for (const button of form.querySelectorAll(".preset")) {
  button.addEventListener("click", () => {
    for (const [path, value] of Object.entries(PRESETS[button.dataset.preset])) {
      const field = form.querySelector(`[data-path="${path}"]`);
      if (field) writeField(field, value);
    }
    for (const b of form.querySelectorAll(".preset")) b.classList.toggle("on", b === button);
    updateOutputs();
    $("#dirty").hidden = false;
    toast("Готово. Нажмите «Сохранить», чтобы применить");
  });
}
form.addEventListener("submit", (event) => {
  event.preventDefault();
  const settings = readSettings();
  if (settings.clip.layout === "image" && !settings.clip.image) return toast("Выберите картинку вместо вебки", true);
  run(
    api("PUT", "/api/settings", settings).then(async () => {
      const fresh = await api("GET", "/api/state");
      fillSettings(fresh.config);
      toast("Настройки сохранены и уже работают", false, "✅");
      mascot.cheer("Сохранил!");
    }),
  );
});
$("#reset").addEventListener("click", () => fillSettings(loadedConfig));
setupImagePickers(form);
window.addEventListener("beforeunload", (event) => {
  if (!$("#dirty").hidden) event.preventDefault();
});

// One streamer's settings: the common rows that can be set per streamer,
// each with an "own" switch. Without it the common value is used and shown.
const channelDialog = $("#channel-dialog");
const channelForm = $("#channel-form");
let dialogChannel = null;

function openChannelSettings(name) {
  const channel = state.channels.find((c) => c.name === name);
  if (!channel) return;
  dialogChannel = name;
  $("#channel-dialog-title").textContent = `Настройки для ${name}`;
  const keys = state.options.channelSettings;
  const common = state.config;
  const sections = [];
  let markLayoutOwn = null;
  for (const fieldset of form.querySelectorAll("fieldset")) {
    const rows = [...fieldset.querySelectorAll(".row")].filter((row) =>
      keys.includes($("[data-path]", row)?.dataset.path),
    );
    if (rows.length === 0) continue;
    const section = el("fieldset", {}, el("legend", {}, $("legend", fieldset).textContent));
    for (const row of rows) {
      const clone = row.cloneNode(true);
      const field = $("[data-path]", clone);
      const path = field.dataset.path;
      const own = get(channel.settings, path) !== undefined;
      writeField(field, own ? get(channel.settings, path) : get(common, path));
      // The picture goes with the layout switch, it has none of its own.
      if (path === "clip.image") {
        section.append(clone);
        // Choosing another picture for this streamer makes the layout theirs too.
        field.addEventListener("input", () => markLayoutOwn?.());
        continue;
      }
      const toggle = el("input", { type: "checkbox" });
      toggle.checked = own;
      const wrap = el("div", { class: `own-row${own ? " own" : ""}`, "data-own": path }, el("label", { class: "own-label" }, toggle, "своё"), clone);
      if (path === "clip.layout") {
        markLayoutOwn = () => {
          toggle.checked = true;
          wrap.classList.add("own");
        };
      }
      toggle.addEventListener("change", () => {
        wrap.classList.toggle("own", toggle.checked);
        if (!toggle.checked) writeField(field, get(common, path));
        updateOutputs(channelForm);
      });
      field.addEventListener("input", () => {
        toggle.checked = true;
        wrap.classList.add("own");
      });
      section.append(wrap);
    }
    sections.push(section);
  }
  $("#channel-fields").replaceChildren(...sections);
  setupImagePickers(channelForm);
  updateOutputs(channelForm);
  channelDialog.showModal();
}

function saveChannelSettings(settings) {
  run(
    api("PUT", `/api/channels/${encodeURIComponent(dialogChannel)}/settings`, settings).then(() => {
      channelDialog.close();
      toast(Object.keys(settings).length ? `Настройки ${dialogChannel} сохранены` : `${dialogChannel}: всё как в общих настройках`);
    }),
  );
}

channelForm.addEventListener("input", () => updateOutputs(channelForm));
channelForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const settings = {};
  for (const wrap of channelForm.querySelectorAll(".own-row.own")) {
    const field = $("[data-path]", wrap);
    set(settings, field.dataset.path, readField(field));
  }
  // The picture belongs to this streamer only if the layout does; otherwise
  // it would stay behind when the common picture changes.
  const ownLayout = $('.own-row.own[data-own="clip.layout"]', channelForm);
  if (ownLayout && $('[data-path="clip.layout"]', ownLayout).value === "image") {
    const image = $('[data-path="clip.image"]', channelForm).value;
    if (!image) return toast("Выберите картинку вместо вебки", true);
    set(settings, "clip.image", image);
  }
  saveChannelSettings(settings);
});
$("#channel-reset").addEventListener("click", () => {
  if (confirm(`Вернуть ${dialogChannel} все общие настройки?`)) saveChannelSettings({});
});
$("#channel-cancel").addEventListener("click", () => channelDialog.close());

function renderYoutube() {
  $(".yt-connected").hidden = !state.youtube.connected;
  $(".yt-connect").hidden = state.youtube.connected;
  $("#yt-client-id").placeholder = state.youtube.hasClient ? "уже сохранён" : "";
  $("#yt-client-secret").placeholder = state.youtube.hasClient ? "уже сохранён" : "";
}
$("#yt-connect").addEventListener("click", () =>
  run(
    api("POST", "/api/youtube/connect", {
      clientId: $("#yt-client-id").value,
      clientSecret: $("#yt-client-secret").value,
    }).then((r) => {
      window.open(r.authUrl, "_blank", "noopener");
      toast("Войдите в аккаунт канала в открывшейся вкладке");
    }),
  ),
);
$("#yt-disconnect").addEventListener("click", () => {
  if (confirm("Отключить YouTube?")) run(api("POST", "/api/youtube/disconnect"));
});

function renderTiktok() {
  $(".tt-connected").hidden = !state.tiktok.connected;
  $(".tt-connect").hidden = state.tiktok.connected;
  $("#tt-client-key").placeholder = state.tiktok.hasClient ? "уже сохранён" : "";
  $("#tt-client-secret").placeholder = state.tiktok.hasClient ? "уже сохранён" : "";
  $(".tt-connect code").textContent = `http://127.0.0.1:${state.config.panelPort}/oauth/callback`;
}
$("#tt-connect").addEventListener("click", () =>
  run(
    api("POST", "/api/tiktok/connect", {
      clientKey: $("#tt-client-key").value,
      clientSecret: $("#tt-client-secret").value,
    }).then((r) => {
      window.open(r.authUrl, "_blank", "noopener");
      toast("Войдите в аккаунт TikTok в открывшейся вкладке");
    }),
  ),
);
$("#tt-disconnect").addEventListener("click", () => {
  if (confirm("Отключить TikTok?")) run(api("POST", "/api/tiktok/disconnect"));
});

// Log ------------------------------------------------------------------------

function logLine(line) {
  const list = $("#log");
  const atBottom = list.scrollTop + list.clientHeight >= list.scrollHeight - 30;
  list.append(
    el(
      "li",
      {},
      el("time", {}, new Date(line.time).toLocaleTimeString("ru-RU")),
      line.channel ? el("span", { class: "ch" }, `[${line.channel}]`) : null,
      el("span", {}, line.message),
    ),
  );
  while (list.children.length > 500) list.firstElementChild.remove();
  if (atBottom) list.scrollTop = list.scrollHeight;
}

// Telegram ---------------------------------------------------------------------

const telegramUrl = (value) => {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (text.startsWith("@")) return `https://t.me/${text.slice(1)}`;
  return /^https?:\/\//i.test(text) ? text : `https://${text}`;
};
const tg = $("#tg");
function renderTelegram() {
  const url = telegramUrl(state.config.telegram);
  if (url) {
    tg.href = url;
    tg.target = "_blank";
    tg.rel = "noopener noreferrer";
  } else {
    tg.href = "#settings";
    tg.removeAttribute("target");
    tg.removeAttribute("rel");
  }
  tg.classList.toggle("unset", !url);
}
tg.addEventListener("click", (event) => {
  if (telegramUrl(state?.config.telegram)) return;
  event.preventDefault();
  toast("Ссылка на Telegram пока не задана — добавьте её в Настройках", false, "✈️");
  mascot.say("Тут пока пусто 🙈");
  tg.classList.remove("shake");
  void tg.offsetWidth;
  tg.classList.add("shake");
});

// Live updates ----------------------------------------------------------------

const lastStates = new Map();
function announceLive() {
  for (const ch of state.channels) {
    const before = lastStates.get(ch.name);
    if (before !== undefined && before !== "live" && ch.state === "live") {
      toast(`${ch.name} в эфире!`, false, "🔴");
      mascot.cheer("Эфир начался!");
    }
    lastStates.set(ch.name, ch.state);
  }
}

function renderBench() {
  const { running, at, lines, error } = state.bench;
  const button = $("#bench-run");
  button.disabled = running;
  button.textContent = running ? "Замеряю, это несколько минут..." : at ? "Замерить заново" : "Замерить";
  const shown = error ? [`Замер не удался: ${error}`] : lines.length ? [`Замер от ${timeOf(at)}:`, ...lines] : ["Замера ещё не было."];
  $("#bench-lines").replaceChildren(...shown.map((text) => el("li", {}, text)));
}
$("#bench-run").addEventListener("click", () => run(api("POST", "/api/bench")));

function render() {
  announceLive();
  renderStatus();
  renderChannels();
  renderClips();
  renderYoutube();
  renderTiktok();
  renderTelegram();
  renderBench();
}

async function connect() {
  const initial = await api("GET", "/api/state");
  state = initial;
  fillSettings(initial.config);
  $("#log").replaceChildren();
  initial.logs.forEach(logLine);
  render();

  const events = new EventSource("/api/events");
  events.addEventListener("state", (event) => {
    state = JSON.parse(event.data);
    render();
  });
  events.addEventListener("log", (event) => logLine(JSON.parse(event.data)));
  events.onerror = () => {
    $("#status").className = "status error";
    $("#status-text").textContent = "Нет связи с программой — она закрыта?";
  };
  events.onopen = () => state && renderStatus();
}

connect().catch(() => {
  $("#status").className = "status error";
  $("#status-text").textContent = "Нет связи с программой — запустите её снова";
});
