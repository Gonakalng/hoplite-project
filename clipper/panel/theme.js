// Theme picker: popover in the header, saved choice, animated switch.
// The saved theme is applied by a tiny inline script in <head> before first paint.

import { sfx } from "./fx.js";

const KEY = "clipper-theme";
const THEMES = ["studio", "arcade", "aurora", "brutal", "blue", "manga", "neon", "light"];
const root = document.documentElement;
const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

const button = document.getElementById("theme-btn");
const pop = document.getElementById("theme-pop");
const picker = document.getElementById("theme-picker");
const cards = [...pop.querySelectorAll(".theme-card")];

const current = () => root.dataset.theme || "arcade";

function save(theme) {
  try {
    window.localStorage.setItem(KEY, theme);
  } catch {
    // Private mode: the choice just lasts until reload.
  }
}

function markCards() {
  for (const card of cards) card.setAttribute("aria-checked", String(card.dataset.themeId === current()));
}

function setOpen(open) {
  if (open === !pop.hidden) return;
  if (open) {
    pop.hidden = false;
    void pop.offsetWidth;
  }
  pop.classList.toggle("open", open);
  button.setAttribute("aria-expanded", String(open));
  if (!open) setTimeout(() => !pop.classList.contains("open") && (pop.hidden = true), 260);
}

// A spiky ink splash for manga, a plain circle for everything else.
function wipeShape(next, x, y, radius, jitter) {
  if (next !== "manga") return `circle(${radius}px at ${x}px ${y}px)`;
  const points = jitter.map((k, i) => {
    const angle = (i / jitter.length) * Math.PI * 2;
    const r = radius * k;
    return `${x + Math.cos(angle) * r}px ${y + Math.sin(angle) * r}px`;
  });
  return `polygon(${points.join(",")})`;
}

function applyTheme(next, origin) {
  if (!THEMES.includes(next) || next === current()) return;
  const commit = () => {
    root.dataset.theme = next;
    save(next);
    markCards();
    document.dispatchEvent(new Event("themechange"));
  };
  const rect = origin.getBoundingClientRect();
  const x = rect.left + rect.width / 2;
  const y = rect.top + rect.height / 2;
  if (reduceQuery.matches || !document.startViewTransition) {
    commit();
    return;
  }
  const far = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) * 1.2;
  const jitter = Array.from({ length: 36 }, (_, i) => (i % 2 ? 0.72 + Math.random() * 0.2 : 1.05 + Math.random() * 0.1));
  const transition = document.startViewTransition(commit);
  transition.ready
    .then(() => {
      root.animate(
        { clipPath: [wipeShape(next, x, y, 0, jitter), wipeShape(next, x, y, far, jitter)] },
        { duration: next === "manga" ? 900 : 750, easing: "cubic-bezier(.25,.8,.25,1)", pseudoElement: "::view-transition-new(root)" },
      );
      if (next === "manga") sfx(x, y + 40, { text: pickWord(), size: 1.6 });
    })
    .catch(() => {});
}

const pickWord = () => ["ドン!", "БАХ!", "ZAP!", "バン!"][Math.floor(Math.random() * 4)];

markCards();

button.addEventListener("click", () => setOpen(pop.hidden));
for (const card of cards) {
  card.addEventListener("click", () => {
    applyTheme(card.dataset.themeId, button);
    setTimeout(() => setOpen(false), 350);
  });
}
document.addEventListener("pointerdown", (event) => {
  if (!pop.hidden && !picker.contains(event.target)) setOpen(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !pop.hidden) {
    setOpen(false);
    button.focus();
  }
});
