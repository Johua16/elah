// Interactive components shared across screens.
import { h, haptic, hourLabel, rangesLabel } from "./core.js";

const SKY = h => h >= 5 && h < 11 ? ["#3a2547", "#c9845e"] : h >= 11 && h < 17 ? ["#1b2a4f", "#4f6fb0"] : h >= 17 && h < 21 ? ["#2a1838", "#a35d77"] : ["#06071a", "#1d2260"];
export const skyFor = SKY;

// Circular 24-hour selector. Tap or drag across hours to paint them.
export function clock24(hours, onChange, { label = "Tap or drag across the hours", bgEl } = {}) {
  const set = new Set(hours);
  const el = h(`<div><div class="clock24" role="group" aria-label="24-hour time selector"><svg viewBox="-110 -110 220 220"></svg><div class="mid"><div class="num" data-n></div><div class="tiny" data-r></div></div></div><p class="tiny center" style="margin-top:12px">${label}</p><div class="chips" style="justify-content:center;margin-top:14px" data-pre></div></div>`);
  const svg = el.querySelector("svg"), N = 24, r0 = 62, r1 = 104;
  const arc = (i) => {
    const a0 = (i / N) * Math.PI * 2 - Math.PI / 2 + .012, a1 = ((i + 1) / N) * Math.PI * 2 - Math.PI / 2 - .012;
    const p = (r, a) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`;
    return `M${p(r1, a0)}A${r1} ${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z`;
  };
  const col = i => { const [a, b] = SKY(i); return b; };
  let html = `<defs><radialGradient id="c24g"><stop offset="0" stop-color="#C99DFC" stop-opacity=".25"/><stop offset="1" stop-color="#C99DFC" stop-opacity="0"/></radialGradient></defs>`;
  for (let i = 0; i < N; i++) html += `<path class="seg24" data-h="${i}" d="${arc(i)}" role="checkbox" tabindex="0" aria-label="${hourLabel(i)}"/>`;
  [0, 6, 12, 18].forEach(hh => { const a = hh / N * Math.PI * 2 - Math.PI / 2; html += `<text x="${(Math.cos(a) * 50).toFixed(1)}" y="${(Math.sin(a) * 50 + 3).toFixed(1)}" text-anchor="middle" font-size="8" fill="#94949F" font-family="Manrope">${["12 AM", "6 AM", "12 PM", "6 PM"][hh / 6]}</text>`; });
  svg.innerHTML = html;
  const paint = () => {
    el.querySelectorAll(".seg24").forEach(p => { const i = +p.dataset.h, on = set.has(i); p.setAttribute("fill", on ? col(i) : "rgba(255,255,255,.06)"); p.setAttribute("aria-checked", on); p.style.filter = on ? "brightness(1.35)" : ""; });
    el.querySelector("[data-n]").textContent = set.size ? set.size + (set.size === 1 ? " hour" : " hours") : "None";
    el.querySelector("[data-r]").textContent = set.size ? rangesLabel([...set]) : "selected";
    onChange([...set].sort((a, b) => a - b));
  };
  let mode = null, last = null;
  const at = (x, y) => { const t = document.elementFromPoint(x, y); return t?.classList?.contains("seg24") ? +t.dataset.h : null; };
  const apply = i => { if (i == null || i === last) return; last = i; mode ? set.add(i) : set.delete(i); haptic(4); if (bgEl) { const [a, b] = SKY(i); bgEl.style.background = `radial-gradient(120% 70% at 50% 30%, ${b}55, ${a}22 45%, #090A0A 75%)`; } paint(); };
  svg.addEventListener("pointerdown", e => { const i = at(e.clientX, e.clientY); if (i == null) return; mode = !set.has(i); last = null; apply(i); svg.setPointerCapture(e.pointerId); });
  svg.addEventListener("pointermove", e => { if (mode != null) apply(at(e.clientX, e.clientY)); });
  svg.addEventListener("pointerup", () => { mode = null; last = null; });
  svg.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.dataset.h) { e.preventDefault(); const i = +e.target.dataset.h; set.has(i) ? set.delete(i) : set.add(i); paint(); } });
  const presets = [["Late night", [22, 23, 0, 1]], ["Early morning", [5, 6, 7]], ["After work", [17, 18, 19]], ["Clear", []]];
  const pre = el.querySelector("[data-pre]");
  presets.forEach(([l, hs]) => { const b = h(`<button class="chip sm"></button>`); b.textContent = l; b.onclick = () => { if (!hs.length) set.clear(); else hs.forEach(x => set.add(x)); paint(); }; pre.append(b); });
  paint();
  return el;
}

