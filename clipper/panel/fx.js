// Visual flourishes for the panel: confetti, floating emoji, the mascot, the
// tab indicator, tilt/spotlight on cards and button ripples. No state here.

const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const rand = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

let layer = null;
function fxLayer() {
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "fx-layer";
    layer.setAttribute("aria-hidden", "true");
    document.body.append(layer);
  }
  return layer;
}

const EMOJI = ["🎉", "✂️", "✨", "🔥", "⭐", "🎬", "💙", "🚀"];
const COLORS = ["#4a9dff", "#22d3ee", "#ffd60a", "#ff4d6d", "#34e0a1", "#b388ff", "#ff7a45"];

const PALETTES = {
  neon: { colors: ["#ff2fb9", "#19f0ff", "#8a3dff", "#ffe14d", "#3dffb5"], emojis: ["✨", "⚡", "💜", "🌆", "⭐", "🎬", "🚀", "💿"] },
  light: { colors: ["#7c8cff", "#ff8fc7", "#ffc766", "#5fd6b0", "#b69cff", "#6fc8ff"], emojis: ["🎉", "✂️", "✨", "🌸", "⭐", "🎬", "💜", "🍀"] },
};

export const currentTheme = () => document.documentElement.dataset.theme || "blue";

// Manga: black-and-white ink instead of confetti ------------------------------

const SFX_WORDS = ["ドン!", "バン!", "ZAP!", "БАХ!", "ズバッ!", "ЩЁЛК!", "ДЗЫНЬ!", "КЛИП!", "ゴゴゴ", "ПАФ!"];
const INK_GLYPHS = ["★", "✦", "✧", "✶", "✺", "✦", "☆"];

function inkPiece(host, className, x, y) {
  const piece = document.createElement("span");
  piece.className = className;
  piece.style.left = `${x}px`;
  piece.style.top = `${y}px`;
  host.append(piece);
  return piece;
}

// A tilted comic sound effect that pops in on a black starburst.
export function sfx(x, y, { text = pick(SFX_WORDS), size = 1 } = {}) {
  if (reduceQuery.matches) return;
  const piece = inkPiece(fxLayer(), "sfx", x, y);
  piece.textContent = text;
  piece.style.fontSize = `${Math.round(34 * size)}px`;
  const tilt = rand(-16, 16);
  const animation = piece.animate(
    [
      { transform: `translate(-50%,-50%) rotate(${tilt - 25}deg) scale(0.1)`, opacity: 0 },
      { transform: `translate(-50%,-50%) rotate(${tilt}deg) scale(1.35)`, opacity: 1, offset: 0.18 },
      { transform: `translate(-50%,-54%) rotate(${tilt + 2}deg) scale(1)`, opacity: 1, offset: 0.3 },
      { transform: `translate(-50%,-62%) rotate(${tilt - 2}deg) scale(1.05)`, opacity: 1, offset: 0.75 },
      { transform: `translate(-50%,-80%) rotate(${tilt}deg) scale(0.9)`, opacity: 0 },
    ],
    { duration: 950 + size * 250, easing: "ease-out" },
  );
  animation.onfinish = () => piece.remove();
}

