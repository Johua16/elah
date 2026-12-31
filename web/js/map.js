// Freedom Map: honest progress and patterns, derived only from what was recorded.
import { app, h, esc, save, open, close, haptic, toast, goalDays, longest, alignedDays, showUpStreak, completedPauses, nextMilestone, difficultMoments, emotion, dayKey, startOfDay, hourLabel, activeDays, wireBack, DAY, fmtDate } from "./core.js";
import { icon, ner, daySymbol } from "./art.js";
import { ringViz } from "./widgets.js";
import { Orb } from "./orb.js";
import { whatHelps, feelingsBefore, riskWindow } from "./insights.js";
import { ACHIEVEMENTS, MILESTONES, VERSES } from "./data.js";

let range = "week";
const SPAN = { week: 7 * DAY, month: 30 * DAY, all: Infinity };
const MODE_NAMES = { breathe: "Stillness (breathing)", word: "Truth (Scripture)", pray: "Strength (prayer)", plan: "Action (your plan)", connect: "Connection (reaching out)", quiet: "Quiet mode", safe: "Safe Mode" };

function segbar(n, max, color) { const k = Math.max(n ? 1 : 0, Math.round(n / Math.max(1, max) * 5)); return `<div class="segbar">${[0, 1, 2, 3, 4].map(i => `<i style="${i < k ? `background:${color}` : ""}"></i>`).join("")}</div>`; }
function count(arr) { const m = {}; arr.forEach(x => m[x] = (m[x] || 0) + 1); return Object.entries(m).sort((a, b) => b[1] - a[1]); }

