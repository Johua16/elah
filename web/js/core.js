// ELAH core: state, persistence, derived metrics, UI helpers and navigation primitives.
import { ACHIEVEMENTS, MILESTONES, EMOTIONS, VERSES } from "./data.js";
import { icon } from "./art.js";

export const DAY = 864e5;
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

export function fresh() {
  const now = Date.now();
  return {
    v: 1, onboarded: false, created: now, updated: 0,
    profile: { name: "", struggles: [], motives: [], triggers: [], customTrigger: "", hours: [], grounding: [], faith: [], message: "", partner: { name: "", role: "" } },
    ner: null,
    prefs: { hideStreak: false, companion: true, textSize: 24, discreet: true, storage: "session", reduced: false, appLock: false, notif: true, aiConsent: false },
    goal: { start: now, best: 0, restarts: 0 },
    sessions: [], checkins: [], journal: [], setbacks: [], wins: [], saved: [], prayers: [], ach: {}, intentions: [],
    protect: { apps: [], sites: [], cats: [], night: false, nightHours: [22, 23, 0, 1, 2, 3, 4, 5], dur: 30, granted: null, essentials: ["Phone", "Messages", "Maps"] },
    active: null, celebrated: [], demo: false
  };
}

// ---------- store ----------
export const app = {
  S: fresh(), screens: {}, layers: [], tabName: "home", remote: null, writing: false, pending: false,
  main: null, root: null
};

export function save() {
  const S = app.S;
  S.updated = Date.now();
  if (S.prefs.storage === "account" && app.remote) queueWrite();
}
function queueWrite() {
  if (app.writing) { app.pending = true; return; }
  app.writing = true;
  const data = JSON.parse(JSON.stringify(app.S));
  app.remote.set(data).catch(() => toast("Couldn't save to your account. Your data is still here for this session.", "help"))
    .finally(() => { app.writing = false; if (app.pending) { app.pending = false; queueWrite(); } });
}
export function wipeRemote() { return app.remote ? app.remote.delete().catch(() => {}) : Promise.resolve(); }

