// ELAH: boot, screens, tab router and private persistence.
import { app, h, fresh, save, open, close, closeAll, tab, toast, reducedMotion } from "./core.js";
import { icon } from "./art.js";
import { splash, onboarding } from "./onboarding.js";
import { home } from "./home.js";
import { rescue, reset } from "./rescue.js";
import { checkin } from "./checkin.js";
import { journalTab, editor, jdone } from "./journal.js";
import { mapTab, streak, milestone } from "./map.js";
import { wordTab, reader, prayer, meditate } from "./word.js";
import { chat, setback } from "./chat.js";
import { initAudio } from "./audio.js";
import { isNative, nativeStore } from "./native.js";
import { profile, protection, nightguard, help, about } from "./profile.js";
import { stories } from "./stories.js";
import { safe, safeActive } from "./safe.js";
import { week } from "./week.js";
import { nertalk } from "./ner/talk.js";
import { nercall, nercallsummary } from "./ner/call.js";
import { nerhome, nermeet, nervoice, nermemory, nerhistory, nercheckins, nerincoming, nerstone, nersettings, syncCheckins } from "./ner/screens.js";
import { syncNightGuard } from "./insights.js";
import { setNightGuard } from "./native.js";
window.elahCheckin = k => { app.pendingCheckin = k; };

const DOC = id => "data/users/" + id + "/elah";
const LEGACY = id => "data/users/" + id + "/main";

app.screens = { nerhome, nermeet, nertalk, nercall, nercallsummary, nervoice, nermemory, nerhistory, nercheckins, nerincoming, nerstone, nersettings, safe, week, onboarding, rescue, reset, checkin, editor, jdone, streak, milestone, reader, prayer, meditate, chat, setback, profile, protection, nightguard, help, stories, about };
const TABS = { home, journal: journalTab, map: mapTab, word: wordTab };

let current = null, nav = null, main = null;

function buildShell() {
  app.root = document.getElementById("app");
  app.root.innerHTML = "";
  main = h(`<main id="main" style="position:absolute;inset:0"></main>`);
  nav = h(`<nav class="nav" aria-label="Main">
    <button data-t="home">${icon("home")}<span>Home</span></button>
    <button data-t="journal">${icon("journal")}<span>Journal</span></button>
    <button class="pausebtn" data-pause aria-label="Pause now. Start a 30-minute pause."><span class="mini">${icon("breath")}</span><span class="t">Pause</span></button>
    <button data-t="map">${icon("map")}<span>Map</span></button>
    <button data-t="word">${icon("word")}<span>Word</span></button></nav>`);
  nav.querySelectorAll("[data-t]").forEach(b => b.onclick = () => { closeAll(); tab(b.dataset.t); });
  nav.querySelector("[data-pause]").onclick = () => open("rescue");
  app.root.append(main, nav);
}