function inkBurst(x, y, count) {
  const host = fxLayer();
  const big = count >= 40;
  if (count >= 20) {
    const lines = inkPiece(host, "ink-lines", x, y);
    const flash = lines.animate(
      [
        { transform: "translate(-50%,-50%) scale(0.15) rotate(0deg)", opacity: 1 },
        { transform: "translate(-50%,-50%) scale(1) rotate(6deg)", opacity: 0.9, offset: 0.35 },
        { transform: "translate(-50%,-50%) scale(1.15) rotate(10deg)", opacity: 0 },
      ],
      { duration: big ? 800 : 560, easing: "cubic-bezier(.2,.8,.3,1)" },
    );
    flash.onfinish = () => lines.remove();
    sfx(x, y - 20, { size: big ? 2.4 : 1.2 });
  }
  const pieces = Math.min(count, 30);
  for (let i = 0; i < pieces; i++) {
    const drop = Math.random() < 0.25;
    const piece = inkPiece(host, drop ? "ink-drop" : "ink-star", x, y);
    if (!drop) {
      piece.textContent = pick(INK_GLYPHS);
      piece.style.fontSize = `${rand(14, big ? 40 : 30)}px`;
    }
    const angle = rand(-Math.PI * 1.0, 0);
    const dist = rand(90, 330);
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    const spin = rand(-300, 300);
    const animation = piece.animate(
      [
        { transform: "translate(-50%,-50%) scale(0.2) rotate(0deg)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(calc(-50% + ${dx * 1.1}px), calc(-50% + ${dy + rand(160, 300)}px)) scale(0.7) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: rand(900, 1500), easing: "cubic-bezier(.22,.7,.3,1)", delay: rand(0, 100) },
    );
    animation.onfinish = () => piece.remove();
  }
}

// Pieces fly out in a fan, hang for a moment and fall back down.
export function burst(x, y, { count = 36, emojis, spread = 1 } = {}) {
  if (reduceQuery.matches) return;
  const theme = currentTheme();
  if (theme === "manga") return inkBurst(x, y, count);
  const palette = PALETTES[theme];
  const colors = palette?.colors ?? COLORS;
  emojis = emojis ?? palette?.emojis ?? EMOJI;
  const host = fxLayer();
  for (let i = 0; i < count; i++) {
    const piece = document.createElement("span");
    piece.className = "fx-piece";
    const isEmoji = Math.random() < 0.4;
    if (isEmoji) {
      piece.textContent = pick(emojis);
      piece.style.fontSize = `${rand(15, 28)}px`;
    } else {
      const size = rand(6, 11);
      piece.style.cssText = `width:${size}px;height:${size * rand(0.5, 1.4)}px;background:${pick(colors)};border-radius:${Math.random() < 0.3 ? "50%" : "2px"}`;
    }
    piece.style.left = `${x}px`;
    piece.style.top = `${y}px`;
    host.append(piece);
    const angle = rand(-Math.PI * 0.95, -Math.PI * 0.05);
    const dist = rand(110, 340) * spread;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    const spin = rand(-540, 540);
    const animation = piece.animate(
      [
        { transform: "translate(-50%,-50%) scale(0.2) rotate(0deg)", opacity: 1 },
        { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(calc(-50% + ${dx * 1.25}px), calc(-50% + ${dy + rand(260, 420)}px)) scale(0.8) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: rand(1200, 2000), easing: "cubic-bezier(.22,.7,.3,1)", delay: rand(0, 120) },
    );
    animation.onfinish = () => piece.remove();
  }
}

export function burstAt(element, options) {
  const rect = element.getBoundingClientRect();
  burst(rect.left + rect.width / 2, rect.top + rect.height / 2, options);
}

// Slow emoji drifting up behind the page; ink doodles and sparks in other themes.
const FLOATERS = {
  blue: ["✂️", "🎬", "✨", "🔥", "💙", "🎮", "📹", "⭐", "🎉", "💬"],
  light: ["✂️", "🎬", "✨", "🌸", "💜", "🎮", "📹", "⭐", "☁️", "💬"],
  neon: ["✦", "◆", "▲", "✧", "●", "✶", "◇", "⚡"],
  manga: ["✦", "★", "✧", "✶", "☆", "💧", "♪", "〰", "✺", "✕"],
};

export function floaters(host) {
  const fill = () => {
    host.querySelectorAll(".floater").forEach((node) => node.remove());
    const symbols = FLOATERS[currentTheme()] ?? FLOATERS.blue;
    for (let i = 0; i < 14; i++) {
      const node = document.createElement("span");
      node.className = "floater";
      node.textContent = symbols[i % symbols.length];
      node.style.cssText = `left:${rand(2, 96)}%;font-size:${rand(16, 34)}px;animation-duration:${rand(18, 34)}s,${rand(3, 6)}s;animation-delay:${-rand(0, 30)}s,${-rand(0, 5)}s`;
      host.append(node);
    }
  };
  fill();
  document.addEventListener("themechange", fill);
}

// Mascot -------------------------------------------------------------------

const QUIPS = [
  "Щёлк-щёлк! ✂️",
  "Ищу самый огонь 🔥",
  "Ни один момент не пропущу!",
  "Чат, давайте шуметь!",
  "Нарезаю, как повар в ресторане",
  "Подпишись на Telegram 😉",
  "Я не сплю, я слежу 👀",
];

export function setupMascot() {
  const mascot = document.getElementById("mascot");
  const bubble = mascot.querySelector(".m-bubble");
  let bubbleTimer = 0;
  let cheerTimer = 0;

  const say = (text, ms = 2600) => {
    bubble.textContent = text;
    bubble.classList.add("show");
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => bubble.classList.remove("show"), ms);
  };
  const cheer = (text) => {
    mascot.classList.add("cheer");
    clearTimeout(cheerTimer);
    cheerTimer = setTimeout(() => mascot.classList.remove("cheer"), 2400);
    if (text) say(text, 3200);
    burstAt(mascot, { count: 14, spread: 0.5 });
  };
  mascot.addEventListener("click", () => {
    mascot.classList.remove("hop");
    void mascot.offsetWidth;
    mascot.classList.add("hop");
    say(pick(QUIPS));
  });
  // The pupils follow the pointer a little.
  const pupils = mascot.querySelectorAll(".pupil");
  window.addEventListener(
    "pointermove",
    (event) => {
      if (reduceQuery.matches) return;
      const rect = mascot.getBoundingClientRect();
      const dx = event.clientX - (rect.left + rect.width / 2);
      const dy = event.clientY - (rect.top + rect.height / 2);
      const length = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, length / 200) * 1.6;
      for (const pupil of pupils) pupil.style.transform = `translate(${(dx / length) * k}px, ${(dy / length) * k}px)`;
    },
    { passive: true },
  );
  return { say, cheer };
}

// Tab indicator slides under the selected tab -------------------------------

export function setupTabIndicator() {
  const nav = document.querySelector(".tabs");
  const indicator = nav.querySelector(".tab-ind");
  const place = () => {
    const active = nav.querySelector('[aria-selected="true"]');
    if (!active || !active.offsetWidth) return;
    indicator.style.width = `${active.offsetWidth}px`;
    indicator.style.transform = `translateX(${active.offsetLeft}px)`;
    requestAnimationFrame(() => indicator.classList.add("ready"));
  };
  new ResizeObserver(place).observe(nav);
  document.addEventListener("themechange", () => {
    place();
    setTimeout(place, 150);
  });
  document.fonts?.ready.then(place);
  return place;
}

// Tilt + spotlight on cards, ripple on buttons -------------------------------

export function setupPointerFx() {
  let frame = 0;
  let lastSfx = 0;
  document.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse" || reduceQuery.matches) return;
      const card = event.target.closest?.(".clip, .channel");
      if (!card) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const rect = card.getBoundingClientRect();
        const px = (event.clientX - rect.left) / rect.width;
        const py = (event.clientY - rect.top) / rect.height;
        const tilt = card.classList.contains("clip") ? 5 : 2.5;
        card.style.setProperty("--mx", `${px * 100}%`);
        card.style.setProperty("--my", `${py * 100}%`);
        card.style.setProperty("--ry", `${(px - 0.5) * tilt}deg`);
        card.style.setProperty("--rx", `${-(py - 0.5) * tilt}deg`);
      });
    },
    { passive: true },
  );
  document.addEventListener(
    "pointerout",
    (event) => {
      const card = event.target.closest?.(".clip, .channel");
      if (card && !card.contains(event.relatedTarget)) {
        card.style.setProperty("--rx", "0deg");
        card.style.setProperty("--ry", "0deg");
      }
    },
    { passive: true },
  );
  document.addEventListener("pointerdown", (event) => {
    const button = event.target.closest?.(".primary, .ghost, .tg-btn");
    if (!button || button.disabled || reduceQuery.matches) return;
    if (currentTheme() === "manga" && !button.matches(".theme-btn") && event.timeStamp - lastSfx > 250) {
      lastSfx = event.timeStamp;
      sfx(event.clientX, event.clientY - 14, { size: 0.7 });
    }
    const rect = button.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2;
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    ripple.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - rect.left - size / 2}px;top:${event.clientY - rect.top - size / 2}px`;
    button.append(ripple);
    ripple.onanimationend = () => ripple.remove();
  });
}