// Intensity slider with four labelled steps
export function intensity(value, color, labels, onChange) {
  const el = h(`<div><div class="range"><input type="range" min="0" max="${labels.length - 1}" step="1" aria-label="Intensity"><div class="track"></div><div class="fill"></div><div class="thumb"></div></div><div class="rlabels">${labels.map(l => `<span>${l}</span>`).join("")}</div></div>`);
  const inp = el.querySelector("input"), fill = el.querySelector(".fill"), th = el.querySelector(".thumb");
  inp.value = value;
  const set = () => {
    const v = +inp.value, pct = v / (labels.length - 1) * 100;
    fill.style.width = pct + "%"; fill.style.background = color; th.style.left = pct + "%"; th.style.background = color; th.style.color = color;
    el.querySelectorAll(".rlabels span").forEach((s, i) => s.classList.toggle("on", i === v));
    inp.setAttribute("aria-valuetext", labels[v]);
    onChange(v);
  };
  inp.oninput = () => { haptic(6); set(); };
  el.querySelectorAll(".rlabels span").forEach((s, i) => { s.style.cursor = "pointer"; s.onclick = () => { inp.value = i; set(); }; });
  set();
  return el;
}

// Luminous progress ring with a travelling indicator
export function ringViz({ value, max, label, sub, tag }) {
  const p = Math.max(0, Math.min(1, max ? value / max : 0)), R = 90, C = 2 * Math.PI * R;
  const a = -Math.PI / 2 + p * Math.PI * 2, dx = Math.cos(a) * R, dy = Math.sin(a) * R;
  const el = h(`<div class="ringviz"><svg viewBox="-110 -110 220 220" aria-hidden="true">
   <defs><radialGradient id="rvg" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#4a2d78" stop-opacity=".75"/><stop offset=".7" stop-color="#1a1330" stop-opacity=".9"/><stop offset="1" stop-color="#0b0a12"/></radialGradient>
   <linearGradient id="rvs" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#E8D4FF"/><stop offset="1" stop-color="#C99DFC"/></linearGradient>
   <radialGradient id="rvd"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#C99DFC"/><stop offset="1" stop-color="#C99DFC" stop-opacity="0"/></radialGradient></defs>
   <circle r="82" fill="url(#rvg)"/>
   <circle r="${R}" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="2.4"/>
   <circle class="arc" r="${R}" fill="none" stroke="url(#rvs)" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90)"/>
   <circle class="dotg" cx="0" cy="${-R}" r="10" fill="url(#rvd)"/><circle class="dot" cx="0" cy="${-R}" r="3.4" fill="#fff"/>
  </svg><div class="mid"><div class="label" data-l></div><div class="num" data-v></div><span class="tag lav" data-s></span></div></div>`);
  el.querySelector("[data-l]").textContent = label;
  el.querySelector("[data-s]").textContent = sub;
  if (!sub) el.querySelector("[data-s]").remove();
  const num = el.querySelector("[data-v]");
  num.textContent = "0";
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.querySelector(".arc").style.strokeDashoffset = C * (1 - p);
    const t0 = performance.now(), dur = 1400;
    const step = now => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - (1 - k) ** 3;
      num.textContent = Math.round(value * e);
      const aa = -Math.PI / 2 + p * e * Math.PI * 2;
      el.querySelectorAll(".dot,.dotg").forEach(d => { d.setAttribute("cx", (Math.cos(aa) * R).toFixed(1)); d.setAttribute("cy", (Math.sin(aa) * R).toFixed(1)); });
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }));
  return el;
}

// Wheel-style date picker in a sheet body
export function wheelDate(initial, onPick) {
  const d0 = new Date(initial), months = [...Array(12)].map((_, i) => new Date(2000, i, 1).toLocaleDateString([], { month: "long" }));
  const yNow = new Date().getFullYear(), years = [yNow - 2, yNow - 1, yNow];
  const el = h(`<div><div class="wheel"><div class="wcol" data-c="m"></div><div class="wcol" data-c="d"></div><div class="wcol" data-c="y"></div></div></div>`);
  const fill = (c, arr, sel) => { const col = el.querySelector(`[data-c=${c}]`); col.innerHTML = `<div class="pad44"></div>` + arr.map(v => `<div>${v}</div>`).join("") + `<div class="pad44"></div>`; requestAnimationFrame(() => col.scrollTop = sel * 44); return col; };
  const m = fill("m", months, d0.getMonth()), d = fill("d", [...Array(31)].map((_, i) => i + 1), d0.getDate() - 1), y = fill("y", years, years.indexOf(d0.getFullYear()) < 0 ? 2 : years.indexOf(d0.getFullYear()));
  const hi = col => { const i = Math.round(col.scrollTop / 44); [...col.children].forEach((c, k) => c.style.color = k - 1 === i ? "#fff" : ""); return i; };
  [m, d, y].forEach(c => c.addEventListener("scroll", () => hi(c), { passive: true }));
  setTimeout(() => [m, d, y].forEach(hi), 60);
  el.value = () => { const yy = years[hi(y)], mm = hi(m), dd = Math.min(hi(d) + 1, new Date(yy, mm + 1, 0).getDate()); return new Date(yy, mm, dd).getTime(); };
  return el;
}