export function mapTab() {
  const S = app.S, since = range === "all" ? 0 : Date.now() - SPAN[range], prev = range === "all" ? 0 : since - SPAN[range];
  const inR = t => t >= since;
  const sess = S.sessions.filter(x => inR(x.at)), pauses = sess.filter(x => x.done && x.kind !== "reset");
  const prevP = range === "all" ? null : S.sessions.filter(x => x.done && x.kind !== "reset" && x.at >= prev && x.at < since).length;
  const cks = S.checkins.filter(c => inR(c.at)), jr = S.journal.filter(j => inR(j.at));
  const mins = Math.round(sess.reduce((a, x) => a + (x.secs || 0), 0) / 60 + jr.length * 4);
  const moments = difficultMoments(S, since);
  const d = goalDays();

  const el = h(`<div class="view"><div class="scroll tabpage">
    <div class="top" style="padding-left:22px;padding-right:22px"><h1 class="h1">Freedom Map</h1><span class="row" style="gap:8px"><button class="pill" data-week>${icon("calendar")}<span>Your week</span></button><button class="pill" data-streak>${icon("sparkle")}<span>Milestones</span></button></span></div>
    <div class="pad"><div class="seg" role="group" aria-label="Time range"><button data-r="week">This week</button><button data-r="month">30 days</button><button data-r="all">All time</button></div></div>
    <div data-ring style="margin-top:14px"></div><div class="center" data-delta style="margin-top:16px"></div>
    <div class="pad"><div class="statrow" style="margin-top:26px"><div><span class="num">${pauses.length}</span><span class="label">Pauses completed</span></div><div><span class="num">${mins}</span><span class="label">Minutes of reflection</span></div><div><span class="num">${cks.length}</span><span class="label">Check-ins</span></div></div>
    <div data-body></div></div></div></div>`);
  el.querySelectorAll("[data-r]").forEach(b => { b.setAttribute("aria-pressed", b.dataset.r === range); b.onclick = () => { range = b.dataset.r; app.renderTab("map", true); }; });
  el.querySelector("[data-streak]").onclick = () => open("streak");
  el.querySelector("[data-week]").onclick = () => open("week");
  el.querySelector("[data-ring]").append(S.prefs.hideStreak
    ? ringViz({ value: pauses.length, max: Math.max(5, pauses.length + 2), label: "Pauses completed", sub: range === "week" ? "This week" : range === "month" ? "Last 30 days" : "All time" })
    : ringViz({ value: d, max: nextMilestone(d), label: "Days aligned", sub: `Next milestone: ${nextMilestone(d)} days` }));
  if (prevP != null && (pauses.length || prevP)) {
    const diff = pauses.length - prevP;
    el.querySelector("[data-delta]").append(h(`<span class="tag ${diff >= 0 ? "up" : ""}">${diff >= 0 ? "↑" : "↓"} ${Math.abs(diff)} pause${Math.abs(diff) === 1 ? "" : "s"} vs. the ${range === "week" ? "week" : "30 days"} before</span>`));
  }
  const B = el.querySelector("[data-body]");
  const sect = (t, sub = "") => { const s = h(`<div class="sect"><h3></h3><span class="tiny"></span></div>`); s.querySelector("h3").textContent = t; s.querySelector(".tiny").textContent = sub; B.append(s); };

  // Insights in plain language
  sect("What your records show");
  const ins = [];
  if (moments.length >= 5) {
    const hc = Array(24).fill(0); moments.forEach(t => hc[new Date(t).getHours()]++);
    let best = 0, bh = 0; for (let i = 0; i < 24; i++) { const v = hc[i] + hc[(i + 1) % 24]; if (v > best) { best = v; bh = i; } }
    if (best / moments.length >= .3) ins.push([`${best} of your ${moments.length} recorded difficult moments happened between ${hourLabel(bh)} and ${hourLabel((bh + 2) % 24)}.`, bh >= 20 || bh <= 3 ? ["Schedule a quiet period before bed", () => open("nightguard")] : null]);
    const dc = Array(7).fill(0); moments.forEach(t => dc[new Date(t).getDay()]++);
    const md = dc.indexOf(Math.max(...dc)); if (moments.length >= 7 && dc[md] / moments.length >= .28) ins.push([`${new Date(2024, 0, 7 + md).toLocaleDateString([], { weekday: "long" })}s have been harder than other days: ${dc[md]} of ${moments.length} difficult moments.`, null]);
  }
  const trig = count([...cks.flatMap(c => c.triggers || []), ...S.setbacks.filter(s => inR(s.at) && s.trigger).map(s => s.trigger)]);
  const withT = cks.filter(c => c.triggers?.length).length;
  if (trig.length && trig[0][1] >= 3) ins.push([`${trig[0][0]} came up in ${trig[0][1]} of your ${withT} check-ins where you named a trigger.`, null]);
  const good = pauses.filter(x => x.outcome === "passed" || x.outcome === "control");
  const modeC = count(good.flatMap(x => x.modes || []));
  if (modeC.length && modeC[0][1] >= 2) ins.push([`${MODE_NAMES[modeC[0][0]] || modeC[0][0]} was part of ${modeC[0][1]} of the ${good.length} pauses where you said the urge passed or you felt more in control.`, null]);
  const fb = feelingsBefore(S);
  if (fb) ins.push([`Feeling ${fb.label} came before an urge ${fb.count} times. When you notice it, that's a good moment for a check-in or a call.`, ["Check in now", () => open("checkin")]]);
  const rw = riskWindow(S);
  if (rw && !(S.protect.night && rw.hours.every(x => S.protect.nightHours.includes(x)))) ins.push([`Night Guard doesn't cover ${rw.range} yet, your hardest stretch.`, ["Let Night Guard follow my patterns", () => open("nightguard")]]);
  if (!ins.length) B.append(h(`<div class="card center" style="padding:26px 20px">${ner("think", 72)}<p class="h3" style="margin-top:8px">Not enough yet to see patterns.</p><p class="small" style="margin:8px 0 0">After a few check-ins and pauses, insights will appear here, based only on what you record.</p></div>`));
  ins.forEach(([t, act]) => { const c = h(`<div class="insight" style="margin-bottom:10px"><p></p></div>`); c.querySelector("p").textContent = t; if (act) { const b = h(`<button class="link" style="padding:0;margin-top:8px;color:var(--lav)"></button>`); b.textContent = act[0] + " ›"; b.onclick = act[1]; c.append(b); } B.append(c); });
  B.append(h(`<details style="margin-top:10px"><summary class="tiny" style="cursor:pointer;min-height:32px">How these insights work</summary><p class="small" style="margin-top:8px">Elah counts what you record: pauses, check-ins (tempted or strong feelings), and setbacks you note. It only shows a pattern when there's enough data, and it can't tell you why something happens. Patterns show what tends to happen together, not what causes it.</p></details>`));

  // 24-hour radial distribution
  sect("Your 24 hours", moments.length ? `${moments.length} difficult moments` : "");
  const hc = Array(24).fill(0); moments.forEach(t => hc[new Date(t).getHours()]++);
  const mx = Math.max(1, ...hc);
  let wedges = "";
  for (let i = 0; i < 24; i++) {
    const a0 = i / 24 * Math.PI * 2 - Math.PI / 2 + .03, a1 = (i + 1) / 24 * Math.PI * 2 - Math.PI / 2 - .03, r0 = 52, r1 = 52 + 46 * (hc[i] / mx) + 3;
    const p = (r, a) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
    const night = i >= 21 || i < 5, c = night ? "#C99DFC" : i < 12 ? "#FF9670" : i < 17 ? "#A9C4FF" : "#E59AAE";
    wedges += `<path d="M${p(r1, a0)}A${r1} ${r1} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 0 0 ${p(r0, a0)}Z" fill="${hc[i] ? c : "rgba(255,255,255,.06)"}" opacity="${hc[i] ? .45 + .55 * hc[i] / mx : 1}"><title>${hourLabel(i)}: ${hc[i]}</title></path>`;
  }
  const peak = hc.indexOf(Math.max(...hc));
  const rad = h(`<div class="radial24"><svg viewBox="-110 -110 220 220" role="img" aria-label="Difficult moments by hour of day">${wedges}${[0, 6, 12, 18].map(hh => { const a = hh / 24 * Math.PI * 2 - Math.PI / 2; return `<text x="${(Math.cos(a) * 40).toFixed(1)}" y="${(Math.sin(a) * 40 + 3).toFixed(1)}" text-anchor="middle" font-size="8" fill="#94949F" font-family="Manrope">${["12a", "6a", "12p", "6p"][hh / 6]}</text>`; }).join("")}</svg><div class="mid"><div class="num" style="font-size:24px">${moments.length ? hourLabel(peak) : "—"}</div><div class="tiny">${moments.length ? "most common hour" : "no records yet"}</div></div></div>`);
  B.append(rad);

  // Patterns
  sect("Your patterns");
  const pat = h(`<div class="card" style="padding:6px 18px"></div>`);
  const tmax = trig[0]?.[1] || 1;
  if (!trig.length) pat.append(h(`<p class="small" style="padding:14px 0;margin:0">Name a trigger during a check-in to see it here.</p>`));
  trig.slice(0, 5).forEach(([t, n], i) => { const r = h(`<div class="influ"><div class="hd"><b style="font-weight:500"></b><span class="n">${n}</span><span class="tg" style="color:${i ? "var(--ink3)" : "var(--coral)"}">${i ? "" : "Most recorded"}</span></div>${segbar(n, tmax, i ? "#5E78F3" : "#FF9670")}</div>`); r.querySelector("b").textContent = t; pat.append(r); });
  B.append(pat);
  const emo = count(cks.map(c => c.emotion));
  if (emo.length) {
    const ec = h(`<div class="card" style="padding:16px 18px;margin-top:10px"><p class="label" style="margin:0 0 10px">Feelings you've named</p></div>`);
    emo.slice(0, 5).forEach(([id, n]) => { const e = emotion(id); ec.append(h(`<div class="row" style="gap:10px;margin:8px 0"><i class="dot" style="background:${e.bg};width:10px;height:10px"></i><span style="width:96px;font-size:14px">${e.label}</span><span style="flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.06);overflow:hidden"><span style="display:block;height:100%;width:${n / emo[0][1] * 100}%;background:${e.bg}"></span></span><span class="tiny" style="width:20px;text-align:right">${n}</span></div>`)); });
    B.append(ec);
  }
  if (moments.length) {
    const dc = Array(7).fill(0); moments.forEach(t => dc[new Date(t).getDay()]++); const dm = Math.max(1, ...dc);
    const wk = h(`<div class="card" style="padding:16px 18px;margin-top:10px"><p class="label" style="margin:0 0 14px">Days of the week</p><div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;align-items:end;height:110px"></div></div>`);
    ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].forEach((n, i) => wk.lastElementChild.append(h(`<div style="display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end"><span style="width:100%;max-width:22px;border-radius:6px;height:${Math.max(4, dc[i] / dm * 80)}px;background:${dc[i] === dm ? "var(--lav)" : "rgba(255,255,255,.12)"}"></span><span class="tiny" style="font-size:11.5px">${n[0]}</span></div>`)));
    B.append(wk);
  }

  // What helps
  sect("What helps you");
  const helps = count([...pauses.flatMap(x => (x.modes || []).map(m => MODE_NAMES[m] || m)), ...pauses.flatMap(x => x.did || [])]);
  const hp = h(`<div class="card" style="padding:6px 18px"></div>`);
  const ranked = whatHelps(S);
  if (ranked.length) {
    ranked.slice(0, 5).forEach((t, i) => { const r = h(`<div class="influ"><div class="hd"><b style="font-weight:500"></b><span class="n">${t.good}/${t.uses}</span><span class="tg" style="color:${i ? "var(--ink3)" : "var(--lav)"}">${i ? "" : "Helps you most"}</span></div>${segbar(t.good, t.uses, "#C99DFC")}</div>`); r.querySelector("b").textContent = t.label; hp.append(r); });
    hp.append(h(`<p class="tiny" style="margin:4px 0 12px">How many times the urge passed, or you felt more in control, when you used it. Elah suggests these first in a pause.</p>`));
    B.append(hp);
  } else if (!helps.length) hp.append(h(`<p class="small" style="padding:14px 0;margin:0">After you finish a pause, the practices you used will show up here. You chose: ${esc(S.profile.grounding.join(", ") || "nothing yet")}.</p>`));
  if (!ranked.length) helps.slice(0, 5).forEach(([t, n]) => { const r = h(`<div class="influ"><div class="hd"><b style="font-weight:500"></b><span class="n">${n}</span></div>${segbar(n, helps[0][1], "#C99DFC")}</div>`); r.querySelector("b").textContent = t; hp.append(r); });
  if (!ranked.length) B.append(hp);

  // Progress
  sect("Your progress");
  B.append(h(`<div class="statrow" style="border-radius:20px;border:1px solid var(--line)">${S.prefs.hideStreak ? "" : `<div><span class="num" style="font-size:34px">${d}</span><span class="label">Current days aligned</span></div><div><span class="num" style="font-size:34px">${longest()}</span><span class="label">Longest stretch</span></div>`}<div><span class="num" style="font-size:34px">${alignedDays()}</span><span class="label">Total days aligned</span></div></div>`));
  B.append(h(`<div class="statrow" style="margin-top:10px;border-radius:20px;border:1px solid var(--line)"><div><span class="num" style="font-size:34px">${completedPauses()}</span><span class="label">Successful pauses</span></div><div><span class="num" style="font-size:34px">${showUpStreak()}</span><span class="label">Days showing up</span></div><div><span class="num" style="font-size:34px">${S.wins.length}</span><span class="label">Small victories</span></div></div>`));
  B.append(h(`<p class="tiny" style="margin-top:10px">Days aligned count days without a recorded setback. A missed check-in never counts against you.</p>`));

  // Heatmap: last 12 weeks of showing up
  sect("Showing up", "Last 12 weeks");
  const act = activeDays(), heat = h(`<div class="heat"></div>`), today = startOfDay(Date.now()), startH = today - (83 + ((new Date().getDay() + 6) % 7) - 6) * DAY;
  ["M", "T", "W", "T", "F", "S", "S"].forEach(x => heat.append(h(`<b>${x}</b>`)));
  const mon0 = today - ((new Date().getDay() + 6) % 7) * DAY - 11 * 7 * DAY;
  for (let i = 0; i < 84; i++) { const t = mon0 + i * DAY, on = act.has(dayKey(t)), bad = S.setbacks.some(s => dayKey(s.at) === dayKey(t)); const c = h(`<i title="${fmtDate(t)}"></i>`); if (t > today) c.style.opacity = .25; else if (on) c.style.background = bad ? "rgba(229,154,174,.55)" : "rgba(201,157,252,.75)"; heat.append(c); }
  B.append(heat);

  // Victories
  if (S.wins.length) {
    sect("Small victories");
    S.wins.slice(-5).reverse().forEach(w => { const c = h(`<div class="card" style="margin-bottom:8px;padding:16px 18px"><p style="margin:0;font:400 18px/1.35 var(--serif)"></p><p class="tiny" style="margin:6px 0 0"></p></div>`); c.querySelector("p").textContent = w.text; c.querySelector(".tiny").textContent = fmtDate(w.at); B.append(c); });
  }
  return { el };
}

