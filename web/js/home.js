// Home: one luminous focal point, one clear action, a calm column beneath.
import { app, h, esc, save, open, tab, haptic, sheet, toast, goalDays, partOfDay, verseOfDay, emotion, fmtTime, dayKey, completedPauses, showUpStreak, uid, checkAchievements, nextMilestone, DAY } from "./core.js";
import { Orb } from "./orb.js";
import { icon, scene, daySymbol, ner } from "./art.js";
import { INTENTIONS, MILESTONES } from "./data.js";
import { riskNow, weekly } from "./insights.js";
import { hourLabel } from "./core.js";

const HEAD = {
  morning: ["Good morning", "What do you need for today?"],
  afternoon: ["Good afternoon", "Take a moment for yourself."],
  evening: ["Good evening", "How are you feeling right now?"],
  night: ["It's late", "What do you need right now?"]
};
const CARDS = {
  morning: { sc: "dawn", ic: "sun", q: "Set an intention for today.", cta: "Choose one small commitment…", act: "intention" },
  afternoon: { sc: "day", ic: "breath", q: "Take a moment to reset.", cta: "Start a 60-second reset", act: "reset" },
  evening: { sc: "dusk", ic: "moon", q: "What challenged you today?", cta: "Write your evening reflection…", act: "evening" },
  night: { sc: "night", ic: "moon", q: "Create space for a peaceful night.", cta: "Pray a short night prayer", act: "night" }
};

