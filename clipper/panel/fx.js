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

// Pieces fly out in a fan, hang for a moment and fall back down.
export function burst(x, y, { count = 36, emojis = EMOJI, spread = 1 } = {}) {
  if (reduceQuery.matches) return;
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
      piece.style.cssText = `width:${size}px;height:${size * rand(0.5, 1.4)}px;background:${pick(COLORS)};border-radius:${Math.random() < 0.3 ? "50%" : "2px"}`;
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

// Slow emoji drifting up behind the page.
export function floaters(host) {
  const symbols = ["✂️", "🎬", "✨", "🔥", "💙", "🎮", "📹", "⭐", "🎉", "💬"];
  for (let i = 0; i < 14; i++) {
    const node = document.createElement("span");
    node.className = "floater";
    node.textContent = symbols[i % symbols.length];
    node.style.cssText = `left:${rand(2, 96)}%;font-size:${rand(16, 34)}px;animation-duration:${rand(18, 34)}s,${rand(3, 6)}s;animation-delay:${-rand(0, 30)}s,${-rand(0, 5)}s`;
    host.append(node);
  }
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
  document.fonts?.ready.then(place);
  return place;
}

// Tilt + spotlight on cards, ripple on buttons -------------------------------

export function setupPointerFx() {
  let frame = 0;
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
    const rect = button.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height) * 2;
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    ripple.style.cssText = `width:${size}px;height:${size}px;left:${event.clientX - rect.left - size / 2}px;top:${event.clientY - rect.top - size / 2}px`;
    button.append(ripple);
    ripple.onanimationend = () => ripple.remove();
  });
}
