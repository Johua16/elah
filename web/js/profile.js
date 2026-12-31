// You: plan, protection, privacy and support. Every native-only feature is labelled as simulated.
import { app, h, esc, save, open, close, closeAll, tab, haptic, sheet, toast, confirmSheet, fresh, uid, wipeRemote, fmtLong, DAY, startOfDay, checkAchievements, wireBack, rangesLabel } from "./core.js";
import { icon, ner, mark } from "./art.js";
import { EMOTIONS, TRIGGERS, JOURNAL_TYPES } from "./data.js";
import { clock24 } from "./widgets.js";
import { wordmark } from "./onboarding.js";
import { partnerSheet } from "./rescue.js";
import { riskWindow, syncNightGuard } from "./insights.js";
import { isNative, isIOS, pin, setNightGuard, nativeAI } from "./native.js";

const row = (t, s, ic, extra = "") => `<button class="setrow" ${extra}><span class="badge sm">${icon(ic)}</span><span class="tx"><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ""}</span>${icon("next", "chev")}</button>`;
const sw = (t, s, on, key) => `<div class="setrow"><span class="tx"><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ""}</span><button class="switch" role="switch" aria-checked="${on}" data-sw="${key}" aria-label="${esc(t)}"></button></div>`;

export function profile() {
  const S = app.S, P = S.profile;
  const el = h(`<section class="view" aria-label="You"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">You</span><span style="width:44px"></span></div>
  <div class="scroll pad" style="padding-bottom:40px">
    <div class="row" style="gap:16px;margin:6px 0 10px">${ner("welcome", 70)}<div><h1 class="h2" data-n></h1><p class="tiny" style="margin:4px 0 0">With Elah since ${fmtLong(S.created)}</p></div><button class="iconbtn" data-en aria-label="Edit name" style="margin-left:auto">${icon("edit")}</button></div>
    <div class="sect"><h3>Your plan</h3></div>
    ${row("Personal plan", "Motivations, triggers, harder times, what helps", "plan", "data-plan")}
    ${row("Message for a difficult day", P.message ? "Saved" : "Not written yet", "journal", "data-msg")}
    ${row("Accountability partner", P.partner.name ? P.partner.name + (P.partner.role ? " · " + P.partner.role : "") : "Optional. You control what's shared", "person", "data-pt")}
    <div class="sect"><h3>Protection</h3></div>
    ${row("Protection settings", isIOS ? "Safe Mode with Screen Time" : isNative ? (S.protect.pin ? "Screen pinning during pauses · on" : "Screen pinning during pauses · off") : "Apps, websites and schedules · simulated", "shield", "data-prot")}
    ${row("Safe Mode", isNative ? "Lock everything except calls and texts" : "Best in the Android app", "shield", "data-safe")}
    ${row("Night Guard", S.protect.night ? "On · " + rangesLabel(S.protect.nightHours) : "Off", "moon", "data-ng")}
    ${isNative && !isIOS ? "" : row("Lock your phone to Elah now", "Guided Access (iPhone) or App pinning (Android)", "lock", "data-pin")}
    <div class="sect"><h3>Privacy</h3></div>
    ${row("Where your journey is kept", S.prefs.storage === "account" ? (app.native ? "On this phone, encrypted" : "On your Claude account") : "Only this session", "lock", "data-store")}
    ${sw("App lock", "Face ID or fingerprint · simulated in this prototype", S.prefs.appLock, "appLock")}
    ${sw("Discreet notifications", "Reminders never mention what Elah is for", S.prefs.discreet, "discreet")}
    ${sw("Hide day counts", "Keep the journey without the numbers", S.prefs.hideStreak, "hideStreak")}
    ${sw("Show Ner", "The companion appears in a few places", S.prefs.companion, "companion")}
    ${sw("Let Ner talk freely", "Replies written by Claude. Messages are sent to write them, not saved", !!S.prefs.aiConsent, "aiConsent")}
    ${nativeAI.available() ? row("Ner's free talk", nativeAI.ready() ? "Your Claude API key is saved on this phone" : "Add your Claude API key", "chat", "data-ai") : ""}
    ${sw("Reduce motion", "Calmer animations everywhere", S.prefs.reduced, "reduced")}
    ${row("Export my data", "Copy everything as JSON", "copy", "data-exp")}
    ${row("Delete all my data", "Remove everything, here and on your account", "trash", "data-del")}
    <div class="sect"><h3>Support</h3></div>
    ${row("Get help now", "Emergency and crisis contacts", "help", "data-help")}
    ${row("Real stories", "Shared with consent, reviewed before they appear", "journal", "data-stories")}
    ${row("About Elah", "The name, the light, the promise", "sparkle", "data-about")}
    <details style="margin-top:28px;border:1px dashed #333;border-radius:16px;padding:6px 14px"><summary class="small" style="min-height:44px;display:flex;align-items:center;cursor:pointer">Developer tools</summary>
      <p class="tiny">For testing only. Not part of the product experience.</p>
      <div class="stack" style="padding:6px 0 12px">
        <button class="btn soft block" data-demo>${S.demo ? "Clear sample journey" : "Load sample journey"}</button>
        <button class="btn soft block" data-ff>Fast-forward the active pause</button>
        <button class="btn soft block" data-ms>Preview a milestone</button>
        <button class="btn soft block" data-ob>Replay onboarding</button>
        ${sw("Developer controls inside pauses", "Shows a skip-to-end button", !!app.dev, "dev")}
      </div></details>
  </div></section>`);
  el.querySelector("[data-n]").textContent = P.name || "Friend";
  const scr = { el }; wireBack(el, scr);
  const $ = s => el.querySelector(s);
  $("[data-en]").onclick = () => sheet({ title: "What should we call you?", html: `<input class="box" id="pf-name" maxlength="30" placeholder="Name or nickname"><button class="btn block" style="margin-top:14px" data-s>Save</button>`, mount: (s, cl) => { const i = s.querySelector("input"); i.value = P.name; s.querySelector("[data-s]").onclick = () => { P.name = i.value.trim(); save(); cl(); el.querySelector("[data-n]").textContent = P.name || "Friend"; app.renderTab(app.tabName, true); }; } });
  $("[data-plan]").onclick = () => open("onboarding", { edit: true });
  $("[data-msg]").onclick = () => sheet({ title: "A message for a difficult day", html: `<p class="lede center" style="margin:-4px 0 14px">It comes back during a strong urge.</p><textarea class="box" id="pf-msg" placeholder="Remember why you started…"></textarea><button class="btn block" style="margin-top:14px" data-s>Save message</button>`, mount: (s, cl) => { const t = s.querySelector("textarea"); t.value = P.message; s.querySelector("[data-s]").onclick = () => { P.message = t.value.trim(); save(); cl(); toast("Message saved"); app.renderTab(app.tabName, true); }; } });
  $("[data-pt]").onclick = () => sheet({
    title: "Accountability partner", html: `<p class="lede center" style="margin:-4px 0 16px">Someone you trust. Elah never shares anything automatically: you review every message and send it yourself.</p>
      <input class="box" id="pf-pn" placeholder="Their name" maxlength="40"><input class="box" id="pf-ph" type="tel" inputmode="tel" placeholder="Phone number (optional, for Safe Mode)" maxlength="24" style="margin-top:10px"><div class="chips" style="margin:12px 0" data-r></div>
      <div class="notice info">${icon("shield")}<span>Setbacks and journal entries are never shared. There's no automatic reporting.</span></div>
      <div class="stack" style="margin-top:16px"><button class="btn block" data-s>Save</button><button class="btn soft block" data-w>Write them a message</button>${P.partner.name ? `<button class="link" data-rm>Remove partner</button>` : ""}</div>`,
    mount: (s, cl) => {
      const i = s.querySelector("input"); i.value = P.partner.name; let role = P.partner.role;
      const ph = s.querySelector("#pf-ph"); ph.value = P.partner.phone || "";
      const phv = () => ph.value.replace(/[^\d+*#]/g, "");
      ["Friend", "Mentor", "Pastor", "Counsellor", "Spouse", "Family"].forEach(r => { const b = h(`<button class="chip sm" aria-pressed="${role === r}"></button>`); b.textContent = r; b.onclick = () => { role = r; s.querySelectorAll("[data-r] .chip").forEach(x => x.setAttribute("aria-pressed", x === b)); }; s.querySelector("[data-r]").append(b); });
      s.querySelector("[data-s]").onclick = () => { P.partner = { name: i.value.trim(), role: i.value.trim() ? role : "", phone: i.value.trim() ? phv() : "" }; save(); cl(); toast("Saved"); close(scr, { instant: true }); open("profile"); };
      s.querySelector("[data-w]").onclick = () => { P.partner = { name: i.value.trim(), role, phone: phv() }; save(); cl(); partnerSheet("talk"); };
      s.querySelector("[data-rm]")?.addEventListener("click", () => { P.partner = { name: "", role: "", phone: "" }; save(); cl(); close(scr, { instant: true }); open("profile"); });
    }
  });
  $("[data-prot]").onclick = () => open("protection");
  $("[data-ng]").onclick = () => open("nightguard");
  el.querySelector("[data-ai]")?.addEventListener("click", () => sheet({
    title: "Ner's free talk",
    html: `<p class="lede center" style="margin:-4px 0 14px">Free replies are written by Claude, using your own API key. Messages go from this phone straight to Anthropic, and Elah doesn't save the conversation.</p><p class="small">Get a key at console.anthropic.com → API Keys. Each message costs about one or two US cents. The key is kept ${isIOS ? "in the iPhone Keychain" : "encrypted on this phone"} and is only ever sent to Anthropic.</p><div class="stack" style="margin-top:16px"><button class="btn block" data-k>${nativeAI.ready() ? "Change my key" : "Add my key"}</button>${nativeAI.ready() ? `<button class="btn soft block" data-r>Remove my key</button>` : ""}</div>`,
    mount: (s, cl) => {
      s.querySelector("[data-k]").onclick = () => { cl(); nativeAI.askKey(); };
      s.querySelector("[data-r]")?.addEventListener("click", () => { nativeAI.clearKey(); cl(); toast("Key removed"); });
    }
  }));
  $("[data-safe]").onclick = () => open("safe");
  $("[data-pin]")?.addEventListener("click", pinSheet);
  $("[data-store]").onclick = storageSheet;
  $("[data-exp]").onclick = async () => {
    const data = JSON.stringify(S, null, 2);
    try { await navigator.clipboard.writeText(data); toast("Copied all your data"); }
    catch (e) { sheet({ title: "Your data", html: `<textarea class="box" style="min-height:300px;font-size:12px" readonly></textarea>`, mount: s => { const t = s.querySelector("textarea"); t.value = data; t.select(); } }); }
  };
  $("[data-del]").onclick = () => confirmSheet({ title: "Delete everything?", text: "Your journal, check-ins, pauses and plan will be removed from this session" + (S.prefs.storage === "account" ? " and from your account" : "") + ". This can't be undone.", yes: "Delete all my data", danger: true, onYes: async () => { await wipeRemote(); const keep = S.prefs.storage; app.S = fresh(); app.S.prefs.storage = keep; closeAll(); toast("Everything was deleted"); app.boot?.(); } });
  $("[data-help]").onclick = () => open("help");
  $("[data-stories]").onclick = () => open("stories");
  $("[data-about]").onclick = () => open("about");
  $("[data-demo]").onclick = () => { if (S.demo) { const keep = { profile: S.profile, prefs: S.prefs, created: Date.now(), onboarded: true }; app.S = Object.assign(fresh(), keep); app.S.goal.start = Date.now(); toast("Sample journey cleared"); } else { loadDemo(); toast("Sample journey loaded"); } save(); close(scr, { instant: true }); open("profile"); app.renderTab(app.tabName, true); };
  $("[data-ff]").onclick = () => { if (!S.active) return toast("No pause is running", "help"); const shift = S.active.end - Date.now() - 10e3; S.active.start -= shift; S.active.end -= shift; save(); toast("The active pause now ends in 10 seconds", "timer"); };
  $("[data-ms]").onclick = () => open("milestone", { days: 7 });
  $("[data-ob]").onclick = () => { closeAll(); open("onboarding"); };
  el.querySelectorAll("[data-sw]").forEach(b => b.onclick = () => {
    const k = b.dataset.sw;
    if (k === "dev") { app.dev = !app.dev; b.setAttribute("aria-checked", app.dev); return; }
    S.prefs[k] = !S.prefs[k]; b.setAttribute("aria-checked", S.prefs[k]); haptic();
    if (k === "reduced") document.documentElement.classList.toggle("rm", S.prefs.reduced);
    if (k === "appLock" && S.prefs.appLock) toast("Simulated: a real app would ask for Face ID here", "lock");
    if (k === "discreet") toast(S.prefs.discreet ? "Notifications will read like: “A moment for you”" : "Notifications may mention pauses and prayer", "bell");
    save(); app.renderTab(app.tabName, true);
  });
  return scr;
}

function storageSheet() {
  const S = app.S;
  sheet({
    title: "Where your journey is kept", html: `<div class="stack" data-o></div><p class="tiny" style="margin-top:14px">Elah never sends your entries to analytics or advertisers. ${isIOS ? "The iPhone app only connects to the internet when you talk freely with Ner, and then only to Anthropic." : app.native ? "The Android app only connects to the internet when you talk freely with Ner, and then only to Anthropic." : "Nothing is stored in this browser's local storage."}</p>`,
    mount: (s, cl) => {
      [["account", app.native ? "On this phone" : "On my Claude account", app.native ? "Encrypted with a key in your phone's secure hardware. Never leaves the device." : app.remote ? "Saved privately under your sign-in. Only you can read it. Not end-to-end encrypted." : "Not available in this view."], ["session", "Only this session", "Nothing is saved. Close the page and it's gone."]].forEach(([k, t, d]) => {
        const b = h(`<button class="list-opt" aria-pressed="${S.prefs.storage === k}"><span><b style="display:block;font-weight:600"></b><span class="tiny" style="display:block;margin-top:4px"></span></span><span class="tick">${icon("check")}</span></button>`);
        b.querySelector("b").textContent = t; b.querySelector(".tiny").textContent = d;
        if (k === "account" && !app.remote) b.disabled = true;
        b.onclick = async () => {
          if (k === S.prefs.storage) return cl();
          if (k === "session") { confirmSheet({ title: "Remove it from your account?", text: "Your journey will stay here until you close this page, then it's gone.", yes: "Remove from account", onYes: async () => { await wipeRemote(); S.prefs.storage = "session"; toast("Removed from your account"); app.renderTab(app.tabName, true); } }); cl(); return; }
          S.prefs.storage = "account"; save(); cl(); toast("Your journey is now kept on your account", "lock"); app.renderTab(app.tabName, true);
        };
        s.querySelector("[data-o]").append(b);
      });
    }
  });
}

function pinSheet() {
  sheet({
    title: "Lock your phone to Elah", html: `<p class="lede center" style="margin:-4px 0 18px">This works today, using your phone's own settings. Set it up once.</p>
    <div class="card" style="margin-bottom:10px"><b>iPhone · Guided Access</b><ol class="small" style="margin:10px 0 0;padding-left:18px;display:grid;gap:6px"><li>Settings → Accessibility → Guided Access → On.</li><li>Set a passcode a trusted friend chooses.</li><li>Open Elah, triple-click the side button, then Start. You can add a time limit.</li></ol></div>
    <div class="card"><b>Android · App pinning</b><ol class="small" style="margin:10px 0 0;padding-left:18px;display:grid;gap:6px"><li>Settings → Security → App pinning → On (the menu name varies by phone).</li><li>Turn on "Ask for PIN before unpinning".</li><li>Open Recents, tap Elah's icon, then Pin.</li></ol></div>
    <p class="tiny" style="margin-top:12px">Emergency calls stay available while either lock is on.</p>`
  });
}

export function protection() {
  if (isNative) return nativeProtection();
  const S = app.S, Pr = S.protect;
  const APPS = ["Social media apps", "Web browsers", "Video apps", "Games", "Dating apps", "Photo galleries"];
  const CATS = ["Adult content", "Social feeds", "Short-form video", "Image search"];
  const el = h(`<section class="view" aria-label="Protection settings"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Protection</span><span style="width:44px"></span></div>
   <div class="scroll pad" style="padding-bottom:40px">
    <div class="notice">${icon("help")}<span><b>Simulation.</b> This prototype can't block apps or websites. Your choices are saved and shown during pauses so you can see how the native app would work.</span></div>
    <div class="card" style="margin-top:16px;text-align:center;padding:26px 20px" data-status></div>
    <div data-rest></div>
   </div></section>`);
  const scr = { el }; wireBack(el, scr);
  const render = () => {
    const st = el.querySelector("[data-status]"), R = el.querySelector("[data-rest]");
    if (Pr.granted == null) {
      st.innerHTML = `<span class="badge lav" style="margin:0 auto 12px">${icon("shield")}</span><h2 class="h3">Choose what to step away from</h2><p class="small" style="margin:8px 0 18px">Elah needs permission to limit apps during a pause. On iPhone this uses Screen Time. On Android, the options depend on your phone.</p><button class="btn block" data-ask>Allow access</button>`;
      R.innerHTML = nativeNotes();
      st.querySelector("[data-ask]").onclick = permDialog; return;
    }
    if (Pr.granted === false) {
      st.innerHTML = `<span class="badge" style="margin:0 auto 12px">${icon("lock")}</span><h2 class="h3">Permission not given</h2><p class="small" style="margin:8px 0 18px">That's okay. Pauses, prayer and everything else still work. You can also lock your phone to Elah with your phone's own settings.</p><div class="stack"><button class="btn block" data-ask>Try again</button><button class="btn soft block" data-pin>Use Guided Access or App pinning</button></div>`;
      st.querySelector("[data-ask]").onclick = permDialog; st.querySelector("[data-pin]").onclick = pinSheet;
      R.innerHTML = nativeNotes(); return;
    }
    const n = Pr.apps.length + Pr.cats.length + Pr.sites.length;
    st.innerHTML = `<span class="badge lav" style="margin:0 auto 12px">${icon("shield")}</span><h2 class="h3">${n ? "Ready for your next pause" : "Nothing selected yet"}</h2><p class="small" style="margin:8px 0 0">${n ? `${n} item${n === 1 ? "" : "s"} would be limited for ${Pr.dur} minutes when you start a pause.` : "Choose apps or categories below."} Simulated: nothing is actually blocked.</p>`;
    R.innerHTML = `<div class="sect"><h3>Distracting apps</h3></div><div class="chips" data-a></div>
      <div class="sect"><h3>Websites and categories</h3></div><div class="chips" data-c></div><input class="box" id="pr-site" placeholder="Add a website, e.g. example.com" style="margin-top:12px">
      <div class="chips" data-s style="margin-top:10px"></div>
      <div class="sect"><h3>How long</h3></div><div class="seg" data-d><button data-v="30">30 min</button><button data-v="45">45 min</button><button data-v="60">60 min</button></div>
      <div class="sect"><h3>Always allowed</h3></div><p class="small" style="margin-top:-6px">Emergency calls are never blocked. These stay open too:</p><div class="chips" data-e></div>
      <div class="sect"><h3>Schedules</h3></div>${row("Night Guard", Pr.night ? "On · " + rangesLabel(Pr.nightHours) : "Off", "moon", "data-ng")}
      ${nativeNotes()}`;
    const chipset = (sel, opts, arr) => opts.forEach(o => { const b = h(`<button class="chip sm" aria-pressed="${arr.includes(o)}"></button>`); b.textContent = o; b.onclick = () => { const k = arr.indexOf(o); k < 0 ? arr.push(o) : arr.splice(k, 1); save(); render(); }; R.querySelector(sel).append(b); });
    chipset("[data-a]", APPS, Pr.apps); chipset("[data-c]", CATS, Pr.cats);
    Pr.sites.forEach(si => { const b = h(`<button class="chip sm" aria-pressed="true"></button>`); b.textContent = si + " ×"; b.onclick = () => { Pr.sites = Pr.sites.filter(x => x !== si); save(); render(); }; R.querySelector("[data-s]").append(b); });
    const inp = R.querySelector("#pr-site"); inp.onkeydown = e => { if (e.key === "Enter" && inp.value.trim()) { Pr.sites.push(inp.value.trim().replace(/^https?:\/\//, "").split("/")[0]); save(); render(); } };
    R.querySelectorAll("[data-d] button").forEach(b => { b.setAttribute("aria-pressed", +b.dataset.v === Pr.dur); b.onclick = () => { Pr.dur = +b.dataset.v; save(); render(); }; });
    ["Phone", "Messages", "Maps", "Bible app", "Music"].forEach(o => { const b = h(`<button class="chip sm" aria-pressed="${Pr.essentials.includes(o)}"></button>`); b.textContent = o; b.onclick = () => { const k = Pr.essentials.indexOf(o); k < 0 ? Pr.essentials.push(o) : Pr.essentials.splice(k, 1); save(); render(); }; R.querySelector("[data-e]").append(b); });
    R.querySelector("[data-ng]").onclick = () => open("nightguard");
  };
  function permDialog() {
    sheet({
      title: "“Elah” would like to access Screen Time", label: "Simulated permission dialog",
      html: `<p class="tiny center" style="margin:-6px 0 8px">Simulated permission prompt</p><p class="lede center" style="margin:0 0 20px">Providing access lets Elah limit the apps you choose during a pause. You can change this in Settings at any time.</p><div class="stack"><button class="btn block" data-y>Allow</button><button class="btn soft block" data-n>Don't Allow</button></div>`,
      mount: (s, cl) => { s.querySelector("[data-y]").onclick = () => { Pr.granted = true; save(); cl(); render(); }; s.querySelector("[data-n]").onclick = () => { Pr.granted = false; save(); cl(); render(); }; }
    });
  }
  render();
  return scr;
}
// Android: real screen pinning during pauses, with the phone's own consent prompt.
function nativeProtection() {
  if (isIOS) return iosProtection();
  const S = app.S, Pr = S.protect;
  if (Pr.pin == null) Pr.pin = false;
  const el = h(`<section class="view" aria-label="Protection"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Protection</span><span style="width:44px"></span></div>
   <div class="scroll pad" style="padding-bottom:40px">
    <div class="card" style="text-align:center;padding:26px 20px"><span class="badge lav" style="margin:0 auto 12px">${icon("lock")}</span><h2 class="h3">Lock Elah to the screen during a pause</h2><p class="small" style="margin:8px 0 0">When a pause starts, Android pins Elah so other apps can't open. The first time, your phone asks you to confirm.</p></div>
    ${sw("Pin the screen during pauses", "Uses Android's screen pinning", Pr.pin, "pin")}
    <div class="sect"><h3>Make it harder to undo</h3></div>
    <p class="small" style="margin-top:-6px">Unpinning normally means holding Back and Overview together. To make that ask for your PIN, turn on "Ask for PIN before unpinning". A trusted friend can set the PIN.</p>
    <button class="btn soft block" data-set style="margin-top:12px">Open screen pinning settings</button>
    <div class="sect"><h3>Good to know</h3></div>
    <div class="small" style="display:grid;gap:10px"><p style="margin:0">Pinning covers every other app, so there's no list to choose from.</p><p style="margin:0">Emergency calls stay available from the lock screen while the screen is pinned.</p><p style="margin:0">You can always end a pause early inside Elah. Ending it unpins the screen.</p><p style="margin:0">Elah doesn't use device-admin or accessibility access and never overrides your phone's security.</p></div>
   </div></section>`);
  const scr = { el }; wireBack(el, scr);
  el.querySelector("[data-sw]").onclick = e => { Pr.pin = !Pr.pin; e.currentTarget.setAttribute("aria-checked", Pr.pin); save(); haptic(); toast(Pr.pin ? "Pauses will pin the screen" : "Pauses won't pin the screen", "lock"); };
  el.querySelector("[data-set]").onclick = () => pin.settings();
  return scr;
}

// iPhone: Safe Mode (Screen Time) is the lock. Guided Access is there for locking to one app.
function iosProtection() {
  const el = h(`<section class="view" aria-label="Protection"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Protection</span><span style="width:44px"></span></div>
   <div class="scroll pad" style="padding-bottom:40px">
    <div class="card" style="text-align:center;padding:26px 20px"><span class="badge lav" style="margin:0 auto 12px">${icon("shield")}</span><h2 class="h3">Safe Mode is your lock</h2><p class="small" style="margin:8px 0 16px">It uses Apple's Screen Time to pause every app except Phone, Messages and the apps you choose, for 15 to 30 minutes.</p><button class="btn block" data-safe>Open Safe Mode</button></div>
    <div class="sect"><h3>Make it harder to undo</h3></div>
    <p class="small" style="margin-top:-6px">In Settings → Screen Time, choose "Lock Screen Time Settings" and let a trusted friend set the passcode. Then turning off Elah's Screen Time access needs their passcode.</p>
    <div class="sect"><h3>Lock to Elah only</h3></div>
    <p class="small" style="margin-top:-6px">Guided Access keeps the iPhone inside one app, with a time limit you set.</p>
    <button class="btn soft block" data-ga style="margin-top:12px">How to use Guided Access</button>
    <div class="sect"><h3>Good to know</h3></div>
    <div class="small" style="display:grid;gap:10px"><p style="margin:0">The Phone app and emergency calls are never blocked.</p><p style="margin:0">Safe Mode ends on time even if Elah is closed or the phone restarts.</p><p style="margin:0">Elah never sees which apps you use. Screen Time keeps that private.</p></div>
   </div></section>`);
  const scr = { el }; wireBack(el, scr);
  el.querySelector("[data-safe]").onclick = () => { close(scr, { instant: true }); open("safe"); };
  el.querySelector("[data-ga]").onclick = pinSheet;
  return scr;
}

const nativeNotes = () => `<details style="margin-top:24px"><summary class="small" style="min-height:44px;cursor:pointer;display:flex;align-items:center">How this works in the native app</summary>
  <div class="small" style="display:grid;gap:10px;padding-bottom:10px"><p style="margin:0"><b style="color:#fff">iPhone.</b> Apple's Screen Time APIs (Family Controls, Managed Settings and Device Activity) let an app apply shields to apps and web categories the person picks, on a schedule. They need the person's consent and a Family Controls entitlement that Apple must approve.</p>
  <p style="margin:0"><b style="color:#fff">Android.</b> There's no general app-blocking API for ordinary apps. Options include usage access with a full-screen reminder, a VPN-based web filter, or an Accessibility service, which Google Play only allows under strict policies. Whole-device lockdown is limited to managed devices.</p>
  <p style="margin:0"><b style="color:#fff">Always.</b> Emergency calling is never blocked, and nothing bypasses the phone's own security or the person's consent.</p></div></details>`;

export function nightguard() {
  const S = app.S, Pr = S.protect;
  const el = h(`<section class="view clockbg" aria-label="Night Guard"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Night Guard</span><span style="width:44px"></span></div>
   <div class="scroll pad" style="padding-bottom:40px"><h1 class="h1">Create space for peaceful nights.</h1><p class="lede" style="margin-top:10px">Choose your harder hours. Elah gets ready before they arrive.</p>
   <div data-c style="margin-top:20px"></div>
   ${sw("Night Guard", "Calm home screen, a reminder before it starts", Pr.night, "night")}
   <div data-auto></div>
   <div class="notice info" style="margin-top:16px">${icon("help")}<span>${isNative ? "Elah sends a quiet reminder 15 minutes before your guarded hours begin. With discreet notifications on, it only says “A moment for you”." : "In this prototype, Night Guard changes Elah's home screen during these hours. In the Android app it also sends a quiet reminder before they begin."}</span></div></div></section>`);
  const scr = { el }; wireBack(el, scr);
  el.querySelector("[data-c]").append(clock24(Pr.nightHours, v => { Pr.nightHours = v; save(); setNightGuard(Pr.night, v, S.prefs.discreet); }, { bgEl: el, label: "Tap or drag to set your guarded hours" }));
  const w = riskWindow(S), auto = h(`<div class="setrow"><span class="tx"><b>Follow my patterns</b><span></span></span><button class="switch" role="switch" aria-checked="${!!S.prefs.autoGuard}" aria-label="Follow my patterns"></button></div>`);
  auto.querySelector(".tx span").textContent = w ? `Elah adds your hardest hours (${w.range}) when it notices them. It never removes hours you chose.` : "When Elah notices your hardest hours, it adds them here. It never removes hours you chose.";
  auto.querySelector("button").onclick = e => {
    S.prefs.autoGuard = !S.prefs.autoGuard; e.currentTarget.setAttribute("aria-checked", S.prefs.autoGuard);
    const g = syncNightGuard(S); save();
    if (g) { setNightGuard(true, Pr.nightHours, S.prefs.discreet); toast("Added " + g.label, "moon"); close(scr, { instant: true }); open("nightguard"); }
  };
  el.querySelector("[data-auto]").append(auto);
  el.querySelector("[data-sw]").onclick = e => { Pr.night = !Pr.night; e.currentTarget.setAttribute("aria-checked", Pr.night); save(); setNightGuard(Pr.night, Pr.nightHours, S.prefs.discreet); toast(Pr.night ? "Night Guard is on" : "Night Guard is off", "moon"); };
  return scr;
}

export function help() {
  const el = h(`<section class="view" aria-label="Get help now"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Get help now</span><span style="width:44px"></span></div>
   <div class="scroll pad" style="padding-bottom:40px"><h1 class="h1">You don't have to carry this alone.</h1>
   <div class="notice" style="margin-top:18px">${icon("phone")}<span>If you're in danger, or thinking about harming yourself, call your local emergency number now: <b>911</b> (US and Canada), <b>999</b> (UK), <b>112</b> (EU and many other countries).</span></div>
   <div class="card" style="margin-top:12px"><b>Crisis lines</b><div class="small" style="display:grid;gap:8px;margin-top:10px"><span>US: call or text <b style="color:#fff">988</b> (Suicide &amp; Crisis Lifeline)</span><span>UK and Ireland: <b style="color:#fff">116 123</b> (Samaritans)</span><span>Elsewhere: findahelpline.com lists free lines by country</span></div></div>
   <div class="card" style="margin-top:12px"><b>Talking to someone</b><p class="small" style="margin:8px 0 0">A licensed counsellor, a pastor or a trusted friend can help in ways an app can't. Elah isn't a medical or therapy service.</p></div>
   <button class="btn block" data-p style="margin-top:20px">Start a 30-minute pause</button></div></section>`);
  const scr = { el }; wireBack(el, scr);
  el.querySelector("[data-p]").onclick = () => { close(scr, { instant: true }); open("rescue"); };
  return scr;
}

export function about() {
  const el = h(`<section class="view" aria-label="About Elah"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span style="width:44px"></span><span style="width:44px"></span></div>
   <div class="scroll pad center" style="padding-bottom:40px">${mark(56)}<div style="margin-top:10px">${wordmark(64)}</div><p class="small" style="margin-top:6px">Where Giants Fall.</p>
   <div class="card" style="margin-top:28px;text-align:left"><p class="label" style="margin:0 0 8px">Why “Elah”</p><p style="margin:0">The Valley of Elah is where David, small and outmatched, stood his ground against a giant. Elah is a place to stand firm, one moment at a time.</p><p class="verse" style="font-size:18px;margin-top:14px">“And Saul and the men of Israel were gathered together, and pitched by the valley of Elah…”</p><div class="ref">1 Samuel 17:2 · KJV</div></div>
   <div class="card" style="margin-top:12px;text-align:left"><p class="label" style="margin:0 0 8px">The mark</p><p style="margin:0">An open ring of light with one bright point resting in the gap, like a held breath. It's the Living Orb at rest.</p><div class="row" style="margin-top:16px;gap:14px"><span class="appicon">${mark(40)}</span><span class="small">The app icon carries no words, so the app stays private on your home screen.</span></div></div>
   <div class="card" style="margin-top:12px;text-align:left"><div class="row" style="gap:14px">${ner("encourage", 64)}<p style="margin:0;flex:1">Ner means “lamp” in Hebrew. “Thy word is a lamp unto my feet” (Psalm 119:105). Ner is an AI companion: its replies are written by Claude, made by Anthropic. Without a connection, Ner offers guided conversations. Ner isn't a therapist, a doctor or a voice for God.</p></div></div>
   <p class="tiny" style="margin-top:20px">Elah supports personal goals and convictions. It isn't a medical service and doesn't promise a cure.</p></div></section>`);
  const scr = { el }; wireBack(el, scr); return scr;
}

// Realistic, clearly labelled sample journey for testing populated states
export function loadDemo() {
  const S = app.S, now = Date.now(), d = n => now - n * DAY;
  const at = (days, hr, mi = 0) => { const t = new Date(startOfDay(d(days))); t.setHours(hr, mi); return t.getTime(); };
  S.demo = true; S.created = d(26); S.onboarded = true;
  if (!S.profile.triggers.length) Object.assign(S.profile, { name: S.profile.name || "Joshua", motives: ["My relationship with God", "My future"], triggers: ["Loneliness", "Late nights", "Social media"], hours: [22, 23, 0], grounding: ["Prayer", "Going outside", "Talking to someone"], faith: ["Daily Bible verses", "Guided prayers"], message: "Remember why you started. You wanted peace, and the freedom to choose.", partner: { name: "Marcus", role: "Friend" } });
  S.setbacks = [{ id: uid(), at: at(12, 23, 40), trigger: "Loneliness", restarted: true, answers: { before: "Alone, scrolling late", help: "Phone out of the bedroom" } }];
  S.goal = { start: startOfDay(d(11)), best: 13 * DAY, restarts: 1 };
  S.sessions = []; S.checkins = []; S.journal = []; S.wins = []; S.prayers = [];
  const pausePlan = [[1, 23, 10, "passed", ["breathe", "pray"]], [2, 22, 30, "control", ["breathe", "plan"]], [4, 23, 50, "passed", ["pray", "word"]], [5, 0, 20, "control", ["breathe", "pray"]], [7, 22, 45, "passed", ["plan"]], [9, 23, 5, "passed", ["breathe", "pray"]], [10, 15, 30, "okay", ["breathe"], false], [13, 22, 15, "control", ["word"]], [16, 23, 30, "passed", ["pray", "plan"]], [19, 21, 50, "passed", ["breathe"]]];
  pausePlan.forEach(([dd, hh, mm, out, modes, done = true]) => { const t = at(dd, hh, mm); S.sessions.push({ id: uid(), at: t, end: t + (done ? 30 : 9) * 60e3, secs: (done ? 30 : 9) * 60, done, outcome: out, modes, did: modes.includes("plan") ? ["Step outside for a short walk. Notice the air and the sky."] : [], kind: "pause" }); });
  S.sessions.push({ id: uid(), at: at(3, 13, 10), end: at(3, 13, 11), secs: 60, done: true, outcome: "reset", modes: ["breathe"], kind: "reset" });
  const ck = [[0, 9, "hopeful", 1, []], [1, 22, "lonely", 2, ["Loneliness", "Late nights"]], [2, 18, "stressed", 2, ["Stress"]], [3, 8, "peaceful", 0, []], [4, 23, "tempted", 3, ["Loneliness", "Social media"]], [5, 21, "bored", 1, ["Boredom"]], [6, 10, "content", 0, []], [8, 22, "lonely", 2, ["Loneliness"]], [9, 23, "tempted", 2, ["Late nights"]], [11, 19, "anxious", 2, ["Anxiety"]], [13, 22, "exhausted", 2, ["Fatigue", "Late nights"]], [15, 12, "happy", 0, []]];
  ck.forEach(([dd, hh, e, i, tr]) => S.checkins.push({ id: uid(), at: at(dd, hh, 5), emotion: e, intensity: i, triggers: tr }));
  [[0, 8, "morning", "Choosing peace today", "I want to put my phone away by ten tonight and actually read before bed."], [1, 23, "trigger", "Late again", "It started when I was scrolling in bed. I felt lonely after a quiet day. Next time: phone in the kitchen."], [4, 21, "prayer", "", "Lord, thank You that I'm not alone in this. Help me reach out instead of hiding."], [6, 20, "evening", "A good day", "Walked with Marcus after work. Didn't feel the pull much at all."], [12, 9, "letter", "To me, a month from now", "I hope you remember the nights you chose to wait it out. They were worth it."]]
    .forEach(([dd, hh, type, title, body]) => S.journal.push({ id: uid(), at: at(dd, hh, 15), type, title, body }));
  S.wins = [{ id: uid(), at: at(2, 22, 50), text: "Closed the app and texted Marcus instead." }, { id: uid(), at: at(7, 23, 30), text: "Left my phone in the kitchen overnight." }];
  S.prayers = [{ id: uid(), at: at(5, 0, 25), label: "Prayer in a hard moment", secs: 180 }];
  S.intentions = [0, 1, 2, 3, 4].map(n => ({ day: new Date(d(n)).toISOString().slice(0, 10), text: "Phone away by 10 PM", at: d(n) }));
  S.saved = ["1co10-13", "lam3-22"];
  S.celebrated = [7];
  S.ach = {};
  app.quiet = true; checkAchievements(); app.quiet = false;
}