export function home() {
  const S = app.S, P = S.profile, pod = partOfDay(), [g, q] = HEAD[pod], d = goalDays();
  const last = S.checkins[S.checkins.length - 1], today = dayKey(Date.now());
  const intent = S.intentions.find(x => x.day === today);
  const v = verseOfDay(), c = CARDS[pod];
  const el = h(`<div class="view"><div class="scroll tabpage">
    <div class="top">
      <button class="pill" data-streak aria-label="Your progress">${S.prefs.hideStreak ? icon("leaf") + "<span>Your journey</span>" : daySymbol(d) + `<span>Day ${d}</span>`}</button>
      <button class="iconbtn" data-you aria-label="Profile and settings">${icon("you")}</button>
    </div>
    <div class="home-head rise"><div class="hi"></div><h1 class="h1" style="font-size:36px"></h1></div>
    <button class="orbbtn" data-orb aria-label="I need support. Start a 30-minute pause."><canvas></canvas><span class="core"><span class="glass">Pause</span></span></button>
    <div class="status" data-status></div>
    <div class="quick" data-quick></div>
    <div class="pad" data-cards style="margin-top:26px"></div>
  </div></div>`);
  el.querySelector(".hi").textContent = P.name ? `${g}, ${P.name}.` : `${g}.`;
  el.querySelector("h1").textContent = q;

  const st = el.querySelector("[data-status]");
  if (last && Date.now() - last.at < DAY) {
    const e = emotion(last.emotion);
    st.innerHTML = `<div class="r1"><i class="dot" style="background:${e.bg}"></i><span></span></div><div class="tiny"></div>`;
    st.querySelector("span").textContent = "Feeling " + e.label.toLowerCase();
    st.querySelector(".tiny").textContent = fmtTime(last.at) + " · Tap the orb for a 30-minute pause";
  } else st.innerHTML = `<div class="r1" style="font-weight:500">Tap the orb for a 30-minute pause</div><div class="tiny">One tap. No questions first.</div>`;

  const quick = el.querySelector("[data-quick]");
  const qb = (label, ic, fn) => { const b = h(`<button class="pill">${icon(ic)}<span></span></button>`); b.querySelector("span").textContent = label; b.onclick = fn; quick.append(b); };
  { const b = h(`<button class="pill safe-pill" aria-label="Safe Mode: lock your phone except calls and texts">${icon("shield")}<span>Safe Mode</span></button>`); b.onclick = () => open("safe"); quick.append(b); }
  qb("Check in", "dot", () => open("checkin"));
  qb("60-second reset", "timer", () => open("reset"));
  if (S.prefs.companion) qb("Talk to Ner", "chat", () => open("chat"));

  const cards = el.querySelector("[data-cards]");
  const atmo = h(`<button class="atmo tap" style="width:100%;color:inherit"><div class="badge" style="margin-bottom:16px">${icon(c.ic)}</div><h2 class="h2" style="max-width:15ch;margin-bottom:20px"></h2><span class="inline-in"><span></span><span class="iconbtn">${icon("next")}</span></span>${scene(c.sc)}</button>`);
  atmo.querySelector("h2").textContent = intent && pod === "morning" ? "Today: " + intent.text : c.q;
  atmo.querySelector(".inline-in span").textContent = intent && pod === "morning" ? "Change today's intention" : c.cta;
  atmo.onclick = () => ({ intention: intentionSheet, reset: () => open("reset"), evening: () => open("editor", { type: "evening" }), night: () => open("prayer", { set: "night" }) })[c.act]();
  cards.append(atmo);

  const blocks = [];
  const risk = riskNow(S);
  if (risk) {
    const rc = h(`<div class="card" style="margin-top:12px;padding:20px;background:linear-gradient(160deg,#1c1530,#111114);box-shadow:inset 0 0 0 1px rgba(201,157,252,.35)"><p class="label" style="margin:0 0 8px;color:var(--lav)">${risk.inside ? "A harder time for you" : "A harder time is coming up"}</p><p style="margin:0;font:400 20px/1.35 var(--serif)" data-t></p><p class="tiny" style="margin:8px 0 0" data-w></p><div class="row" style="gap:8px;margin-top:14px;flex-wrap:wrap"><button class="pill safe-pill" data-sm>${icon("shield")}<span>Safe Mode now</span></button><button class="pill" data-p>${icon("breath")}<span>Pause</span></button><button class="link" data-z>Not now</button></div></div>`);
    rc.querySelector("[data-t]").textContent = risk.inside ? "This is often when the pull is strongest for you. You don't have to wait for it." : `Your hardest stretch usually starts around ${hourLabel(risk.start)}. Get ahead of it.`;
    rc.querySelector("[data-w]").textContent = `${risk.count} of your ${risk.total} difficult moments were between ${risk.label}${risk.today ? `, and ${risk.hardDayName}s have been harder` : ""}.`;
    rc.querySelector("[data-sm]").onclick = () => open("safe");
    rc.querySelector("[data-p]").onclick = () => open("rescue");
    rc.querySelector("[data-z]").onclick = () => { S.prefs.riskSnooze = Date.now() + 4 * 3600e3; save(); rc.remove(); };
    cards.append(rc);
  }
  if (Date.now() - S.created > 6 * DAY && Date.now() - (S.prefs.weekSeen || 0) > 7 * DAY && !weekly(S).empty) {
    const wk = h(`<button class="card tap" style="margin-top:12px;display:flex;align-items:center;gap:14px"><span class="badge sm lav">${icon("calendar")}</span><span style="flex:1;text-align:left"><b style="display:block;font-weight:600">Your week is ready</b><span class="tiny">What went well, what helped, and one thing for next week</span></span>${icon("next")}</button>`);
    wk.onclick = () => open("week");
    cards.append(wk);
  }
  if (P.message) {
    const m = h(`<div class="card" style="margin-top:12px;background:linear-gradient(160deg,#1a1524,#111114)"><p class="label" style="margin:0 0 10px">A message from you, for a hard day</p><p class="verse" style="font-size:21px"></p></div>`);
    m.querySelector(".verse").textContent = "“" + P.message + "”"; blocks.push(["msg", m]);
  }
  const vc = h(`<button class="card tap" style="margin-top:12px"><div class="row between" style="margin-bottom:12px"><span class="label">Scripture for today</span><span class="tiny">KJV</span></div><p class="verse" style="font-size:21px"></p><div class="ref"></div></button>`);
  vc.querySelector(".verse").textContent = v.text; vc.querySelector(".ref").textContent = v.ref;
  vc.onclick = () => open("reader", { id: v.id });
  blocks.push(["verse", vc]);
  if (intent && pod !== "morning") {
    const it = h(`<button class="card tap" style="margin-top:12px"><span class="label">Today's intention</span><p class="h3" style="margin-top:8px"></p></button>`);
    it.querySelector("p").textContent = intent.text; it.onclick = intentionSheet; blocks.push(["intent", it]);
  }
  const week = S.sessions.filter(x => x.done && Date.now() - x.at < 7 * DAY).length;
  const pg = h(`<button class="card tap" style="margin-top:12px"><div class="row between"><span class="label">This week</span><span class="tiny">Freedom Map ›</span></div>
    <div class="row" style="margin-top:14px;gap:12px">
     <div style="flex:1"><div class="num" style="font-size:38px">${week}</div><div class="tiny">pauses completed</div></div>
     <div style="flex:1"><div class="num" style="font-size:38px">${showUpStreak()}</div><div class="tiny">days showing up</div></div>
     ${S.prefs.hideStreak ? "" : `<div style="flex:1"><div class="num" style="font-size:38px">${nextMilestone(goalDays()) - goalDays()}</div><div class="tiny">days to ${nextMilestone(goalDays())}</div></div>`}
    </div></button>`);
  pg.onclick = () => tab("map");
  blocks.push(["prog", pg]);
  const win = h(`<button class="card tap" style="margin-top:12px;display:flex;align-items:center;gap:14px"><span class="badge sm lav">${icon("sparkle")}</span><span style="flex:1"><b style="display:block;font-weight:600">Record a small victory</b><span class="tiny">A moment you made a better choice</span></span>${icon("next", "chev")}</button>`);
  win.onclick = victorySheet; blocks.push(["win", win]);
  // Personalise order: practical-only users see their progress before Scripture
  const practical = P.faith.length && P.faith.every(f => f === "I prefer practical support for now");
  if (practical) blocks.sort((a, b) => (a[0] === "verse") - (b[0] === "verse"));
  blocks.forEach(([, b]) => cards.append(b));
  const sb = h(`<div class="center" style="margin:26px 0 10px"><button class="link" data-set>Record a setback</button></div>`);
  sb.querySelector("button").onclick = () => open("setback");
  cards.append(sb);

  // Orb
  const orbBtn = el.querySelector("[data-orb]");
  const orb = new Orb(orbBtn.querySelector("canvas"), { scale: .265 });
  if (S.checkins.length && last?.emotion === "tempted" && Date.now() - last.at < 3600e3) orb.set("urge");
  orbBtn.onclick = () => { haptic(14); orb.tap(); const r = orbBtn.getBoundingClientRect(); setTimeout(() => open("rescue", { rect: r }), 160); };
  orbBtn.onpointerdown = () => orb.set("urge"); orbBtn.onpointerleave = () => orb.set("idle");
  el.querySelector("[data-you]").onclick = () => open("profile");
  el.querySelector("[data-streak]").onclick = () => open("streak");

  // Milestone reveal, once per milestone
  const m = MILESTONES.filter(x => x <= d && !S.celebrated.includes(x)).pop();
  if (m && !S.prefs.hideStreak) { S.celebrated.push(...MILESTONES.filter(x => x <= d)); save(); setTimeout(() => open("milestone", { days: m }), 700); }

  return { el, destroy: () => orb.destroy() };
}