// ---------- time ----------
export const dayKey = ts => { const d = new Date(ts); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
export const startOfDay = ts => { const d = new Date(ts); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const fmtTime = ts => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
export const fmtDate = ts => new Date(ts).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
export const fmtLong = ts => new Date(ts).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
export function relDay(ts) {
  const d = (startOfDay(Date.now()) - startOfDay(ts)) / DAY;
  return d < 1 ? "Today" : d < 2 ? "Yesterday" : fmtDate(ts);
}
export function hourLabel(h) { const s = h % 12 || 12; return s + (h < 12 ? " AM" : " PM"); }
export function rangesLabel(hours) {
  if (!hours.length) return "";
  const set = new Set(hours), out = [];
  if (set.size === 24) return "All day";
  let start = [...Array(24).keys()].find(h => !set.has(h));
  for (let i = 1; i <= 24; i++) {
    const h = (start + i) % 24, prev = (start + i - 1) % 24;
    if (set.has(h) && !set.has(prev)) out.push([h]);
    if (set.has(h)) out[out.length - 1][1] = (h + 1) % 24;
  }
  return out.map(([a, b]) => hourLabel(a) + " – " + hourLabel(b)).join(", ");
}
export const partOfDay = (h = new Date().getHours()) => h >= 5 && h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night";

// ---------- derived metrics ----------
export const goalDays = (S = app.S) => Math.max(0, Math.floor((Date.now() - S.goal.start) / DAY));
export const longest = (S = app.S) => Math.max(Math.floor(S.goal.best / DAY), goalDays(S));
export function activeDays(S = app.S) {
  const s = new Set();
  S.checkins.forEach(c => s.add(dayKey(c.at)));
  S.journal.forEach(j => s.add(dayKey(j.at)));
  S.sessions.forEach(x => s.add(dayKey(x.at)));
  return s;
}
export function showUpStreak(S = app.S) {
  const s = activeDays(S); let n = 0, t = startOfDay(Date.now());
  if (!s.has(dayKey(t))) t -= DAY;
  while (s.has(dayKey(t))) { n++; t -= DAY; }
  return n;
}
export function alignedDays(S = app.S) {
  const total = Math.floor((startOfDay(Date.now()) - startOfDay(S.created)) / DAY) + 1;
  const bad = new Set(S.setbacks.map(x => dayKey(x.at)));
  return Math.max(0, total - bad.size);
}
export const completedPauses = (S = app.S) => S.sessions.filter(x => x.done).length;
export const reflectionMinutes = (S = app.S) => Math.round(S.sessions.reduce((a, x) => a + (x.secs || 0), 0) / 60 + S.journal.length * 4);
export const nextMilestone = d => MILESTONES.find(m => m > d) || d + 100;
export const emotion = id => EMOTIONS.find(e => e.id === id) || EMOTIONS[0];
export const verse = id => VERSES.find(v => v.id === id);
export function verseOfDay() {
  const pool = VERSES.filter(v => v.cat.length);
  const k = Math.floor(startOfDay(Date.now()) / DAY);
  return pool[(k * 7) % pool.length];
}
export function allTriggers(S = app.S) {
  const t = S.profile.triggers.filter(x => x !== "Something else" && x !== "I'm still figuring it out");
  if (S.profile.customTrigger) t.push(...S.profile.customTrigger.split(",").map(s => s.trim()).filter(Boolean));
  return t;
}
// Moments that count as difficult: pauses started, strong/tempted check-ins and setbacks.
export function difficultMoments(S = app.S, since = 0) {
  return [
    ...S.sessions.map(x => x.at),
    ...S.checkins.filter(c => c.emotion === "tempted" || c.intensity >= 2).map(c => c.at),
    ...S.setbacks.map(x => x.at)
  ].filter(t => t >= since);
}

// ---------- achievements ----------
export function unlock(id) {
  const S = app.S;
  if (S.ach[id]) return;
  S.ach[id] = Date.now();
  const a = ACHIEVEMENTS.find(x => x.id === id);
  if (a && !app.quiet) setTimeout(() => toast(a.label, "sparkle"), 600);
}
export function checkAchievements() {
  const S = app.S;
  if (S.checkins.length) unlock("checkin");
  if (completedPauses()) unlock("pause");
  if (S.journal.length) unlock("reflect");
  if (showUpStreak() >= 7) unlock("week");
  if (S.checkins.some(c => c.triggers?.length) || S.setbacks.some(s => s.trigger)) unlock("trigger");
  if (S.onboarded) unlock("plan");
  const lastSet = S.setbacks.reduce((a, s) => Math.max(a, s.at), 0);
  if (lastSet && (S.sessions.some(x => x.at > lastSet) || S.checkins.some(c => c.at > lastSet))) unlock("return");
  if (new Set(S.intentions.map(i => i.day)).size >= 5) unlock("routine");
}

// ---------- DOM helpers ----------
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function h(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function haptic(ms = 8) { try { navigator.vibrate?.(ms); } catch (e) {} }
export const reducedMotion = () => app.S.prefs.reduced || matchMedia("(prefers-reduced-motion: reduce)").matches;

export function toast(msg, ic = "check") {
  const t = h(`<div class="toast" role="status">${icon(ic)}<span></span></div>`);
  t.querySelector("span").textContent = msg;
  app.root.querySelectorAll(".toast").forEach(x => x.remove());
  app.root.append(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, 2600);
}

export function sheet({ title = "", html = "", mount, label }) {
  const scrim = h(`<div class="scrim"></div>`);
  const s = h(`<div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div><div class="body">${title ? `<h2 class="h2 center" style="margin-bottom:14px"></h2>` : ""}${html}</div></div>`);
  if (title) s.querySelector("h2").textContent = title;
  s.setAttribute("aria-label", label || title || "Sheet");
  app.root.append(scrim, s);
  const close = () => { s.classList.add("out"); scrim.classList.add("out"); setTimeout(() => { s.remove(); scrim.remove(); }, 300); document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  scrim.onclick = close;
  // drag down to dismiss
  let y0 = null;
  s.querySelector(".grab").addEventListener("pointerdown", e => { y0 = e.clientY; s.setPointerCapture(e.pointerId); });
  s.addEventListener("pointermove", e => { if (y0 != null) s.style.transform = `translateY(${Math.max(0, e.clientY - y0)}px)`; });
  s.addEventListener("pointerup", e => { if (y0 != null) { const d = e.clientY - y0; y0 = null; s.style.transform = ""; if (d > 90) close(); } });
  mount?.(s, close);
  setTimeout(() => s.querySelector("button, input, textarea")?.focus({ preventScroll: true }), 350);
  return { el: s, close };
}
export function confirmSheet({ title, text, yes = "Confirm", no = "Cancel", danger = false, onYes, onNo }) {
  sheet({
    title, html: `<p class="lede center" style="margin:0 0 22px"></p><div class="stack"><button class="btn block ${danger ? "white" : ""}" data-y></button><button class="link" data-n></button></div>`,
    mount: (s, close) => {
      s.querySelector(".lede").textContent = text;
      s.querySelector("[data-y]").textContent = yes; s.querySelector("[data-n]").textContent = no;
      s.querySelector("[data-y]").onclick = () => { close(); onYes?.(); };
      s.querySelector("[data-n]").onclick = () => { close(); onNo?.(); };
    }
  });
}

// ---------- navigation ----------
// Overlays stack on top of tabs; each screen returns { el, destroy? }.
export function open(name, params = {}) {
  const make = app.screens[name];
  if (!make) return;
  const scr = make(params);
  scr.el.classList.add("layer", "enter");
  scr.name = name;
  app.root.append(scr.el);
  app.layers.push(scr);
  return scr;
}
export function close(scr, { instant = false } = {}) {
  scr = scr || app.layers[app.layers.length - 1];
  if (!scr) return;
  app.layers = app.layers.filter(x => x !== scr);
  scr.destroy?.();
  if (instant) return scr.el.remove();
  scr.el.classList.remove("enter"); scr.el.classList.add("leave");
  setTimeout(() => scr.el.remove(), 320);
}
export function closeAll() { [...app.layers].forEach(l => close(l, { instant: true })); }
export function tab(name) { app.tabName = name; app.renderTab?.(name); }
export function refresh() { app.renderTab?.(app.tabName, true); }

// Small shared bits of markup
export const topBar = ({ back = true, title = "", right = "" } = {}) =>
  `<div class="top">${back ? `<button class="iconbtn" data-back aria-label="Back">${icon("back")}</button>` : `<span style="width:44px"></span>`}<div class="ttl" style="font-weight:600;font-size:15px">${esc(title)}</div>${right || `<span style="width:44px"></span>`}</div>`;
export function wireBack(el, scr) { el.querySelectorAll("[data-back]").forEach(b => b.onclick = () => close(scr)); }
