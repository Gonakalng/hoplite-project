// The clipper's control panel. Plain browser JavaScript, no build step:
// state comes from the server over /api/events, actions go to /api/*.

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

function toast(message, error = false) {
  const node = el("div", { class: `toast${error ? " error" : ""}` }, message);
  $("#toasts").append(node);
  setTimeout(() => node.remove(), error ? 7000 : 3500);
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
}

// Channels -------------------------------------------------------------------

const channelCards = new Map();

const STATE_LABEL = { live: "В эфире", offline: "Не в эфире", connecting: "Подключаюсь", starting: "Запускается" };

function channelCard(name) {
  const card = el("article", { class: "channel" });
  card.innerHTML = `
    <div class="channel-head">
      <div><h3></h3><div class="sub"><a target="_blank" rel="noreferrer"></a><button class="link-button remove">убрать</button></div></div>
      <span class="badge"></span>
    </div>
    <div class="meters">
      <div class="meter rec"></div>
      <div class="meter chat"><span></span><div class="bar"><i></i></div></div>
      <div class="meter loud"><span></span><div class="bar"><i></i></div></div>
    </div>
    <div class="clipping" hidden><span class="spinner"></span><span></span></div>
    <div class="preview" hidden></div>
    <div class="actions">
      <button class="primary clip-now">✂ Клип сейчас</button>
      <button class="ghost show-preview">Предпросмотр</button>
    </div>`;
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

// One frame with the current settings, cut from the last 30 s of the stream.
function loadPreview(name, card) {
  const box = $(".preview", card);
  box.hidden = false;
  box.replaceChildren(el("span", { class: "clipping" }, el("span", { class: "spinner" }), "Собираю кадр с текущими настройками, это до минуты..."));
  const img = new Image();
  img.alt = `Как будет выглядеть клип ${name}`;
  img.onload = () => box.replaceChildren(img, el("small", {}, "Пример с текущими настройками. Поменяли настройки — нажмите «Предпросмотр» ещё раз."));
  img.onerror = async () => {
    const res = await fetch(img.src).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    box.replaceChildren(json.error ? `Не получилось: ${json.error}` : "Не получилось собрать кадр");
  };
  img.src = `/api/channels/${encodeURIComponent(name)}/preview.jpg?t=${Date.now()}`;
}

function renderChannels() {
  const list = $("#channels");
  const seen = new Set();
  for (const ch of state.channels) {
    seen.add(ch.name);
    let card = channelCards.get(ch.name);
    if (!card) {
      card = channelCard(ch.name);
      channelCards.set(ch.name, card);
    }
    list.append(card);
    card.classList.toggle("live", ch.state === "live");
    $("h3", card).textContent = ch.name;
    const link = $(".channel-head a", card);
    link.href = ch.url;
    link.textContent = ch.platform;
    const badge = $(".badge", card);
    badge.textContent = (ch.state === "live" ? "● " : "") + STATE_LABEL[ch.state];
    badge.classList.toggle("live", ch.state === "live");

    const buffer = state.config.bufferMinutes * 60;
    $(".rec", card).innerHTML = `Записано <b>${minutes(Math.min(ch.recordedSeconds, buffer))}</b> из ${minutes(buffer)} — из этого режутся клипы`;

    const chat = $(".chat", card);
    chat.hidden = !ch.chat;
    if (ch.chat) {
      const { minMessages, multiplier, windowSeconds, enabled } = state.config.detector.chat;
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
      const { thresholdDb, enabled } = state.config.detector.audio;
      const above = ch.loudness.usual === null ? 0 : ch.loudness.now - ch.loudness.usual;
      $("span", loud).innerHTML = enabled
        ? `Громкость: <b>${ch.loudness.now} дБ</b>${ch.loudness.usual === null ? "" : `, обычно ${ch.loudness.usual}. Клип при +${thresholdDb}`}`
        : "Громкость: поиск по звуку выключен";
      $(".bar", loud).classList.toggle("hot", above >= thresholdDb);
      $(".bar i", loud).style.width = `${Math.max(0, Math.min(100, (above / thresholdDb) * 100))}%`;
    }

    const clipping = $(".clipping", card);
    clipping.hidden = !ch.clipping;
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

function clipCard(clip) {
  const card = el(
    "article",
    { class: "clip" },
    el("video", { src: `/clips/${encodeURIComponent(clip.file)}`, controls: true, preload: "metadata", playsinline: true }),
    el(
      "div",
      { class: "clip-body" },
      el("div", { class: "clip-title" }),
      el("div", { class: "clip-meta" }),
      el("div", { class: "clip-error", hidden: true }),
      el("div", { class: "actions" }),
    ),
  );
  return card;
}

function renderClips() {
  const list = $("#clips");
  const seen = new Set();
  for (const clip of state.clips) {
    seen.add(clip.id);
    let card = clipCards.get(clip.id);
    if (!card) {
      card = clipCard(clip);
      clipCards.set(clip.id, card);
    }
    list.append(card);
    const title = $(".clip-title", card);
    title.textContent = clip.title || "Без названия";
    title.classList.toggle("none", !clip.title);
    $(".clip-meta", card).textContent = `${clip.channel} · ${timeOf(clip.at)} · ${clip.durationSeconds} с · ${clip.reason}`;
    const error = $(".clip-error", card);
    error.hidden = !clip.publishError;
    error.textContent = clip.publishError ? `Не опубликовано: ${clip.publishError}` : "";

    // Rebuilt only when what it shows changes, so clicks aren't lost.
    const actions = $(".actions", card);
    const key = `${clip.youtubeId}|${clip.publishError}`;
    if (actions.dataset.key !== key) {
      actions.dataset.key = key;
      actions.replaceChildren(
        clip.youtubeId
          ? el("a", { class: "ghost published", href: `https://youtube.com/shorts/${clip.youtubeId}`, target: "_blank", rel: "noreferrer" }, "✓ На YouTube")
          : el(
              "button",
              {
                class: "primary",
                onclick: (event) => {
                  event.target.disabled = true;
                  event.target.textContent = "Загружаю...";
                  run(api("POST", `/api/clips/${encodeURIComponent(clip.id)}/publish`));
                },
              },
              "Опубликовать",
            ),
        el("a", { class: "ghost", href: `/clips/${encodeURIComponent(clip.file)}`, download: clip.file }, "Скачать"),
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
  $("#no-clips").hidden = state.clips.length > 0;
  $("#clips-count").textContent = state.clips.length ? String(state.clips.length) : "";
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

function updateOutputs() {
  for (const output of form.querySelectorAll("output[data-for]")) {
    const input = form.querySelector(`[data-path="${output.dataset.for}"]`);
    output.textContent = output.dataset.for === "clip.webcamZoom" ? `×${Number(input.value).toFixed(1)}` : input.value;
  }
}

function fillSettings(config) {
  loadedConfig = config;
  for (const field of fields) {
    const value = get(config, field.dataset.path);
    if (field.type === "checkbox") field.checked = Boolean(value);
    else if (field.dataset.type === "list") field.value = (value || []).join(", ");
    else {
      if (field.tagName === "SELECT" && ![...field.options].some((o) => o.value === String(value))) {
        field.append(el("option", { value: String(value) }, String(value)));
      }
      field.value = String(value);
    }
  }
  updateOutputs();
  $("#dirty").hidden = true;
}

function readSettings() {
  const out = structuredClone(loadedConfig);
  for (const field of fields) {
    let value;
    if (field.type === "checkbox") value = field.checked;
    else if (field.dataset.type === "number") value = Number(field.value);
    else if (field.dataset.type === "list") value = field.value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    else value = field.value;
    set(out, field.dataset.path, value);
  }
  return out;
}

form.addEventListener("input", () => {
  updateOutputs();
  $("#dirty").hidden = false;
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  run(
    api("PUT", "/api/settings", readSettings()).then(async () => {
      const fresh = await api("GET", "/api/state");
      fillSettings(fresh.config);
      toast("Настройки сохранены и уже работают");
    }),
  );
});
$("#reset").addEventListener("click", () => fillSettings(loadedConfig));
window.addEventListener("beforeunload", (event) => {
  if (!$("#dirty").hidden) event.preventDefault();
});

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

// Live updates ----------------------------------------------------------------

function render() {
  renderStatus();
  renderChannels();
  renderClips();
  renderYoutube();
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