export function intentionSheet() {
  const S = app.S, today = dayKey(Date.now());
  sheet({
    title: "One small intention", html: `<p class="lede center" style="margin:-4px 0 18px">Something practical you can actually do today.</p><div class="chips" data-c></div><input class="box" id="int-own" style="margin-top:14px" placeholder="Or write your own" maxlength="80"><button class="btn block" style="margin-top:18px" data-s>Set intention</button>`,
    mount: (s, close) => {
      const c = s.querySelector("[data-c]"), inp = s.querySelector("input");
      const cur = S.intentions.find(x => x.day === today);
      if (cur) inp.value = cur.text;
      INTENTIONS.forEach(t => { const b = h(`<button class="chip sm"></button>`); b.textContent = t; b.onclick = () => { inp.value = t; c.querySelectorAll(".chip").forEach(x => x.setAttribute("aria-pressed", x === b)); }; c.append(b); });
      s.querySelector("[data-s]").onclick = () => {
        const t = inp.value.trim(); if (!t) return inp.focus();
        S.intentions = S.intentions.filter(x => x.day !== today); S.intentions.push({ day: today, text: t, at: Date.now() });
        checkAchievements(); save(); close(); toast("Intention set"); app.renderTab?.(app.tabName, true);
      };
    }
  });
}

export function victorySheet() {
  const S = app.S;
  sheet({
    title: "A small victory", html: `<p class="lede center" style="margin:-4px 0 18px">What did you choose instead? Small ones count.</p><textarea class="box" id="win-t" placeholder="I closed the app and went for a walk."></textarea><button class="btn block" style="margin-top:16px" data-s>Save victory</button>`,
    mount: (s, close) => {
      s.querySelector("[data-s]").onclick = () => {
        const t = s.querySelector("textarea").value.trim(); if (!t) return s.querySelector("textarea").focus();
        S.wins.push({ id: uid(), at: Date.now(), text: t }); save(); close(); toast("Victory saved", "sparkle");
      };
    }
  });
}
