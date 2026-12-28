// Journal, timeline and the writing experience.
import { app, h, esc, save, open, close, tab, haptic, sheet, toast, uid, checkAchievements, confirmSheet, fmtTime, fmtDate, fmtLong, relDay, dayKey, startOfDay, emotion, goalDays, showUpStreak, wireBack, DAY } from "./core.js";
import { icon, scene, character, ner, daySymbol } from "./art.js";
import { JOURNAL_TYPES, ACHIEVEMENTS, INTENSITY } from "./data.js";
import { wheelDate } from "./widgets.js";

const JICON = { morning: "sun", evening: "moon", open: "edit", prayer: "pray", weekly: "calendar", trigger: "leaf", gratitude: "sparkle", letter: "journal" };

let jstate = { view: "entries", q: "", type: "all", tl: "all", mode: "feed", month: null, sel: null };

export function journalTab() {
  const S = app.S;
  const el = h(`<div class="view"><div class="scroll tabpage">
    <div class="top" style="padding-left:22px;padding-right:22px"><h1 class="h1">Journal</h1><span class="pill">${S.prefs.hideStreak ? icon("leaf") : daySymbol(goalDays())}<span>${showUpStreak()} day${showUpStreak() === 1 ? "" : "s"} showing up</span></span></div>
    <div class="pad"><div class="seg" role="group" aria-label="Journal view" style="margin:6px 0 4px"><button data-v="entries">Entries</button><button data-v="timeline">Timeline</button></div></div>
    <div data-body></div></div></div>`);
  el.querySelectorAll("[data-v]").forEach(b => { b.setAttribute("aria-pressed", b.dataset.v === jstate.view); b.onclick = () => { jstate.view = b.dataset.v; app.renderTab("journal", true); }; });
  const body = el.querySelector("[data-body]");
  body.append(jstate.view === "entries" ? entries() : timeline());
  return { el };
}

function entries() {
  const S = app.S, hr = new Date().getHours(), kind = hr < 15 ? "morning" : "evening";
  const doneToday = S.journal.find(j => j.type === kind && dayKey(j.at) === dayKey(Date.now()));
  const el = h(`<div class="pad"></div>`);
  const T = JOURNAL_TYPES[kind];
  const hero = h(`<button class="atmo jcard-hero" style="width:100%;color:inherit;margin-top:18px"><div class="badge" style="margin-bottom:14px">${icon(JICON[kind])}</div><span class="small" style="color:var(--coral);font-weight:600" data-k></span><h2 class="h2" style="margin:8px 0 16px;max-width:17ch"></h2><span class="inline-in"><span></span><span class="iconbtn">${icon("next")}</span></span>${scene(T.scene)}</button>`);
  hero.querySelector("[data-k]").textContent = doneToday ? T.label + " complete" : T.label;
  hero.querySelector("h2").textContent = doneToday ? (doneToday.title || doneToday.body.slice(0, 60)) : T.prompts[0];
  hero.querySelector(".inline-in span").textContent = doneToday ? "Open your entry" : `Write your ${kind} entry…`;
  hero.onclick = () => open("editor", doneToday ? { id: doneToday.id } : { type: kind });
  el.append(hero);
  el.append(h(`<div class="sect"><h3>Ways to write</h3></div>`));
  const types = h(`<div class="jtypes"></div>`);
  Object.entries(JOURNAL_TYPES).forEach(([k, t]) => { const b = h(`<button class="jtype">${scene(t.scene)}<span class="badge sm" style="margin-bottom:auto">${icon(JICON[k])}</span><b></b><span class="tiny" style="color:#cfcfd6;margin-top:4px"></span></button>`); b.querySelector("b").textContent = t.label; b.querySelector(".tiny").textContent = t.prompts[0]; b.onclick = () => open("editor", { type: k }); types.append(b); });
  el.append(types);

  el.append(h(`<div class="sect"><h3>Your entries</h3><span class="tiny">${S.journal.length} saved</span></div>`));
  const search = h(`<label class="search">${icon("search")}<input id="j-search" placeholder="Search your entries" autocomplete="off"><span class="sr">Search</span></label>`);
  const inp = search.querySelector("input"); inp.value = jstate.q;
  el.append(search);
  const filt = h(`<div class="chips" style="margin:12px 0 16px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none"></div>`);
  [["all", "All"], ...Object.entries(JOURNAL_TYPES).map(([k, t]) => [k, t.label.replace(" reflection", "").replace(" journal", "")])].forEach(([k, l]) => { const b = h(`<button class="chip sm" style="flex:none" aria-pressed="${jstate.type === k}"></button>`); b.textContent = l; b.onclick = () => { jstate.type = k; list(); filt.querySelectorAll(".chip").forEach(x => x.setAttribute("aria-pressed", x === b)); }; filt.append(b); });
  el.append(filt);
  const L = h(`<div></div>`); el.append(L);
  function list() {
    const q = jstate.q.toLowerCase();
    const items = S.journal.filter(j => (jstate.type === "all" || j.type === jstate.type) && (!q || (j.title + " " + j.body).toLowerCase().includes(q))).sort((a, b) => b.at - a.at);
    L.innerHTML = "";
    if (!S.journal.length) { L.append(h(`<div class="card center" style="padding:30px 20px">${ner("read", 84)}<h3 class="h3" style="margin-top:10px">Your first entry will live here.</h3><p class="small" style="margin:8px 0 0">Entries stay with you. Nobody else reads them.</p></div>`)); return; }
    if (!items.length) { L.append(h(`<p class="small center" style="padding:20px 0">No entries match that search.</p>`)); return; }
    items.forEach(j => {
      const b = h(`<button class="entry"><div class="meta">${icon(JICON[j.type])}<span class="k"></span><span style="margin-left:auto"></span></div><div class="tt"></div><div class="tx"></div></button>`);
      b.querySelector(".k").textContent = JOURNAL_TYPES[j.type]?.label || "Entry";
      b.querySelector(".meta span:last-child").textContent = relDay(j.at) + ", " + fmtTime(j.at);
      b.querySelector(".tt").textContent = j.title || ""; if (!j.title) b.querySelector(".tt").remove();
      b.querySelector(".tx").textContent = j.body;
      b.onclick = () => open("editor", { id: j.id });
      L.append(b);
    });
  }
  inp.oninput = () => { jstate.q = inp.value; list(); };
  list();
  return el;
}

