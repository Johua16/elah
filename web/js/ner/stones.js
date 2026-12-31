// The Five Stones (1 Samuel 17:40): five kinds of help, orbiting Ner's light.
import { h, esc } from "../core.js";

export const STONES = {
  stillness:  { n: 1, name: "Stillness",  line: "Breathe, ground yourself, be quiet", c: ["#9fb2ff", "#3f56d6", "#141a44"], glow: "94,120,243", verse: "Psalm 46:10" },
  truth:      { n: 2, name: "Truth",      line: "Scripture and what matters to you",  c: ["#f4f1ff", "#a99be0", "#2c2547"], glow: "201,190,255", verse: "John 8:32" },
  strength:   { n: 3, name: "Strength",   line: "Prayer and encouragement",          c: ["#ffe7b0", "#d9a23f", "#4a3210"], glow: "243,199,122", verse: "Isaiah 40:31" },
  action:     { n: 4, name: "Action",     line: "Change your place, move your body", c: ["#ffd1bd", "#e8714b", "#4a1c10"], glow: "255,150,112", verse: "2 Timothy 2:22" },
  connection: { n: 5, name: "Connection", line: "Reach out to someone you trust",    c: ["#d4fff0", "#47b892", "#0f3a2e"], glow: "143,227,196", verse: "Ecclesiastes 4:9-10" }
};
export const STONE_KEYS = Object.keys(STONES);
/** Which stone each pause mode belongs to, so earlier records still count. */
export const MODE_STONE = { breathe: "stillness", quiet: "stillness", word: "truth", pray: "strength", plan: "action", partner: "connection", safe: "action" };

let seq = 0;
/** One stone as an SVG: a smooth, slightly irregular pebble with its own grain and inner light. */
export function stoneSVG(key, size = 44) {
  const s = STONES[key], id = "st" + (++seq);
  const shapes = {
    stillness: "M50 12C72 10 90 28 89 50C88 73 70 89 48 88C26 87 10 70 12 48C14 27 30 13 50 12Z",
    truth: "M48 10C70 8 91 24 90 47C89 72 72 90 49 90C27 90 9 74 10 50C11 28 27 12 48 10Z",
    strength: "M52 11C75 13 90 31 88 54C86 75 68 90 46 88C24 86 10 68 13 46C16 26 31 9 52 11Z",
    action: "M47 12C69 9 89 26 90 49C91 71 74 89 50 89C27 89 10 73 11 50C12 29 26 15 47 12Z",
    connection: "M50 10C73 11 90 29 89 51C88 74 70 90 48 89C25 88 10 71 11 49C12 27 28 9 50 10Z"
  };
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" aria-hidden="true" style="overflow:visible">
    <defs>
      <radialGradient id="${id}g" cx="36%" cy="30%" r="75%"><stop offset="0" stop-color="${s.c[0]}"/><stop offset=".45" stop-color="${s.c[1]}"/><stop offset="1" stop-color="${s.c[2]}"/></radialGradient>
      <radialGradient id="${id}h" cx="34%" cy="26%" r="30%"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
      <filter id="${id}t" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${.9 + s.n * .17}" numOctaves="2" seed="${s.n * 7}"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
      <filter id="${id}b" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="9"/></filter>
    </defs>
    <path d="${shapes[key]}" fill="rgb(${s.glow})" opacity=".55" filter="url(#${id}b)"/>
    <path d="${shapes[key]}" fill="url(#${id}g)"/>
    <path d="${shapes[key]}" fill="#000" filter="url(#${id}t)"/>
    <path d="${shapes[key]}" fill="url(#${id}h)"/>
    <path d="${shapes[key]}" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="1.2"/>
  </svg>`;
}

/**
 * Stones orbiting a centre element. onPick(key) when one is chosen.
 * Behind-the-orb stones shrink and dim, which gives the ring depth without 3D libraries.
 */
export function stoneOrbit(center, { onPick, size = 300, stone = 46, tilt = .34 } = {}) {
  const wrap = h(`<div class="stone-orbit" style="position:relative;width:${size}px;height:${size}px;margin:0 auto"></div>`);
  wrap.append(center); center.style.position = "absolute"; center.style.inset = "0"; center.style.zIndex = 2;
  const btns = STONE_KEYS.map((k, i) => {
    const s = STONES[k];
    const b = h(`<button class="stone-btn" data-stone="${k}" aria-label="${esc(s.name)} stone: ${esc(s.line)}" style="position:absolute;left:0;top:0;width:${stone}px;height:${stone}px;padding:0;background:none;border:0;cursor:pointer;will-change:transform">${stoneSVG(k, stone)}<span class="stone-tag">${esc(s.name)}</span></button>`);
    b.onclick = () => onPick?.(k);
    wrap.append(b); return b;
  });
  const reduced = () => document.documentElement.classList.contains("rm") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  let a = 0, last = performance.now(), run = true, focus = null;
  const R = size * .47;
  function place() {
    btns.forEach((b, i) => {
      const th = a + i * Math.PI * 2 / 5 + Math.PI / 2;
      const x = Math.cos(th) * R, y = Math.sin(th) * R * tilt, z = Math.sin(th);
      const sc = .72 + .28 * (z + 1) / 2 + (focus === b.dataset.stone ? .18 : 0);
      b.style.transform = `translate(${size / 2 + x - stone / 2}px, ${size / 2 + y - stone / 2 + size * .02}px) scale(${sc.toFixed(3)})`;
      b.style.zIndex = z > 0 ? 3 : 1;
      b.style.opacity = (.55 + .45 * (z + 1) / 2).toFixed(2);
      b.querySelector(".stone-tag").style.opacity = z > .35 || focus === b.dataset.stone ? 1 : 0;
    });
  }
  function loop(now) {
    if (!run) return;
    requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (document.hidden || !wrap.isConnected) return;
    if (!reduced() && !wrap.matches(":hover")) a += dt * .12;
    place();
  }
  place(); requestAnimationFrame(loop);
  return { el: wrap, focus: k => { focus = k; place(); }, destroy: () => { run = false; } };
}

/** A compact row of the five stones, for places without room for the orbit (rescue, chat). */
export function stoneRow(onPick, active) {
  const row = h(`<div class="stone-row" role="group" aria-label="The Five Stones"></div>`);
  STONE_KEYS.forEach(k => {
    const s = STONES[k];
    const b = h(`<button class="stone-chip" data-stone="${k}" aria-pressed="${active === k}" aria-label="${esc(s.name)} stone">${stoneSVG(k, 28)}<span>${esc(s.name)}</span></button>`);
    b.onclick = () => onPick(k); row.append(b);
  });
  return row;
}
