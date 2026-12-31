// Rescue Mode: a 30-minute pause. Timestamp-based, so it stays correct when locked or backgrounded.
import { app, h, esc, save, close, open, haptic, sheet, toast, uid, checkAchievements, reducedMotion, verse, completedPauses, goalDays, wireBack } from "./core.js";
import { Orb } from "./orb.js";
import { icon, ner } from "./art.js";
import { VERSES, PRAYERS } from "./data.js";
import { activities } from "./plan.js";
import { bestOf, rankActivities } from "./insights.js";
import { stoneSVG } from "./ner/stones.js";
import { speak, stopAudio } from "./audio.js";
import { isNative, isIOS, pin, shareText, keepAwake } from "./native.js";

const PHASES = [
  { to: 2, name: "Settle", mode: "breathe", say: "Breathe slowly. If you can, move away from anything triggering." },
  { to: 5, name: "Remember", mode: "word", say: "Remember what matters to you." },
  { to: 10, name: "Reflect", mode: "pray", say: "Bring this moment to God, or simply sit quietly." },
  { to: 20, name: "Change the environment", mode: "plan", say: "Do something offline. I'll keep time." },
  { to: 28, name: "Reconnect", mode: "plan", say: "Come back to why you started." },
  { to: 30, name: "Check in", mode: "checkin", say: "How are you feeling now?" }
];
// The Five Stones (1 Samuel 17:40). Keys stay as before so earlier records still count.
const MODES = [["breathe", "Stillness", "stillness"], ["word", "Truth", "truth"], ["pray", "Strength", "strength"], ["plan", "Action", "action"], ["connect", "Connection", "connection"]];
const RESCUE_VERSES = ["1co10-13", "jas4-7", "gal5-16", "heb4-15", "2ti1-7", "ps46-10", "php4-13", "isa40-31", "mt26-41", "2co12-9"].map(verse);