// Timeline: everything in one chronological feed, or as a calendar
function events(S = app.S) {
  const ev = [];
  S.checkins.forEach(c => { const e = emotion(c.emotion); ev.push({ k: "checkin", at: c.at, id: c.id, title: "Check-in", sub: `${INTENSITY[c.intensity]} ${e.label.toLowerCase()}${c.triggers?.length ? " · " + c.triggers.join(", ") : ""}`, emo: e }); });
  S.journal.forEach(j => ev.push({ k: j.type === "prayer" ? "prayer" : "journal", at: j.at, id: j.id, title: JOURNAL_TYPES[j.type]?.label || "Entry", sub: j.title || j.body, type: j.type }));
  S.sessions.forEach(x => ev.push({ k: "pause", at: x.at, id: x.id, title: x.kind === "reset" ? "60-second reset" : x.kind === "safe" ? (x.done ? "Safe Mode completed" : "Safe Mode ended early") : x.done ? "Pause completed" : "Pause ended early", sub: `${Math.max(1, Math.round(x.secs / 60))} min${x.kind !== "safe" && x.modes?.length ? " · " + x.modes.join(", ") : x.kind === "safe" ? " · only calls and texts" : ""}` }));
  S.prayers.forEach(p => ev.push({ k: "prayer", at: p.at, id: p.id, title: "Prayer", sub: p.label }));
  Object.entries(S.ach).forEach(([id, at]) => { const a = ACHIEVEMENTS.find(x => x.id === id); if (a) ev.push({ k: "milestone", at, id, title: a.label, sub: a.line }); });
  S.setbacks.forEach(s => ev.push({ k: "setback", at: s.at, id: s.id, title: "A fresh start", sub: s.restarted ? "You chose to begin again" : "You noted a hard moment" }));
  S.wins.forEach(w => ev.push({ k: "win", at: w.at, id: w.id, title: "Small victory", sub: w.text }));
  return ev.sort((a, b) => b.at - a.at);
}
const FIL = [["all", "All"], ["checkin", "Check-ins"], ["journal", "Journals"], ["pause", "Pauses"], ["prayer", "Prayer"], ["milestone", "Milestones"]];
const match = (e, f) => f === "all" || e.k === f || (f === "milestone" && (e.k === "win"));
const COLOR = { pause: "#5E78F3", journal: "#FF9670", prayer: "#F3C77A", milestone: "#C99DFC", checkin: "#8FE3C4", setback: "#E59AAE", win: "#C99DFC" };