app.renderTab = (name = app.tabName, keep = false) => {
  if (!TABS[name]) name = "home";
  const prevScroll = keep && current && app.tabName === name ? current.el.querySelector(".scroll")?.scrollTop : 0;
  const changed = app.tabName !== name || !current;
  app.tabName = name;
  current?.destroy?.();
  current?.el.remove();
  current = TABS[name]();
  if (changed && !keep && !reducedMotion()) current.el.classList.add("fade");
  main.append(current.el);
  if (prevScroll) { const sc = current.el.querySelector(".scroll"); if (sc) sc.scrollTop = prevScroll; }
  nav.querySelectorAll("[data-t]").forEach(b => b.dataset.t === name ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current"));
};

function start({ returning = false, skipSplash = false } = {}) {
  document.documentElement.classList.toggle("rm", !!app.S.prefs.reduced);
  buildShell();
  app.renderTab(app.tabName || "home");
  const after = () => {
    if (app.S.onboarded) {
      const g = syncNightGuard(app.S);
      if (g) { save(); setNightGuard(true, app.S.protect.nightHours, app.S.prefs.discreet); setTimeout(() => toast("Night Guard now covers " + g.label + ", following your patterns", "moon"), 2500); }
    }
    window.elahCheckin = k => { if (app.S.onboarded) open("nerincoming", { k }); };
    if (app.pendingCheckin) { const k = app.pendingCheckin; app.pendingCheckin = null; setTimeout(() => window.elahCheckin(k), 1200); }
    if (app.S.onboarded && app.S.ner?.checkins?.on) syncCheckins();
    if (!app.S.onboarded) open("onboarding");
    else if (app.S.safe) open("safe");
    else if (app.S.active && app.S.active.end > Date.now() - 60e3) open("rescue");
    if (app.S.prefs.appLock && app.S.onboarded) lockScreen();
  };
  if (skipSplash) after();
  else splash({ returning, onDone: after });
}
app.boot = () => start({ skipSplash: true });

// Simulated app lock: shows the flow, does not provide real security
function lockScreen() {
  const el = h(`<div class="view" style="z-index:80;align-items:center;justify-content:center;text-align:center;background:var(--deep)"><div style="opacity:.9">${icon("lock")}</div><h2 class="h2" style="margin-top:14px">Elah is locked</h2><p class="tiny" style="margin:8px 0 22px">Simulated. A real app would use Face ID or fingerprint.</p><button class="btn" data-u>Unlock</button></div>`);
  el.querySelector("[data-u]").onclick = () => { el.style.transition = "opacity .4s"; el.style.opacity = 0; setTimeout(() => el.remove(), 400); };
  app.root.append(el);
}

// Hot reload (republish) keeps the in-memory journey and current tab
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S: JSON.parse(JSON.stringify(app.S)), tab: app.tabName }));
const go = d => {
  if (isNative) {
    app.native = true; app.remote = nativeStore;
    const saved = nativeStore.load();
    if (saved && !saved.deleted) { app.S = Object.assign(fresh(), saved); app.S.prefs.storage = saved.prefs?.storage || "account"; return start({ returning: true }); }
    return start();
  }
  if (d?.S) { app.S = Object.assign(fresh(), d.S); app.tabName = d.tab || "home"; start({ skipSplash: true }); }
  else start();
  connect();
};
hot?.ready ? hot.ready(go) : go(hot?.data ?? {});
initAudio();

// Private account storage: only read or written when the person chooses "account".
async function connect() {
  if (isNative) return;
  try {
    const u = await window.claude?.use?.("user"), db = await window.claude?.use?.("db");
    if (!u || !db) return;
    const id = await u.id(); if (!id) return;
    const ref = db.doc(DOC(id));
    app.remote = {
      set: data => ref.set(data),
      delete: () => (ref.delete ? ref.delete() : ref.set({ v: 1, deleted: true, updated: Date.now() }))
    };
    const snap = await ref.get();
    if (snap.exists) {
      const r = snap.data();
      if (r && !r.deleted && r.prefs?.storage === "account" && (r.updated || 0) > (app.S.updated || 0)) {
        app.S = Object.assign(fresh(), r);
        closeAll(); start({ skipSplash: true, returning: true });
        toast("Welcome back. Your journey was restored.", "check");
      }
      return;
    }
    // One-time gentle import from the earlier Stand Firm prototype, if this account used it
    const old = await db.doc(LEGACY(id)).get().catch(() => null);
    if (old?.exists && !app.S.onboarded) {
      const o = old.data() || {};
      if (o.start) { app.S.goal.start = o.start; app.S.goal.best = o.best || 0; app.S.prefs.storage = "account"; app.S.legacy = true; }
      if (o.plan?.why) app.S.profile.message = String(o.plan.why).slice(0, 400);
    }
  } catch (e) { /* stay in session-only mode */ }
}

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && app.layers.length && !document.querySelector(".sheet")) close();
});

// Android back button: close the top sheet or screen, then return to Home. false lets the app go to the background.
window.elahBack = () => {
  const sh = document.querySelector(".sheet:not(.out)");
  if (sh) { document.querySelector(".scrim:not(.out)")?.click(); return true; }
  if (app.layers.length) { const top = app.layers[app.layers.length - 1]; if (top.name === "rescue") { top.el.querySelector("[data-x]")?.click(); return true; }
    if (top.name === "safe" && safeActive()) return true; close(); return true; }
  if (app.tabName !== "home") { tab("home"); return true; }
  return false;
};