// Eclipse streak screen
export function streak() {
  const S = app.S, d = goalDays(), act = activeDays();
  const mon = startOfDay(Date.now()) - ((new Date().getDay() + 6) % 7) * DAY;
  const el = h(`<section class="view" aria-label="Milestones"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Milestones</span><span style="width:44px"></span></div>
    <div class="scroll"><div class="orbwrap" style="width:min(88vw,340px);aspect-ratio:1"><canvas></canvas><div class="core" style="inset:0"><div class="num" style="font-size:88px">${S.prefs.hideStreak ? showUpStreak() : d}</div><div class="small" style="margin-top:8px">${S.prefs.hideStreak ? "days showing up" : "days aligned"}</div></div></div>
    <div class="weekdots" data-w style="margin-top:6px"></div>
    <p class="tiny center" style="margin:14px 24px 0">Lights mark days you showed up: a check-in, a journal or a pause.</p>
    <div class="pad"><div class="statrow" style="margin-top:22px"><div><span class="num">${showUpStreak()}</span><span class="label">Days showing up</span></div><div><span class="num">${longest()}</span><span class="label">Longest stretch</span></div><div><span class="num">${completedPauses()}</span><span class="label">Pauses</span></div></div>
    <div class="sect"><h3>Achievements</h3><span class="tiny">${Object.keys(S.ach).length} of ${ACHIEVEMENTS.length}</span></div><div class="ach" data-a></div>
    <div class="sect"><h3>Milestones</h3></div><div class="chips" data-m></div>
    <div class="setrow" style="margin-top:20px"><span class="tx"><b>Hide day counts</b><span>Keep the journey without the numbers</span></span><button class="switch" role="switch" aria-checked="${S.prefs.hideStreak}" data-hide aria-label="Hide day counts"></button></div>
    <div style="height:40px"></div></div></div></section>`);
  const orb = new Orb(el.querySelector("canvas"), { state: "milestone", scale: .3 });
  ["M", "T", "W", "T", "F", "S", "S"].forEach((x, i) => { const t = mon + i * DAY, on = act.has(dayKey(t)); el.querySelector("[data-w]").append(h(`<div><i class="${on ? "on" : ""}" style="${on ? "background:radial-gradient(circle,#FFE3C4,#FF9670);color:#2a1206" : ""}">${on ? icon("dot") : ""}</i>${x}</div>`)); });
  ACHIEVEMENTS.forEach(a => { const on = !!S.ach[a.id]; const c = h(`<div class="${on ? "on" : ""}"><div class="medal"><span>${on ? "✓" : ""}</span></div><span class="al"></span></div>`); c.querySelector(".al").textContent = a.label; c.title = a.line; el.querySelector("[data-a]").append(c); });
  MILESTONES.forEach(m => { const b = h(`<span class="chip sm" aria-pressed="${d >= m && !S.prefs.hideStreak}">${m} days</span>`); el.querySelector("[data-m]").append(b); });
  const scr = { el, destroy: () => orb.destroy() };
  wireBack(el, scr);
  el.querySelector("[data-hide]").onclick = e => { S.prefs.hideStreak = !S.prefs.hideStreak; e.currentTarget.setAttribute("aria-checked", S.prefs.hideStreak); save(); app.renderTab(app.tabName, true); };
  return scr;
}

// Cinematic milestone reveal
export function milestone({ days }) {
  const v = VERSES.find(x => x.id === "isa40-31");
  const el = h(`<section class="view milestone" aria-label="${days} day milestone"><div class="stage"><canvas></canvas><div class="core"><div class="num">${days}</div><div class="small" style="margin-top:6px">days aligned</div></div></div>
   <div class="pad center fade" style="animation-delay:1.8s"><h1 class="h2" style="margin-top:4px">${days >= 30 ? "A new rhythm is forming." : "Look how far you've come."}</h1><p class="lede" style="margin:12px auto 0;max-width:30ch"></p>
   <button class="btn" data-c style="margin-top:26px;min-width:200px">Continue</button></div></section>`);
  el.querySelector(".lede").textContent = `“${v.text.split(";")[0]}.” ${v.ref}`;
  const orb = new Orb(el.querySelector("canvas"), { state: "idle", scale: .3 });
  setTimeout(() => orb.set("milestone"), 300); setTimeout(() => orb.release(), 1400);
  haptic(25);
  const scr = { el, destroy: () => orb.destroy() };
  el.querySelector("[data-c]").onclick = () => close(scr);
  return scr;
}