function avatar(e) {
  if (e.k === "checkin") return `<span class="av" style="background:${e.emo.bg}">${character(e.emo)}</span>`;
  const ic = { journal: JICON[e.type] || "journal", prayer: "pray", pause: "timer", milestone: "sparkle", setback: "sun", win: "sparkle" }[e.k];
  return `<span class="av" style="color:${COLOR[e.k]};box-shadow:inset 0 0 0 1px ${COLOR[e.k]}44">${icon(ic)}</span>`;
}
function itemEl(e) {
  const b = h(`<button class="tl-item">${avatar(e)}<span class="tx"><b></b><span></span></span><span class="tm"></span></button>`);
  b.querySelector("b").textContent = e.title; b.querySelector(".tx span").textContent = e.sub; b.querySelector(".tm").textContent = fmtTime(e.at);
  b.onclick = () => detail(e);
  return b;
}

function timeline() {
  const S = app.S, all = events(), el = h(`<div class="pad"></div>`);
  const bar = h(`<div class="row" style="margin-top:14px"><div class="seg" style="flex:1" role="group" aria-label="Filter"></div><button class="iconbtn" data-cal aria-label="${jstate.mode === "feed" ? "Calendar view" : "List view"}">${icon(jstate.mode === "feed" ? "calendar" : "list")}</button></div>`);
  FIL.forEach(([k, l]) => { const b = h(`<button aria-pressed="${jstate.tl === k}"></button>`); b.textContent = l; b.onclick = () => { jstate.tl = k; app.renderTab("journal", true); }; bar.querySelector(".seg").append(b); });
  bar.querySelector("[data-cal]").onclick = () => { jstate.mode = jstate.mode === "feed" ? "cal" : "feed"; app.renderTab("journal", true); };
  el.append(bar);
  const evs = all.filter(e => match(e, jstate.tl));
  if (!all.length) { el.append(h(`<div class="center" style="padding:50px 10px">${ner("rest", 90)}<h3 class="h3" style="margin-top:12px">A quiet beginning.</h3><p class="small" style="margin-top:8px">Check-ins, journals and pauses will gather here as your story grows.</p></div>`)); return el; }
  if (jstate.mode === "feed") {
    if (!evs.length) { el.append(h(`<p class="small center" style="padding:40px 0">Nothing here yet for this filter.</p>`)); return el; }
    let day = "";
    evs.forEach(e => { const k = dayKey(e.at); if (k !== day) { day = k; const d = h(`<div class="tl-day"></div>`); d.textContent = relDay(e.at) === "Today" ? "Today · " + fmtDate(e.at) : relDay(e.at) === "Yesterday" ? "Yesterday · " + fmtDate(e.at) : fmtDate(e.at); el.append(d); } el.append(itemEl(e)); });
    return el;
  }
  // Calendar
  const m0 = jstate.month ?? startOfDay(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const md = new Date(m0), y = md.getFullYear(), mo = md.getMonth(), first = new Date(y, mo, 1).getDay(), dim = new Date(y, mo + 1, 0).getDate();
  const head = h(`<div class="row between" style="margin:20px 0 10px"><button class="iconbtn clear" data-p aria-label="Previous month">${icon("back")}</button><button class="h3" data-pick style="min-height:44px"></button><button class="iconbtn clear" data-n aria-label="Next month">${icon("next")}</button></div>`);
  head.querySelector("[data-pick]").textContent = md.toLocaleDateString([], { month: "long", year: "numeric" });
  head.querySelector("[data-p]").onclick = () => { jstate.month = new Date(y, mo - 1, 1).getTime(); app.renderTab("journal", true); };
  head.querySelector("[data-n]").onclick = () => { jstate.month = new Date(y, mo + 1, 1).getTime(); app.renderTab("journal", true); };
  head.querySelector("[data-pick]").onclick = () => pickDate(jstate.sel || Date.now());
  el.append(head);
  const byDay = {}; evs.forEach(e => (byDay[dayKey(e.at)] ||= []).push(e));
  const cal = h(`<div class="cal">${["S", "M", "T", "W", "T", "F", "S"].map(d => `<b>${d}</b>`).join("")}${"<span></span>".repeat(first)}</div>`);
  for (let d = 1; d <= dim; d++) {
    const t = new Date(y, mo, d).getTime(), k = dayKey(t), list = byDay[k] || [];
    const b = h(`<button aria-label="${fmtLong(t)}, ${list.length} items"><span>${d}</span><span class="ds">${[...new Set(list.map(e => e.k))].slice(0, 3).map(kk => `<i style="background:${COLOR[kk]}"></i>`).join("")}</span></button>`);
    if (list.length) b.classList.add("has");
    if (k === dayKey(Date.now())) b.classList.add("today");
    if (jstate.sel && k === dayKey(jstate.sel)) b.classList.add("sel");
    b.onclick = () => { jstate.sel = t; app.renderTab("journal", true); };
    cal.append(b);
  }
  el.append(cal);
  const sel = jstate.sel && dayKey(jstate.sel).startsWith(`${y}-${String(mo + 1).padStart(2, "0")}`) ? jstate.sel : null;
  if (sel) {
    const d = h(`<div class="tl-day"></div>`); d.textContent = fmtLong(sel); el.append(d);
    const list = byDay[dayKey(sel)] || [];
    if (!list.length) el.append(h(`<p class="small">Nothing recorded this day. That's fine.</p>`));
    list.forEach(e => el.append(itemEl(e)));
  } else el.append(h(`<p class="tiny center" style="margin-top:18px">Tap a day to see what happened.</p>`));
  return el;
}

function pickDate(initial) {
  sheet({
    title: "Pick your date", html: `<div data-w></div><button class="btn block" data-s>Save</button><div class="center"><button class="link" data-c>Close</button></div>`,
    mount: (s, cl) => {
      const w = wheelDate(initial); s.querySelector("[data-w]").append(w);
      s.querySelector("[data-s]").onclick = () => { const t = w.value(); jstate.sel = t; jstate.month = new Date(new Date(t).getFullYear(), new Date(t).getMonth(), 1).getTime(); cl(); app.renderTab("journal", true); };
      s.querySelector("[data-c]").onclick = cl;
    }
  });
}

function detail(e) {
  const S = app.S;
  if (e.k === "journal" || (e.k === "prayer" && S.journal.some(j => j.id === e.id))) return open("editor", { id: e.id });
  const coll = { checkin: "checkins", pause: "sessions", prayer: "prayers", win: "wins", setback: "setbacks" }[e.k];
  sheet({
    title: e.title, html: `${e.k === "checkin" ? `<div style="width:110px;margin:0 auto">${character(e.emo)}</div>` : ""}<p class="lede center" data-s></p><p class="tiny center" data-t style="margin-top:6px"></p>
      <div class="stack" style="margin-top:22px">${coll ? `<button class="btn soft block" data-d>${icon("trash")} Delete</button>` : ""}<button class="link" data-c>Close</button></div>`,
    mount: (s, cl) => {
      s.querySelector("[data-s]").textContent = e.sub; s.querySelector("[data-t]").textContent = fmtLong(e.at) + ", " + fmtTime(e.at);
      s.querySelector("[data-c]").onclick = cl;
      s.querySelector("[data-d]")?.addEventListener("click", () => { cl(); confirmSheet({ title: "Delete this?", text: "It will be removed from your timeline and insights.", yes: "Delete", danger: true, onYes: () => { S[coll] = S[coll].filter(x => x.id !== e.id); save(); toast("Deleted"); app.renderTab("journal", true); } }); });
    }
  });
}

// ---------- editor ----------
export function editor({ type = "open", id } = {}) {
  const S = app.S;
  const existing = id ? S.journal.find(j => j.id === id) : null;
  if (existing) type = existing.type;
  const T = JOURNAL_TYPES[type] || JOURNAL_TYPES.open;
  const draft = !existing && S.draft && S.draft.type === type ? S.draft : null;
  const el = h(`<section class="view editor" aria-label="${T.label}">
    <div class="hero">${scene(T.scene)}</div>
    <div class="top"><button class="iconbtn" data-x aria-label="Close">${icon("back")}</button>${existing ? `<button class="pill" data-del>${icon("trash")}<span>Delete</span></button>` : ""}</div>
    <div class="scroll pad" style="padding-top:60px">
      <span class="kind">${icon(JICON[type])}<span></span></span>
      <input class="ttl" id="ed-title" placeholder="" maxlength="80" aria-label="Title">
      <div class="small" data-d></div>
      <div class="prompts" data-p></div>
      <textarea class="area" id="ed-body" placeholder="Start typing or pick a prompt above…" aria-label="Entry"></textarea>
    </div>
    <div class="foot"><span class="tiny" style="flex:1" data-cnt></span><button class="btn" data-s>Save entry</button></div></section>`);
  el.querySelector(".kind span").textContent = T.label;
  const ti = el.querySelector("#ed-title"), bo = el.querySelector("#ed-body");
  ti.placeholder = T.prompts[0];
  ti.value = existing?.title ?? draft?.title ?? ""; bo.value = existing?.body ?? draft?.body ?? "";
  el.querySelector("[data-d]").textContent = existing ? fmtLong(existing.at) + ", " + fmtTime(existing.at) + (existing.edited ? " · edited" : "") : "Today, " + fmtTime(Date.now());
  T.prompts.forEach(p => { const b = h(`<button></button>`); b.textContent = p; b.onclick = () => { if (!ti.value) ti.value = p; else bo.value += (bo.value ? "\n\n" : "") + p + "\n"; bo.focus(); upd(); }; el.querySelector("[data-p]").append(b); });
  const upd = () => { const n = bo.value.trim() ? bo.value.trim().split(/\s+/).length : 0; el.querySelector("[data-cnt]").textContent = n ? n + " words" : "Private to you"; el.querySelector("[data-s]").disabled = !bo.value.trim(); if (!existing) S.draft = { type, title: ti.value, body: bo.value }; };
  ti.oninput = upd; bo.oninput = upd; upd();
  const scr = { el };
  el.querySelector("[data-x]").onclick = () => close(scr);
  el.querySelector("[data-del]")?.addEventListener("click", () => confirmSheet({ title: "Delete this entry?", text: "This can't be undone.", yes: "Delete entry", danger: true, onYes: () => { S.journal = S.journal.filter(j => j.id !== id); save(); close(scr); toast("Entry deleted"); app.renderTab(app.tabName, true); } }));
  el.querySelector("[data-s]").onclick = () => {
    const body = bo.value.trim(); if (!body) return;
    if (existing) { existing.title = ti.value.trim(); existing.body = body; existing.edited = Date.now(); }
    else { S.journal.push({ id: uid(), at: Date.now(), type, title: ti.value.trim(), body }); S.draft = null; }
    checkAchievements(); save(); haptic(12);
    close(scr, { instant: true });
    if (existing) { toast("Entry updated"); app.renderTab(app.tabName, true); }
    else open("jdone", { type });
  };
  return scr;
}

// Completion after saving
export function jdone({ type }) {
  const S = app.S, T = JOURNAL_TYPES[type], days = new Set(S.journal.map(j => dayKey(j.at)));
  const mon = startOfDay(Date.now()) - ((new Date().getDay() + 6) % 7) * DAY;
  const el = h(`<section class="view" aria-label="Entry saved"><div class="scroll pad center" style="padding-top:calc(60px + var(--safe-t))">
    <div style="position:relative;width:220px;height:220px;margin:0 auto;border-radius:50%;overflow:hidden;box-shadow:0 0 60px rgba(201,157,252,.2),inset 0 0 0 1px var(--line2)">${scene(T.scene)}<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:radial-gradient(circle,rgba(9,10,10,.2),rgba(9,10,10,.55))"><span class="badge lav jd-ic">${icon(JICON[type])}</span><b style="font:400 22px/1.15 var(--serif);max-width:12ch"></b></div></div>
    <p class="small" style="margin:26px 0 14px">You've written on ${days.size} day${days.size === 1 ? "" : "s"}</p>
    <div class="weekdots" data-w></div>
    <div class="card" style="margin-top:34px;padding:26px 22px"><span class="badge sm lav" style="margin:0 auto 12px">${icon("edit")}</span><h3 class="h3">Need more space?</h3><p class="small" style="margin:8px 0 18px">If there's more on your heart, the open journal is a blank page.</p><button class="btn" data-o>Try open journal</button></div>
    <button class="link" data-h style="margin:20px 0 30px">Return to home</button></div></section>`);
  el.querySelector("b").textContent = T.label + " saved";
  ["M", "T", "W", "T", "F", "S", "S"].forEach((d, i) => { const t = mon + i * DAY, on = days.has(dayKey(t)); el.querySelector("[data-w]").append(h(`<div><i class="${on ? "on" : ""} ${dayKey(t) === dayKey(Date.now()) && !on ? "today" : ""}">${on ? icon("check") : ""}</i>${d}</div>`)); });
  const scr = { el };
  el.querySelector("[data-o]").onclick = () => { close(scr, { instant: true }); open("editor", { type: "open" }); };
  el.querySelector("[data-h]").onclick = () => { close(scr); tab("home"); };
  return scr;
}
