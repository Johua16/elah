// Safe Mode: a self-chosen lock for about 20 minutes. On Android, every app except Phone, Messages and Elah
// is covered until the time is up. In a browser it can only hold Elah's own screen, and says so.
import { app, h, save, open, close, haptic, toast, uid, checkAchievements, verse, wireBack } from "./core.js";
import { Orb } from "./orb.js";
import { icon } from "./art.js";
import { isNative, isIOS, safe as nativeSafe, dial, textTo } from "./native.js";

const LENGTHS = isIOS ? [15, 20, 30] : [10, 20, 30]; // iOS timers are 15 minutes or longer
const VERSES = ["1co10-13", "ps46-10", "jas4-7", "2ti1-7", "isa40-31", "php4-13", "gal5-16", "jn14-27"];
const PROMPTS = ["Breathe in slowly… and let it go.", "Stand up. Move to a different room.", "Put on some light and some noise.", "Drink a glass of water.", "Text someone. Just say hi.", "Step outside if you can.", "Pray one honest sentence."];
const HOLD_MS = 10000;

export const safeActive = (S = app.S) => !!(S.safe && S.safe.end > Date.now());

export function safe({ minutes } = {}) {
  const S = app.S;
  // Full lock on Android, and on iPhone when this build has Screen Time. Otherwise Elah only, said plainly.
  const LIMITED_IOS = isIOS && !!nativeSafe.status()?.unavailable;
  const FULL = isNative && !LIMITED_IOS;
  const el = h(`<section class="view safe" aria-label="Safe Mode"></section>`);
  let orb = null, tick = null, hold = null, recheck = null;
  const scr = { el, destroy: () => { orb?.destroy(); clearInterval(tick); clearInterval(recheck); cancelHold(); document.removeEventListener("visibilitychange", onVis); } };
  const onVis = () => { if (!document.hidden) render(); };
  document.addEventListener("visibilitychange", onVis);

  function render() {
    clearInterval(tick); clearInterval(recheck); orb?.destroy(); orb = null;
    if (safeActive()) return running();
    if (S.safe && !S.safe.recorded) return finished(true);
    intro();
  }

  // ---------- before starting ----------
  function intro() {
    let len = minutes || S.prefs.safeLen || 20;
    if (!LENGTHS.includes(len)) len = 20;
    const st = FULL ? nativeSafe.status() : null;
    const ready = !FULL || (st && st.usage && st.overlay);
    el.innerHTML = `<div class="top"><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button><span class="ttl" style="font-weight:600">Safe Mode</span><span style="width:44px"></span></div>
      <div class="scroll pad" style="padding-bottom:30px">
        <div class="safe-hero"><span class="safe-shield">${icon("shield")}</span></div>
        <h1 class="h1 center" style="margin-top:6px">Lock your phone for a while.</h1>
        <p class="lede center" style="margin:12px auto 0;max-width:32ch">${FULL ? "Everything is paused except calls and texts, until the time is up. Emergency calls always work." : LIMITED_IOS ? "This version of Elah keeps itself on screen and walks you through the time. The full phone lock needs Elah's Screen Time version." : "In the browser, Safe Mode can only keep Elah on screen. The Elah Android app locks everything except calls and texts."}</p>
        <div class="seg" style="margin-top:24px" data-len role="group" aria-label="How long">${LENGTHS.map(m => `<button data-m="${m}">${m} min</button>`).join("")}</div>
        <div data-setup></div>${LIMITED_IOS ? `<div class="notice info" style="margin-top:16px">${icon("help")}<span>To lock every other app now, use iPhone Screen Time: Settings → Screen Time → Downtime → Turn On Until Tomorrow, with only Phone and Messages under Always Allowed.</span></div>` : ""}
        <div class="card" style="margin-top:16px;padding:18px"><p class="label" style="margin:0 0 10px">While Safe Mode is on</p>
          <div class="small" style="display:grid;gap:8px">
            <span class="row" style="gap:10px">${icon("phone")} Phone calls and texts stay open</span>
            <span class="row" style="gap:10px">${icon("lock")} ${FULL && isIOS ? "Other apps and websites are covered by an Elah screen" : FULL ? "Other apps, the home screen and Settings are covered" : "Elah stays on this screen"}</span>
            <span class="row" style="gap:10px">${icon("timer")} Ending early takes a 10-second hold</span></div></div>
      </div>
      <div style="padding:10px 22px calc(18px + var(--safe-b))"><button class="btn block safe-go" data-go ${ready ? "" : "disabled"}>${icon("shield")} Start Safe Mode · <span data-l>${len}</span> min</button></div>`;
    wireBack(el, scr);
    const segs = el.querySelectorAll("[data-len] button");
    const sync = () => segs.forEach(b => b.setAttribute("aria-pressed", +b.dataset.m === len));
    segs.forEach(b => b.onclick = () => { len = +b.dataset.m; el.querySelector("[data-l]").textContent = len; sync(); haptic(4); });
    sync();
    if (FULL && (!ready || isIOS)) setup(el.querySelector("[data-setup]"), st);
    el.querySelector("[data-go]").onclick = () => start(len);
  }

  function setup(box, st) {
    box.innerHTML = `<div class="card" style="margin-top:16px;padding:18px;box-shadow:inset 0 0 0 1px rgba(201,157,252,.35)"><b style="display:block;font-weight:600">One-time setup</b><p class="small" style="margin:6px 0 12px">${isIOS ? "Safe Mode uses Apple's Screen Time. You approve it once with Face ID or your passcode, and you can turn it off in Settings." : "Android needs two permissions so Safe Mode can cover other apps. You choose to give them, and you can take them back in Settings."}</p><div class="stack" style="gap:8px" data-rows></div></div>`;
    const rows = isIOS
      ? [["usage", "Allow Screen Time access", "Lets Elah pause apps while Safe Mode is on.", () => nativeSafe.openUsage()], ["overlay", "Choose apps that stay open", "Pick Messages and Elah. Phone and emergency calls always work.", () => nativeSafe.openOverlay()]]
      : [["usage", "Usage access", "Lets Elah see which app is open, and nothing else.", () => nativeSafe.openUsage()], ["overlay", "Display over other apps", "Lets Elah cover an app while Safe Mode is on.", () => nativeSafe.openOverlay()]];
    rows.forEach(([k, t, d, fn]) => {
      const on = !!st?.[k] && !(isIOS && k === "overlay");
      const r = h(`<button class="list-opt" ${on ? 'aria-pressed="true" disabled' : ""} style="min-height:64px;padding:10px 14px"><span><b style="display:block;font-weight:600"></b><span class="tiny" style="display:block;margin-top:2px"></span></span>${on ? `<span class="tick">${icon("check")}</span>` : `<span class="tag lav">${isIOS && st?.[k] ? "Change" : "Allow"}</span>`}</button>`);
      r.querySelector("b").textContent = t; r.querySelector(".tiny").textContent = d; r.onclick = fn;
      box.querySelector("[data-rows]").append(r);
    });
    recheck = setInterval(() => { const s2 = nativeSafe.status(); if (s2 && (s2.usage !== st?.usage || s2.overlay !== st?.overlay)) render(); }, 1200);
  }

  function start(len) {
    S.prefs.safeLen = len;
    const now = Date.now();
    S.safe = { id: uid(), start: now, end: now + len * 60e3, len, recorded: false };
    if (FULL) {
      const r = nativeSafe.start(len);
      if (r !== "ok") { S.safe = null; toast("Safe Mode couldn't start. Check the two permissions.", "help"); return render(); }
    }
    save(); haptic(20);
    render();
  }

  // ---------- while it's on ----------
  function running() {
    const P = S.profile.partner, phone = (P.phone || "").trim();
    let vi = Math.floor(Math.random() * VERSES.length), pi = 0;
    el.innerHTML = `<div class="top"><span class="row" style="gap:8px"><span class="label" style="color:#fff;font-weight:600">Safe Mode</span><span class="protect-chip">${icon("lock")}${FULL ? "Phone locked" : "Elah only"}</span></span><span style="width:44px"></span></div>
      <div class="scroll" style="display:flex;flex-direction:column">
        <div class="stage" style="width:min(74vw,290px)"><canvas></canvas><div class="core"><div class="clock" data-c>20:00</div><div class="phase">left</div></div></div>
        <p class="center" data-p style="margin:0 30px;font:400 21px/1.3 var(--serif);min-height:56px;transition:opacity .6s"></p>
        <div class="pad"><div class="safe-grid" data-g></div>
          <div class="card" style="margin-top:14px;padding:18px;text-align:center" data-v><p class="verse" style="font-size:19px"></p><div class="ref"></div></div>
          <p class="tiny center" style="margin:14px 0 0">${FULL ? "Other apps are covered until the timer ends. Emergency calls always work." : "Calls and texts open your phone's apps where the browser allows it."}</p></div>
      </div>
      <div style="padding:10px 22px calc(18px + var(--safe-b))"><button class="hold" data-h aria-label="Hold for 10 seconds to end Safe Mode early"><i></i><span>Hold to end early</span></button></div>`;
    orb = new Orb(el.querySelector("canvas"), { state: "prayer", scale: .3 });
    const G = el.querySelector("[data-g]");
    const tile = (label, ic, fn, cls = "") => { const b = h(`<button class="safe-tile ${cls}">${icon(ic)}<span></span></button>`); b.querySelector("span").textContent = label; b.onclick = () => { haptic(); fn(); }; G.append(b); };
    if (phone && P.name) { tile("Call " + P.name, "phone", () => dial(phone)); tile("Text " + P.name, "chat", () => textTo(phone)); }
    tile("Phone", "phone", () => dial(""));
    tile("Messages", "chat", () => textTo(""));
    tile("Emergency call", "help", () => dial(""), "sos");
    if (!phone) tile("Add a trusted number", "person", () => phoneSheet(running));
    const showV = () => { const v = verse(VERSES[vi % VERSES.length]); el.querySelector("[data-v] .verse").textContent = v.text; el.querySelector("[data-v] .ref").textContent = v.ref + " · KJV"; };
    const showP = () => { const p = el.querySelector("[data-p]"); p.style.opacity = 0; setTimeout(() => { p.textContent = PROMPTS[pi % PROMPTS.length]; p.style.opacity = 1; }, 300); };
    showV(); showP();
    el.querySelector("[data-v]").onclick = () => { vi++; showV(); };
    let n = 0;
    const upd = () => {
      const left = Math.max(0, S.safe.end - Date.now()), m = Math.floor(left / 60e3), s = Math.floor(left % 60e3 / 1e3);
      el.querySelector("[data-c]").textContent = m + ":" + String(s).padStart(2, "0");
      orb.progress = Math.min(1, (Date.now() - S.safe.start) / (S.safe.end - S.safe.start));
      if (++n % 40 === 0) { pi++; showP(); }
      if (n % 120 === 0) { vi++; showV(); }
      if (left <= 0) { if (FULL) nativeSafe.end(); finished(true); }
    };
    upd(); tick = setInterval(upd, 500);
    wireHold(el.querySelector("[data-h]"));
  }

  function wireHold(btn) {
    const bar = btn.querySelector("i"), label = btn.querySelector("span");
    const startHold = e => {
      e.preventDefault(); cancelHold(); const t0 = Date.now();
      label.textContent = "Keep holding… it's okay to stay";
      hold = setInterval(() => {
        const k = Math.min(1, (Date.now() - t0) / HOLD_MS); bar.style.transform = `scaleX(${k})`;
        if (k >= 1) { cancelHold(); if (FULL) nativeSafe.end(); finished(false); }
      }, 50);
    };
    const stop = () => { if (!hold) return; cancelHold(); bar.style.transform = "scaleX(0)"; label.textContent = "Hold to end early"; };
    btn.addEventListener("pointerdown", startHold); btn.addEventListener("pointerup", stop); btn.addEventListener("pointerleave", stop); btn.addEventListener("pointercancel", stop);
    btn.addEventListener("keydown", e => { if ((e.key === " " || e.key === "Enter") && !hold) startHold(e); });
    btn.addEventListener("keyup", stop);
  }
  function cancelHold() { clearInterval(hold); hold = null; }

  // ---------- after ----------
  function finished(done) {
    clearInterval(tick); cancelHold();
    const sf = S.safe || { start: Date.now(), end: Date.now(), len: 0 };
    if (!sf.recorded) {
      const secs = Math.round((Math.min(Date.now(), sf.end) - sf.start) / 1000);
      S.sessions.push({ id: sf.id || uid(), at: sf.start, end: Date.now(), secs, done, outcome: done ? "safe" : "safe-early", modes: ["safe"], kind: "safe" });
      checkAchievements();
    }
    S.safe = null; save();
    orb?.destroy();
    el.innerHTML = `<div class="top"><span style="width:44px"></span><span class="ttl" style="font-weight:600">Safe Mode</span><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button></div>
      <div class="scroll pad center" style="display:flex;flex-direction:column;justify-content:center"><div class="orbwrap" style="width:min(64vw,240px);aspect-ratio:1"><canvas></canvas></div>
        <h1 class="h1" style="margin-top:10px">${done ? "You made it through." : "Safe Mode is off."}</h1>
        <p class="lede" style="margin:12px auto 0;max-width:30ch">${done ? `${sf.len} minutes, protected. The urge came, and you chose to wait.` : "You still chose to pause, and that counts. Go gently."}</p>
        <div class="stack" style="margin-top:26px"><button class="btn block" data-hm>Return home</button><button class="btn soft block" data-j>Write a short reflection</button>${done ? "" : `<button class="link" data-r>Start Safe Mode again</button>`}</div></div>`;
    orb = new Orb(el.querySelector("canvas"), { state: done ? "complete" : "dawn", scale: .3 }); if (done) orb.release();
    wireBack(el, scr);
    el.querySelector("[data-hm]").onclick = () => { close(scr); app.renderTab?.("home", true); };
    el.querySelector("[data-j]").onclick = () => { close(scr, { instant: true }); open("editor", { type: "trigger" }); };
    el.querySelector("[data-r]")?.addEventListener("click", () => render());
  }

  // The iPhone app reports here if Screen Time refused to start Safe Mode.
  window.elahSafeFailed = msg => { S.safe = null; save(); toast(msg || "Safe Mode couldn't start.", "help"); render(); };
  render();
  return scr;
}

// A trusted person's number, used only for one-tap call and text in Safe Mode. It stays with the journey.
export function phoneSheet(after) {
  const P = app.S.profile.partner;
  import("./core.js").then(({ sheet }) => sheet({
    title: "A trusted number",
    html: `<p class="lede center" style="margin:-4px 0 16px">Someone you can call or text during Safe Mode. Elah never contacts them by itself.</p><input class="box" id="sf-n" placeholder="Their name" maxlength="40"><input class="box" id="sf-p" type="tel" inputmode="tel" placeholder="Phone number" maxlength="24" style="margin-top:10px"><button class="btn block" style="margin-top:14px" data-s>Save</button>`,
    mount: (s, cl) => {
      s.querySelector("#sf-n").value = P.name; s.querySelector("#sf-p").value = P.phone || "";
      s.querySelector("[data-s]").onclick = () => { P.name = s.querySelector("#sf-n").value.trim(); P.phone = s.querySelector("#sf-p").value.replace(/[^\d+*#]/g, ""); save(); cl(); toast("Saved"); after?.(); };
    }
  }));
}