export function rescue({ rect, minutes = 30 } = {}) {
  const S = app.S, P = S.profile;
  if (!S.active || S.active.end < Date.now() - 6 * 3600e3) {
    S.active = { id: uid(), start: Date.now(), end: Date.now() + minutes * 60e3, base: minutes, modes: [], checked: false };
    save();
  }
  const A = S.active;
  let mode = null, manual = 0, phaseIdx = -1, vi = Math.floor(Math.random() * RESCUE_VERSES.length), pi = 0, breathT = null, prayT = null, tick = null, finished = false;
  const pinned = isNative && !isIOS && S.protect.pin ? (pin.start(), true) : false;
  if (isNative) keepAwake(true);
  if (pinned) setTimeout(() => { if (!finished && !pin.active()) toast("The screen isn't pinned. You can turn on App pinning in Protection settings.", "lock"); }, 4000);
  const protectOn = !isNative && (S.protect.apps.length || S.protect.sites.length || S.protect.cats.length);
  const el = h(`<section class="view rescue" aria-label="The Valley">
    <div class="top"><span class="row" style="gap:8px"><span class="label" style="color:#fff;font-weight:600">The Valley</span>${protectOn ? `<span class="protect-chip">${icon("shield")}Protection · simulated</span>` : ""}${pinned ? `<span class="protect-chip">${icon("lock")}Screen pinned</span>` : ""}</span><button class="iconbtn" data-x aria-label="End pause">${icon("close")}</button></div>
    <div class="scroll" style="display:flex;flex-direction:column">
      <div class="stage" data-stage><canvas></canvas><div class="core"><div class="clock" data-clock aria-live="off">30:00</div><div class="phase" data-phase></div></div></div>
      <p class="center" data-say style="margin:-6px 30px 0;font:400 21px/1.3 var(--serif);min-height:56px"></p>
      <div class="rcontent" data-c></div>
      ${app.dev ? `<div class="center"><button class="link" data-dev style="border:1px dashed #555;border-radius:12px;font-size:13px">Developer · skip to the last 10 seconds</button></div>` : ""}
    </div>
    <div style="padding:8px 0 calc(16px + var(--safe-b))"><div class="modes" role="group" aria-label="Pause modes"></div></div>
  </section>`);
  const canvas = el.querySelector("canvas"), orb = new Orb(canvas, { state: "rescue", scale: .3 });
  orb.progress = 0;
  const C = el.querySelector("[data-c]"), say = el.querySelector("[data-say]");
  const modesEl = el.querySelector(".modes");
  MODES.forEach(([k, l, st]) => { const b = h(`<button data-m="${k}" aria-pressed="false" aria-label="${l} stone">${stoneSVG(st, 22)}<span>${l}</span></button>`); b.onclick = () => { manual = Date.now(); setMode(k); haptic(); }; modesEl.append(b); });

  // Opening, with what has helped this person before
  say.textContent = "I'm glad you came here. Let's get through this moment together.";
  if (S.prefs.companion) setTimeout(function offerNer() {
    if (finished || !el.isConnected) return;
    if (el.querySelector(".pill[style*='--lav']")) return setTimeout(offerNer, 8000); // wait until the "what helped" hint is gone
    const offer = h(`<div class="ner-offer"><span class="tiny">Ner can stay with you through this</span><div class="row" style="gap:8px;justify-content:center;margin-top:6px"><button class="pill" data-v>${icon("phone")}<span>Voice</span></button><button class="pill" data-t>${icon("chat")}<span>Text</span></button><button class="link" data-n>No thanks</button></div></div>`);
    offer.querySelector("[data-v]").onclick = () => { offer.remove(); open("nercall"); };
    offer.querySelector("[data-t]").onclick = () => { offer.remove(); open("nertalk", { mode: "rescue", valley: true }); };
    offer.querySelector("[data-n]").onclick = () => offer.remove();
    say.after(offer); setTimeout(() => offer.remove(), 25000);
  }, 6000);
  const bestMode = bestOf("mode", S), bestVerse = bestOf("verse", S);
  if (bestVerse) { const i = RESCUE_VERSES.findIndex(v => v.id === bestVerse.id); if (i >= 0) vi = i; }
  if (bestMode && bestMode.id !== "safe" && MODES.some(m => m[0] === bestMode.id)) {
    setTimeout(() => {
      if (finished || mode === bestMode.id) return;
      const hint = h(`<button class="pill" style="margin:10px auto 0;display:flex;color:var(--lav);box-shadow:inset 0 0 0 1px rgba(201,157,252,.45)">${icon("sparkle")}<span></span></button>`);
      hint.querySelector("span").textContent = `${bestMode.label} helped you ${bestMode.good} of ${bestMode.uses} times. Start there?`;
      hint.onclick = () => { manual = Date.now(); hint.remove(); setMode(bestMode.id); };
      say.after(hint); setTimeout(() => hint.remove(), 20000);
    }, 2500);
  }

  function stopTimers() { clearTimeout(breathT); clearTimeout(prayT); orb.setBreath(1); stopAudio(); }
  function setMode(k) {
    if (k === mode && k !== "checkin") return;
    stopTimers(); mode = k;
    if (k !== "checkin" && k !== "quiet" && !A.modes.includes(k)) { A.modes.push(k); save(); }
    modesEl.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === k));
    orb.set(k === "pray" ? "prayer" : k === "word" ? "reflect" : "rescue");
    C.innerHTML = "";
    const wrap = h(`<div class="fade" style="width:100%"></div>`); C.append(wrap);
    if (k === "breathe") {
      wrap.innerHTML = `<div class="breath-label" data-b>Breathe in</div><div class="tiny" data-n style="margin-top:8px"></div><div class="row" style="gap:14px;justify-content:center;margin-top:8px"><button class="link" data-skip>Skip breathing</button><button class="link" data-q>Put the phone down</button></div>`;
      const steps = [["Breathe in", 4, 1.13], ["Hold", 4, 1.13], ["Breathe out", 6, .9]]; let s = 0;
      const run = () => { const [t, n, sc] = steps[s++ % 3]; wrap.querySelector("[data-b]").textContent = t; orb.setBreath(sc); let c = n; const cnt = () => { wrap.querySelector("[data-n]").textContent = c; if (--c >= 0) breathT = setTimeout(cnt, 1000); else run(); }; cnt(); };
      run();
      wrap.querySelector("[data-skip]").onclick = () => { manual = Date.now(); setMode("word"); };
      wrap.querySelector("[data-q]").onclick = () => { manual = Date.now(); setMode("quiet"); };
    }
    if (k === "word") {
      const show = () => { const v = RESCUE_VERSES[(vi % RESCUE_VERSES.length + RESCUE_VERSES.length) % RESCUE_VERSES.length]; A.verses ||= []; if (!A.verses.includes(v.id)) { A.verses.push(v.id); save(); } wrap.querySelector(".verse").textContent = v.text; wrap.querySelector(".ref").textContent = v.ref + " · KJV"; };
      wrap.innerHTML = `<p class="verse"></p><div class="ref"></div><div class="row" style="justify-content:center;margin-top:14px"><button class="iconbtn" data-p aria-label="Previous verse">${icon("back")}</button><button class="pill" data-say>${icon("play")}<span>Listen</span></button><button class="iconbtn" data-n aria-label="Next verse">${icon("next")}</button></div>`;
      wrap.querySelector("[data-say]").onclick = e => { const v = RESCUE_VERSES[(vi % RESCUE_VERSES.length + RESCUE_VERSES.length) % RESCUE_VERSES.length]; speak(v.text + " " + v.ref + ".", e.currentTarget); };
      wrap.querySelector("[data-p]").onclick = () => { vi--; show(); }; wrap.querySelector("[data-n]").onclick = () => { vi++; show(); };
      show();
    }
    if (k === "pray") {
      const lines = PRAYERS.urge;
      wrap.innerHTML = `<p class="verse" data-l style="transition:opacity .8s"></p><p class="tiny" style="margin-top:12px">A guided prayer written for Elah</p><div class="row" style="justify-content:center;margin-top:6px"><button class="link" data-next>Next line</button><button class="link" data-sil>Pray in silence</button></div>`;
      const l = wrap.querySelector("[data-l]");
      const show = () => { l.style.opacity = 0; setTimeout(() => { l.textContent = lines[pi % lines.length]; l.style.opacity = 1; }, 300); };
      const auto = () => { prayT = setTimeout(() => { pi++; show(); auto(); }, 9000); };
      show(); auto();
      wrap.querySelector("[data-next]").onclick = () => { clearTimeout(prayT); pi++; show(); auto(); };
      wrap.querySelector("[data-sil]").onclick = () => { clearTimeout(prayT); l.textContent = "Rest here with God. No words needed."; orb.set("prayer"); };
    }
    if (k === "plan") {
      const acts = rankActivities(activities(S), S), ph = PHASES[phaseIdx]?.name;
      wrap.innerHTML = `<div data-top></div><div class="stack" style="text-align:left;margin-top:14px" data-a></div>`;
      const top = wrap.querySelector("[data-top]");
      if (ph === "Reconnect" && (P.message || P.motives.length)) {
        if (P.message) { const m = h(`<div><p class="label">Your message to yourself</p><p class="verse" style="margin-top:6px"></p></div>`); m.querySelector(".verse").textContent = "“" + P.message + "”"; top.append(m); }
        else { const m = h(`<div><p class="label">You're doing this for</p><p class="verse" style="margin-top:6px"></p></div>`); m.querySelector(".verse").textContent = P.motives.join(", ").replace(/^My /, "your ").replace(/, My /g, ", your "); top.append(m); }
      } else top.append(h(`<p class="label">Try one of these, then come back</p>`));
      const list = wrap.querySelector("[data-a]");
      acts.slice(0, 3).forEach(a => { const b = h(`<button class="list-opt" aria-pressed="false"><span></span><span class="tick">${icon("check")}</span></button>`); b.firstChild.textContent = a; b.onclick = () => { const on = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", on); if (on) { A.did = (A.did || []).concat(a); save(); haptic(); } }; list.append(b); });
      const ppl = h(`<button class="list-opt"><span>${P.partner.name ? "Message " + esc(P.partner.name) : "Reach out to someone you trust"}</span>${icon("next", "chev")}</button>`);
      ppl.onclick = () => { A.did ||= []; if (!A.did.includes("Reached out to someone")) A.did.push("Reached out to someone"); save(); partnerSheet("urge"); }; list.append(ppl);
      const sm = h(`<button class="list-opt"><span>Lock my phone with Safe Mode</span>${icon("next", "chev")}</button>`);
      sm.onclick = () => { record(false, "safe"); close(scr, { instant: true }); open("safe"); }; list.append(sm);
      if (S.prefs.companion) { const n = h(`<button class="list-opt"><span>Talk with Ner</span>${icon("next", "chev")}</button>`); n.onclick = () => open("nertalk", { mode: "rescue", valley: true }); list.append(n); }
    }
    if (k === "connect") {
      wrap.innerHTML = `<p class="verse" style="font-size:21px">You weren't meant to fight this alone.</p><div class="stack" style="text-align:left;margin-top:14px" data-a></div>`;
      const list = wrap.querySelector("[data-a]");
      const opt = (label, fn) => { const b = h(`<button class="list-opt"><span></span>${icon("next", "chev")}</button>`); b.firstChild.textContent = label; b.onclick = fn; list.append(b); };
      opt(P.partner.name ? "Message " + P.partner.name : "Reach out to someone you trust", () => { A.did ||= []; if (!A.did.includes("Reached out to someone")) A.did.push("Reached out to someone"); save(); partnerSheet("urge"); });
      if (S.prefs.companion) { opt("Call Ner (voice)", () => open("nercall")); opt("Message Ner", () => open("nertalk", { mode: "rescue", valley: true })); }
      opt("A pastor, counsellor or helpline", () => open("help"));
    }
    if (k === "quiet") {
      const q = h(`<div class="quietdim" role="button" tabindex="0" aria-label="Tap to return"><div class="clock" data-qc style="font-size:44px;color:#777"></div><p class="lede" style="margin-top:16px;max-width:26ch">Put your phone down. I'll keep time.</p><p class="tiny" style="margin-top:30px">Tap anywhere to come back</p></div>`);
      el.append(q);
      q.onclick = () => { q.remove(); manual = Date.now(); setMode("breathe"); };
    }
    if (k === "checkin") {
      A.checked = true; save();
      wrap.innerHTML = `<div class="stack" data-o style="text-align:left"></div>`;
      const opts = [["passed", "The urge has passed"], ["control", "I feel more in control"], ["struggling", "I'm still struggling"], ["more", "I need more time"], ["talk", "I want to talk to someone"]];
      opts.forEach(([k2, l]) => { const b = h(`<button class="list-opt"><span></span>${icon("next", "chev")}</button>`); b.firstChild.textContent = l; b.onclick = () => answer(k2); wrap.querySelector("[data-o]").append(b); });
    }
  }

  function answer(k) {
    haptic();
    if (k === "passed" || k === "control") return complete(k);
    if (k === "more") return extend(10);
    if (k === "talk") return partnerSheet("talk");
    if (k === "struggling") {
      C.innerHTML = ""; const w = h(`<div class="fade" style="width:100%"><p class="verse" style="font-size:21px">That's okay. You're still here, and that matters.</p><div class="stack" style="margin-top:16px;text-align:left" data-o></div></div>`); C.append(w);
      [["Turn on Safe Mode (only calls and texts)", () => { record(false, "safe"); close(scr, { instant: true }); open("safe"); }], ["Add 10 more minutes", () => extend(10)], ["Talk with Ner", () => open("nertalk", { mode: "rescue", valley: true })], ["Message someone I trust", () => partnerSheet("urge")], ["Pray with me", () => { manual = Date.now(); setMode("pray"); }]].forEach(([l, fn]) => { if (l.includes("Ner") && !S.prefs.companion) return; const b = h(`<button class="list-opt"><span></span>${icon("next", "chev")}</button>`); b.firstChild.textContent = l; b.onclick = fn; w.querySelector("[data-o]").append(b); });
    }
  }
  function extend(m) { A.end = Math.max(A.end, Date.now()) + m * 60e3; A.extended = (A.extended || 0) + m; A.checked = false; save(); toast(`${m} more minutes added`, "timer"); manual = Date.now(); setMode("breathe"); }

  function record(done, outcome) {
    const secs = Math.round((Math.min(Date.now(), A.end) - A.start) / 1000);
    S.sessions.push({ id: A.id, at: A.start, end: Date.now(), secs, done, outcome, modes: A.modes, did: A.did || [], verses: A.verses || [], kind: "pause" });
    S.active = null; finished = true; checkAchievements(); save();
    if (isNative) { pin.stop(); keepAwake(false); }
  }
  function complete(outcome) {
    record(true, outcome);
    stopTimers(); clearInterval(tick);
    el.querySelector(".quietdim")?.remove();
    orb.progress = null; orb.set("complete"); orb.release();
    modesEl.parentElement.remove();
    el.querySelector("[data-dev]")?.parentElement.remove();
    el.querySelector("[data-clock]").textContent = "";
    el.querySelector("[data-phase]").textContent = "";
    el.querySelector(".core").innerHTML = `<div class="ner-hold">${ner("celebrate", 76)}</div>`;
    say.textContent = "You stayed. That matters.";
    const n = completedPauses();
    C.innerHTML = `<div class="fade" style="width:100%"><p class="lede">${n === 1 ? "Your first completed pause." : `That's ${n} pauses you've seen through.`} The urge came, and you chose to wait it out.</p>
      <div class="stack" style="margin-top:22px"><button class="btn block" data-home>Return home</button><button class="btn ghost block" data-j>Write a short reflection</button></div></div>`;
    C.querySelector("[data-home]").onclick = () => { close(scr); app.renderTab?.("home", true); };
    C.querySelector("[data-j]").onclick = () => { close(scr); open("editor", { type: "trigger" }); };
    el.querySelector("[data-x]").onclick = () => { close(scr); app.renderTab?.("home", true); };
  }
  function endEarly() {
    sheet({
      title: "Ending early is okay.", html: `<p class="lede center" style="margin:-4px 0 20px">You came here, and that took something. Whatever you choose, there's no score to lose.</p><div class="stack"><button class="btn block" data-a>I'm okay now</button><button class="btn soft block" data-b>Try a 60-second reset instead</button><button class="link" data-c>Keep going</button></div>`,
      mount: (s, cl) => {
        s.querySelector("[data-a]").onclick = () => { cl(); record(false, "okay"); close(scr); toast("Pause saved. Come back anytime.", "check"); app.renderTab?.(app.tabName, true); };
        s.querySelector("[data-b]").onclick = () => { cl(); record(false, "reset"); close(scr, { instant: true }); open("reset"); };
        s.querySelector("[data-c]").onclick = cl;
      }
    });
  }
  el.querySelector("[data-x]").onclick = endEarly;
  el.querySelector("[data-dev]")?.addEventListener("click", () => { const shift = A.end - Date.now() - 10e3; A.start -= shift; A.end -= shift; save(); });

  function update() {
    if (finished) return;
    const now = Date.now(), total = A.end - A.start, left = Math.max(0, A.end - now), el2 = now - A.start;
    const m = Math.floor(left / 60e3), s = Math.floor(left % 60e3 / 1e3);
    const txt = m + ":" + String(s).padStart(2, "0");
    el.querySelector("[data-clock]").textContent = txt;
    const qc = el.querySelector("[data-qc]"); if (qc) qc.textContent = txt;
    orb.progress = Math.min(1, el2 / total);
    // Phase by elapsed minutes on the base 30-minute arc, scaled to the chosen length
    const em = el2 / 60e3 * (30 / A.base);
    let pi2 = PHASES.findIndex(p => em < p.to); if (pi2 < 0) pi2 = PHASES.length - 1;
    if (A.extended && em >= 30) pi2 = left > 60e3 ? 3 : 5;
    if (pi2 !== phaseIdx) {
      phaseIdx = pi2; const ph = PHASES[pi2];
      el.querySelector("[data-phase]").textContent = A.extended && em >= 30 ? "Extra time" : ph.name;
      if (el2 > 8000) say.textContent = ph.say;
      const quiet = el.querySelector(".quietdim");
      if (ph.mode === "checkin" && !A.checked) { quiet?.remove(); setMode("checkin"); haptic(20); }
      else if (!quiet && (Date.now() - manual > 120e3 || mode == null)) setMode(ph.mode === "checkin" ? "breathe" : ph.mode);
    }
    if (left <= 0 && !A.checked) { el.querySelector(".quietdim")?.remove(); setMode("checkin"); }
    if (left <= 0 && mode !== "checkin" && !el.querySelector(".fade .list-opt")) setMode("checkin");
  }
  update();
  tick = setInterval(update, 500);
  const vis = () => { if (!document.hidden) update(); };
  document.addEventListener("visibilitychange", vis);
  let wake = null; (async () => { try { wake = await navigator.wakeLock?.request("screen"); } catch (e) {} })();

  // Shared-element entrance: the orb grows out of the home orb's position
  if (rect && !reducedMotion()) {
    requestAnimationFrame(() => {
      const st = el.querySelector("[data-stage]"), r2 = st.getBoundingClientRect();
      if (!r2.width) return;
      const sc = rect.width * 1.36 / r2.width, dx = rect.left + rect.width / 2 - (r2.left + r2.width / 2), dy = rect.top + rect.height / 2 - (r2.top + r2.height / 2);
      st.style.transform = `translate(${dx}px,${dy}px) scale(${sc})`;
      el.style.animation = "none"; el.style.background = "transparent";
      requestAnimationFrame(() => { st.style.transition = "transform .9s var(--ease)"; st.style.transform = ""; el.style.transition = "background .6s"; el.style.background = ""; });
    });
  }
  const scr = { el, destroy: () => { stopTimers(); clearInterval(tick); orb.destroy(); document.removeEventListener("visibilitychange", vis); wake?.release?.().catch(() => {}); if (isNative) { pin.stop(); keepAwake(false); } } };
  return scr;
}

// Compose a message for a trusted person. Never sent automatically; the person copies and sends it themselves.
export function partnerSheet(kind = "urge") {
  const S = app.S, p = S.profile.partner;
  const drafts = { urge: "Hey, I'm having a hard moment right now. Could you pray for me or check in on me?", talk: "Hi, could we talk for a few minutes? I could use someone to talk to.", win: "Just wanted to share a small win today. Thanks for being in my corner." };
  sheet({
    title: p.name ? "Message " + p.name : "Reach out to someone",
    html: `<p class="lede center" style="margin:-4px 0 16px">Review it first. Nothing is shared unless you send it yourself.</p>
      ${p.name ? "" : `<input class="box" id="pt-name" placeholder="Their name (optional)" style="margin-bottom:10px">`}
      <textarea class="box" id="pt-msg"></textarea>
      ${isNative ? `<p class="tiny" style="margin-top:10px">You choose the app and the person. Elah never sends anything by itself.</p>` : `<div class="notice info" style="margin-top:12px">${icon("help")}<span>This prototype can't send messages. Copy the text and send it from your messages app.</span></div>`}
      <div class="stack" style="margin-top:16px"><button class="btn block" data-c>${isNative ? icon("chat") + " Choose how to send" : icon("copy") + " Copy message"}</button><button class="link" data-x>Not now</button></div>`,
    mount: (s, cl) => {
      const t = s.querySelector("textarea"); t.value = drafts[kind] || drafts.urge;
      s.querySelector("[data-c]").onclick = async () => {
        const nm = s.querySelector("#pt-name"); if (nm && nm.value.trim()) { S.profile.partner.name = nm.value.trim(); save(); }
        if (isNative && shareText(t.value)) { cl(); return; }
        try { await navigator.clipboard.writeText(t.value); toast("Copied. Paste it into your messages app."); cl(); }
        catch (e) { t.select(); toast("Select the text and copy it", "help"); }
      };
      s.querySelector("[data-x]").onclick = cl;
    }
  });
}

// The 60-second reset: for moments when 30 minutes isn't possible
export function reset() {
  const S = app.S;
  const el = h(`<section class="view rescue" aria-label="60-second reset">${`<div class="top"><span class="label" style="color:#fff;font-weight:600">60-second reset</span><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button></div>`}
    <div class="scroll" style="display:flex;flex-direction:column"><div class="stage" style="width:min(80vw,300px)"><canvas></canvas><div class="core"><div class="clock" data-c style="font-size:54px">60</div><div class="phase" data-b>Breathe in</div></div></div>
    <div class="rcontent" data-x></div></div></section>`);
  const orb = new Orb(el.querySelector("canvas"), { state: "rescue", scale: .3 });
  const start = Date.now(), v = verse(["ps46-10", "1co10-13", "2ti1-7", "jn14-27", "isa26-3"][Math.floor(Math.random() * 5)]);
  const X = el.querySelector("[data-x]");
  X.innerHTML = `<p class="verse" style="font-size:21px"></p><div class="ref"></div>`;
  X.querySelector(".verse").textContent = v.text; X.querySelector(".ref").textContent = v.ref + " · KJV";
  let done = false;
  const steps = [["Breathe in", 4, 1.12], ["Hold", 2, 1.12], ["Breathe out", 6, .9]];
  const t = setInterval(() => {
    const e = (Date.now() - start) / 1000, left = Math.max(0, 60 - Math.floor(e));
    el.querySelector("[data-c]").textContent = left;
    orb.progress = Math.min(1, e / 60);
    const c = e % 12; const st = c < 4 ? steps[0] : c < 6 ? steps[1] : steps[2];
    el.querySelector("[data-b]").textContent = st[0]; orb.setBreath(st[2]);
    if (left <= 0 && !done) {
      done = true; clearInterval(t); orb.setBreath(1); orb.progress = null; orb.set("complete"); orb.release(); haptic(20);
      S.sessions.push({ id: uid(), at: start, end: Date.now(), secs: 60, done: true, outcome: "reset", modes: ["breathe"], kind: "reset" }); checkAchievements(); save();
      el.querySelector("[data-c]").textContent = ""; el.querySelector("[data-b]").textContent = "";
      X.innerHTML = `<div class="fade"><h2 class="h2">One minute, well spent.</h2><p class="lede" style="margin-top:10px">What's one thing you'll do next?</p><div class="chips" style="justify-content:center;margin-top:16px" data-n></div><div class="stack" style="margin-top:20px;width:100%"><button class="btn block" data-p>Start a 30-minute pause</button><button class="link" data-h>Back to home</button></div></div>`;
      activities(S).slice(0, 3).forEach(a => { const b = h(`<button class="chip sm"></button>`); b.textContent = a.replace(/\.$/, ""); b.onclick = () => { b.setAttribute("aria-pressed", "true"); toast("Go gently. You've got this."); }; X.querySelector("[data-n]").append(b); });
      X.querySelector("[data-p]").onclick = () => { close(scr, { instant: true }); open("rescue"); };
      X.querySelector("[data-h]").onclick = () => { close(scr); app.renderTab?.(app.tabName, true); };
    }
  }, 250);
  const scr = { el, destroy: () => { clearInterval(t); orb.destroy(); } };
  wireBack(el, scr);
  return scr;
}
