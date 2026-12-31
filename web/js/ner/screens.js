// Ner's home and supporting screens.
import { app, h, esc, save, open, close, toast, sheet, wireBack, confirmSheet, fmtDate, relDay, hourLabel } from "../core.js";
import { icon } from "../art.js";
import { N, MEM_KINDS, remember, forget, forgetAll, deleteConvo, deleteAllConvos } from "./state.js";
import { NerOrb } from "./orb.js";
import { STONES, STONE_KEYS, stoneOrbit, stoneSVG } from "./stones.js";
import { ACTIONS } from "./tools.js";
import { voice } from "./voice.js";
import { provider } from "./brain.js";
import { lookup } from "./bible.js";
import { nativeAI, isNative, isIOS } from "../native.js";
import { editSheet } from "./talk.js";
import { riskWindow } from "../insights.js";

const NAT = window.ElahNative;
const sw = (t, s, on, key) => `<div class="setrow"><span class="tx"><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ""}</span><button class="switch" role="switch" aria-checked="${!!on}" data-sw="${key}" aria-label="${esc(t)}"></button></div>`;
const row = (t, s, ic, attr) => `<button class="setrow" ${attr}><span class="badge sm">${icon(ic)}</span><span class="tx"><b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ""}</span>${icon("next")}</button>`;
const seg = (key, opts, val) => `<div class="seg" role="radiogroup" data-seg="${key}">${opts.map(([v, l]) => `<button role="radio" aria-checked="${v === val}" data-v="${v}">${esc(l)}</button>`).join("")}</div>`;
function wireSeg(root, onPick) { root.querySelectorAll("[data-seg]").forEach(g => g.querySelectorAll("button").forEach(b => b.onclick = () => { g.querySelectorAll("button").forEach(x => x.setAttribute("aria-checked", x === b)); onPick(g.dataset.seg, b.dataset.v); })); }

// ================================================================================================
// NER HOME
export function nerhome() {
  const S = app.S, n = N(S);
  if (!n.setup) return nermeet({ then: "home" });
  const el = h(`<section class="view nerhome clockbg" aria-label="Ner">
    <div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600;letter-spacing:.18em">NER</span><button class="iconbtn" data-set aria-label="Ner settings">${icon("edit")}</button></div>
    <div class="scroll pad" style="padding-bottom:40px">
      <p class="tiny center" style="margin:0">A light for your journey</p>
      <div data-orbit style="margin-top:6px"></div>
      <p class="small center" data-hint style="margin:4px auto 0;max-width:30ch;min-height:22px"></p>
      <div class="row" style="gap:10px;margin-top:14px"><button class="btn block" data-call style="flex:1">${icon("phone")} Call Ner</button><button class="btn soft block" data-talk style="flex:1">${icon("chat")} Message</button></div>
      <div class="sect"><h3>How would you like Ner to help?</h3></div>
      <div class="ner-modes" data-modes></div>
      <div data-recent></div>
      <div class="sect"><h3>Ner and you</h3></div>
      <div class="card" style="padding:4px 18px">
        ${row("What Ner knows about me", n.memory ? `${n.memories.length} thing${n.memories.length === 1 ? "" : "s"} remembered` : "Memory is off", "person", "data-mem")}
        ${row("Check-ins", n.checkins.on ? n.checkins.slots.length + " a day · discreet" : "Only when I reach out", "bell", "data-chk")}
        ${row("Personal insights", "Your patterns and weekly summary", "map", "data-ins")}
        ${row("Private conversation", "Nothing is saved, memory isn't used", "lock", "data-priv")}
        ${row("All conversations", n.convos.length ? n.convos.length + " on this phone" : "None kept yet", "list", "data-hist")}
        ${row("Guided conversation", "Works offline, no AI", "chat", "data-guided")}
      </div>
      <p class="tiny center" style="margin-top:16px">Ner is an AI companion. Replies are written by Claude. Ner isn't a therapist, a doctor or a voice for God.</p>
    </div></section>`);
  const canvasWrap = h(`<div class="orbwrap" style="width:100%;height:100%"><canvas></canvas></div>`);
  const orbit = stoneOrbit(canvasWrap, { size: Math.min(330, innerWidth - 40), onPick: k => open("nerstone", { key: k }) });
  el.querySelector("[data-orbit]").append(orbit.el);
  const orb = new NerOrb(canvasWrap.querySelector("canvas"), { state: "idle", scale: .24 });
  const scr = { el, destroy: () => { orb.destroy(); orbit.destroy(); } };
  wireBack(el, scr);
  const hint = el.querySelector("[data-hint]"), w = riskWindow(S), hr = new Date().getHours();
  hint.textContent = S.active ? "You're in a Valley session. Ner can stay with you." : w && w.hours.includes(hr) ? "This is often a harder time for you. I'm here." : "Tap a stone, or just start talking.";
  const M = el.querySelector("[data-modes]");
  [["listener", "Listen", "Just hear me out", "listen"], ["coach", "Coach me", "Practical next steps", "check"], ["faith", "Faith", "Scripture and prayer", "pray"], ["rescue", "Urge now", "Get through this moment", "breath"], ["analyst", "My patterns", "Understand what I've recorded", "map"], ["reflection", "Reflect", "Process what happened", "moon"]]
    .forEach(([k, t, s, ic]) => { const b = h(`<button class="ner-mode"><span class="badge sm">${icon(ic)}</span><b></b><span class="tiny"></span></button>`); b.querySelector("b").textContent = t; b.querySelector(".tiny").textContent = s; b.onclick = () => open("nertalk", { mode: k }); M.append(b); });
  const recent = n.convos.slice(0, 3);
  if (recent.length) {
    const R = el.querySelector("[data-recent]"); R.innerHTML = `<div class="sect"><h3>Recent</h3></div><div class="card" style="padding:4px 18px" data-l></div>`;
    recent.forEach(c => { const b = h(row(c.title || "Conversation", relDay(c.updated) + (c.kind === "call" ? " · call" : ""), c.kind === "call" ? "phone" : "chat", "")); b.onclick = () => open("nertalk", { id: c.id }); R.querySelector("[data-l]").append(b); });
  }
  el.querySelector("[data-call]").onclick = () => open("nercall");
  el.querySelector("[data-talk]").onclick = () => open("nertalk");
  el.querySelector("[data-set]").onclick = () => open("nersettings");
  el.querySelector("[data-mem]").onclick = () => open("nermemory");
  el.querySelector("[data-chk]").onclick = () => open("nercheckins");
  el.querySelector("[data-ins]").onclick = () => { close(scr, { instant: true }); app.renderTab("map"); };
  el.querySelector("[data-priv]").onclick = () => open("nertalk", { priv: true });
  el.querySelector("[data-hist]").onclick = () => open("nerhistory");
  el.querySelector("[data-guided]").onclick = () => open("chat");
  return scr;
}

// ================================================================================================
// MEET NER: identity → personalise → voice → memory & privacy → check-ins
export function nermeet({ then = "home" } = {}) {
  const S = app.S, n = N(S);
  const el = h(`<section class="view nermeet clockbg" aria-label="Meet Ner"><div class="top"><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button><span class="tiny" data-step></span><span style="width:44px"></span></div><div class="scroll pad" data-b style="padding-bottom:40px"></div></section>`);
  const B = el.querySelector("[data-b]"), stepEl = el.querySelector("[data-step]");
  let orb = null;
  const scr = { el, destroy: () => orb?.destroy() };
  wireBack(el, scr);
  const steps = [meet, personal, voiceStep, memory, checkins];
  let i = 0;
  const go = k => { orb?.destroy(); orb = null; i = k; stepEl.textContent = i ? `${i} of ${steps.length - 1}` : ""; B.innerHTML = ""; B.scrollTop = 0; steps[i](); };
  const next = () => (i + 1 < steps.length ? go(i + 1) : finish());
  function finish() {
    n.setup = true; save(); syncCheckins();
    close(scr, { instant: true });
    if (then === "home") open("nerhome"); else if (then === "call") open("nercall"); else open("nertalk");
  }
  function meet() {
    B.innerHTML = `<div class="center rise"><div class="orbwrap" style="width:240px;height:240px;margin:0 auto"><canvas></canvas></div>
      <p class="label" style="margin-top:6px">Meet</p><h1 class="display" style="margin-top:4px;letter-spacing:.08em">NER</h1>
      <p class="lede" style="margin:12px auto 0;max-width:31ch">A light for your journey. Ner is an AI companion you can call or message, any time, about anything you're carrying.</p>
      <div class="vcard" style="margin:22px auto 0;text-align:center;max-width:none"><p>Thy word is a lamp unto my feet, and a light unto my path.</p><div class="ref">Psalm 119:105 · KJV · Scripture</div></div>
      <ul class="small ner-facts"><li><b>Ner is an AI,</b> not a person, a therapist or a voice for God. Replies are written by Claude, made by Anthropic.</li><li><b>You stay in control.</b> Ner only remembers what you approve, and you can delete anything.</li><li><b>Ner points you to people, too:</b> someone you trust, your church, or a professional.</li></ul>
      <label class="row ner-adult" style="gap:12px;margin-top:16px;text-align:left"><input type="checkbox" data-a ${n.adult ? "checked" : ""}><span class="small">I'm 18 or older. Elah is designed for adults.</span></label>
      <button class="btn block" style="margin-top:18px" data-n disabled>Get to know Ner</button></div>`;
    orb = new NerOrb(B.querySelector("canvas"), { state: "idle", scale: .3 });
    const a = B.querySelector("[data-a]"), b = B.querySelector("[data-n]"); b.disabled = !a.checked;
    a.onchange = () => { b.disabled = !a.checked; };
    b.onclick = () => { n.adult = true; save(); next(); };
  }
  function personal() {
    B.innerHTML = `<div class="fade"><h1 class="h1">How should Ner talk with you?</h1><p class="lede" style="margin-top:8px">You can change any of this later.</p>
      <p class="label" style="margin-top:22px">What should Ner call you?</p><input class="box" data-name maxlength="30" placeholder="Your first name or a nickname" autocomplete="off">
      <p class="label" style="margin-top:20px">Support</p>${seg("faith", [["faith", "Faith-based"], ["both", "Both"], ["practical", "Practical"]], n.faith)}
      <p class="label" style="margin-top:20px">Language</p>${seg("lang", [["match", "Match me"], ["standard", "Standard English"], ["nigerian", "Nigerian English"], ["pidgin", "Pidgin welcome"]], n.lang)}
      <p class="label" style="margin-top:20px">Ner's manner</p>${seg("tone", [["calm", "Calm"], ["warm", "Warm"], ["gentle", "Gentle"], ["direct", "Direct"]], n.tone)}
      <p class="label" style="margin-top:20px">Reply length</p>${seg("length", [["short", "Short"], ["balanced", "Balanced"], ["deeper", "Deeper"]], n.length)}
      <button class="btn block" style="margin-top:26px" data-n>Continue</button></div>`;
    const nm = B.querySelector("[data-name]"); nm.value = S.profile.name || "";
    wireSeg(B, (k, v) => { n[k] = v; save(); });
    B.querySelector("[data-n]").onclick = () => { if (nm.value.trim()) S.profile.name = nm.value.trim(); save(); next(); };
  }
  function voiceStep() { B.append(voicePicker(() => next())); }
  function memory() {
    B.innerHTML = `<div class="fade"><h1 class="h1">Your privacy, your call.</h1>
      <div class="card" style="margin-top:20px;padding:4px 18px">
        ${sw("Let Ner remember helpful things", "Ner asks before saving anything, like “a walk usually helps”. You can see, edit and delete it all.", n.memory, "memory")}
        ${sw("Keep conversations on this phone", "So you can come back to them. Calls are never kept unless you choose. Private conversations are never kept.", n.history, "history")}
      </div>
      <div class="notice info" style="margin-top:16px">${icon("help")}<span>To write a reply, Ner sends your recent messages and a short context (your preferences, plan, patterns${n.memory ? " and memories" : ""}) to Anthropic${nativeAI.available() ? ", directly from this phone, using your own Claude key. Anthropic keeps API messages for up to 30 days, then deletes them, and doesn't train on them" : ""}. Your journal is never sent. No audio is ever recorded or sent: on calls, your words become text on this phone first.</span></div>
      <button class="btn block" style="margin-top:22px" data-n>Continue</button></div>`;
    B.querySelectorAll("[data-sw]").forEach(b => b.onclick = () => { const k = b.dataset.sw; n[k] = !n[k]; b.setAttribute("aria-checked", n[k]); save(); });
    B.querySelector("[data-n]").onclick = next;
  }
  function checkins() { B.append(checkinPicker(() => finish(), true)); }
  go(0);
  return scr;
}

// ================================================================================================
// VOICE
function voicePicker(onDone) {
  const n = N(), list = voice.voices(), caps = voice.caps();
  const wrap = h(`<div class="fade"><h1 class="h1">Choose Ner's voice</h1><p class="lede" style="margin-top:8px">These are the voices on your phone. Tap one to hear it.</p><div class="stack" data-v style="margin-top:18px;gap:8px"></div>
    <p class="label" style="margin-top:20px">Speaking pace</p>${seg("rate", [["0.85", "Slower"], ["1", "Natural"], ["1.1", "A little faster"]], String(n.voice.rate))}
    ${caps.listen ? "" : `<div class="notice info" style="margin-top:16px">${icon("help")}<span>Voice calls need speech recognition, which isn't available here. You can still message Ner.</span></div>`}
    <p class="tiny" style="margin-top:14px">${isIOS ? "More natural voices: iPhone Settings → Accessibility → Spoken Content → Voices → English. Look for “Enhanced” or “Premium”, and Nigerian, British, Canadian or American English." : isNative ? "More voices: Android Settings → Accessibility → Text-to-speech → Install voice data. Google offers Nigerian, British, Canadian and American English." : "Voices depend on your browser and device."}</p>
    <button class="btn block" style="margin-top:20px" data-n>${onDone ? "Continue" : "Done"}</button></div>`);
  const V = wrap.querySelector("[data-v]");
  const accent = l => ({ "en-NG": "Nigerian English", "en-GB": "British English", "en-CA": "Canadian English", "en-US": "American English", "en-AU": "Australian English", "en-IE": "Irish English", "en-IN": "Indian English", "en-ZA": "South African English" })[String(l).replace("_", "-")] || l;
  const rank = v => (/(premium|enhanced|neural|natural)/i.test(v.name + v.quality) ? 0 : 1) + (["en-NG", "en-GB", "en-US", "en-CA"].includes(String(v.lang).replace("_", "-")) ? 0 : .5);
  const shown = list.sort((a, b) => rank(a) - rank(b)).slice(0, 14);
  if (!shown.length) V.innerHTML = `<p class="small">This device didn't list any voices. Ner will use the default voice.</p>`;
  shown.forEach(v => {
    const b = h(`<button class="setrow voice-row" aria-pressed="${n.voice.id === v.id}"><span class="tx"><b></b><span></span></span>${icon("play")}</button>`);
    b.querySelector("b").textContent = v.name; b.querySelector(".tx span").textContent = accent(v.lang) + (v.quality ? " · " + v.quality : "");
    b.onclick = () => { n.voice.id = v.id; save(); V.querySelectorAll(".voice-row").forEach(x => x.setAttribute("aria-pressed", x === b)); voice.preview(v.id); };
    V.append(b);
  });
  wireSeg(wrap, (k, v) => { n.voice.rate = +v; save(); voice.hush(); voice.say("This is how I'll sound.", { voice: n.voice.id, rate: +v }); });
  wrap.querySelector("[data-n]").onclick = () => { voice.hush(); onDone?.(); };
  return wrap;
}
export function nervoice() {
  const el = h(`<section class="view" aria-label="Ner's voice"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Voice</span><span style="width:44px"></span></div><div class="scroll pad" data-b style="padding-bottom:40px"></div></section>`);
  const scr = { el, destroy: () => voice.hush() }; wireBack(el, scr);
  el.querySelector("[data-b]").append(voicePicker(() => close(scr)));
  return scr;
}

// ================================================================================================
// WHAT NER KNOWS ABOUT ME
export function nermemory() {
  const S = app.S, n = N(S);
  const el = h(`<section class="view" aria-label="What Ner knows about me"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">What Ner knows</span><span style="width:44px"></span></div><div class="scroll pad" data-b style="padding-bottom:40px"></div></section>`);
  const scr = { el }; wireBack(el, scr);
  const B = el.querySelector("[data-b]");
  function render() {
    B.innerHTML = `<h1 class="h1">What Ner knows about you</h1><p class="lede" style="margin-top:8px">Only what you approved. Ner never saves anything without asking, and it's kept on this phone.</p>
      <div class="card" style="margin-top:18px;padding:4px 18px">${sw("Long-term memory", n.memory ? "On. Ner can ask to remember helpful things." : "Off. Ner forgets everything when a conversation ends.", n.memory, "memory")}</div>
      <div data-l style="margin-top:14px"></div>
      <div class="stack" style="margin-top:16px"><button class="btn soft block" data-add>${icon("plus")} Tell Ner something to remember</button>${n.memories.length ? `<button class="btn soft block" data-clr style="color:var(--coral)">Clear everything Ner remembers</button>` : ""}</div>
      <div class="sect"><h3>Also used, from your plan</h3></div>
      <p class="small" style="margin-top:0">Your name, what matters to you, triggers and what helps, from your plan; and patterns Elah counted from your pauses and check-ins. <button class="link" data-plan style="display:inline">Edit your plan</button></p>
      <div class="sect"><h3>Never sent to Ner</h3></div><p class="small" style="margin-top:0">Your journal entries, setback reflections, and audio from calls.</p>`;
    const L = B.querySelector("[data-l]");
    if (!n.memories.length) L.innerHTML = `<p class="small" style="color:var(--ink3)">Nothing remembered yet.</p>`;
    const groups = {}; n.memories.forEach(m => (groups[m.kind] ||= []).push(m));
    Object.entries(groups).forEach(([k, ms]) => {
      const g = h(`<div style="margin-bottom:14px"><p class="label" style="margin:0 0 6px"></p><div class="card" style="padding:4px 16px" data-g></div></div>`);
      g.querySelector(".label").textContent = MEM_KINDS[k] || "Notes";
      ms.forEach(m => {
        const r = h(`<div class="setrow mem-row"><span class="tx"><b style="font-weight:400"></b><span></span></span><button class="iconbtn" data-e aria-label="Edit">${icon("edit")}</button><button class="iconbtn" data-d aria-label="Delete">${icon("trash")}</button></div>`);
        r.querySelector("b").textContent = m.text; r.querySelector(".tx span").textContent = fmtDate(m.at);
        r.querySelector("[data-e]").onclick = () => editSheet("Edit", m.text, t => { m.text = t.slice(0, 240); save(); render(); });
        r.querySelector("[data-d]").onclick = () => { forget(m.id); toast("Forgotten"); render(); };
        g.querySelector("[data-g]").append(r);
      });
      L.append(g);
    });
    B.querySelector("[data-sw]").onclick = () => {
      if (n.memory) confirmSheet({ title: "Turn off memory?", text: "Ner will stop using what it remembers. Keep the saved items, or clear them too?", yes: "Turn off and clear", no: "Turn off, keep them", danger: true, onYes: () => { n.memory = false; forgetAll(); render(); }, onNo: () => { n.memory = false; save(); render(); } });
      else { n.memory = true; save(); render(); }
    };
    B.querySelector("[data-add]").onclick = () => { if (!n.memory) { n.memory = true; save(); } editSheet("Something Ner should remember", "", t => { remember(t); render(); }, { placeholder: "e.g. Prayer and a walk usually help me most" }); };
    B.querySelector("[data-clr]")?.addEventListener("click", () => confirmSheet({ title: "Clear everything?", text: "Ner will forget everything it remembers about you. This can't be undone.", yes: "Clear all", danger: true, onYes: () => { forgetAll(); render(); } }));
    B.querySelector("[data-plan]").onclick = () => open("onboarding", { edit: true });
  }
  render();
  return scr;
}

// ================================================================================================
// CONVERSATIONS
export function nerhistory() {
  const n = N();
  const el = h(`<section class="view" aria-label="Conversations"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Conversations</span><span style="width:44px"></span></div><div class="scroll pad" data-b style="padding-bottom:40px"></div></section>`);
  const scr = { el }; wireBack(el, scr);
  const B = el.querySelector("[data-b]");
  function render() {
    B.innerHTML = `<div class="card" style="padding:4px 18px">${sw("Keep conversations on this phone", "Private conversations and calls are never kept unless you choose.", n.history, "history")}</div><div data-l style="margin-top:14px"></div>${n.convos.length ? `<button class="btn soft block" data-all style="margin-top:14px;color:var(--coral)">Delete all conversations</button>` : ""}`;
    const L = B.querySelector("[data-l]");
    if (!n.convos.length) L.innerHTML = `<p class="small" style="color:var(--ink3)">No conversations kept.</p>`;
    n.convos.forEach(c => {
      const r = h(`<div class="setrow"><button class="tx" style="text-align:left" data-o><b></b><span></span></button><button class="iconbtn" data-d aria-label="Delete conversation">${icon("trash")}</button></div>`);
      r.querySelector("b").textContent = c.title || "Conversation"; r.querySelector(".tx span").textContent = relDay(c.updated) + " · " + c.msgs.filter(m => m.role === "user").length + " messages" + (c.kind === "call" ? " · call" : "");
      r.querySelector("[data-o]").onclick = () => open("nertalk", { id: c.id });
      r.querySelector("[data-d]").onclick = () => { deleteConvo(c.id); toast("Deleted"); render(); };
      L.append(r);
    });
    B.querySelector("[data-sw]").onclick = () => { n.history = !n.history; save(); render(); };
    B.querySelector("[data-all]")?.addEventListener("click", () => confirmSheet({ title: "Delete all conversations?", text: "They'll be removed from this phone. This can't be undone.", yes: "Delete all", danger: true, onYes: () => { deleteAllConvos(); render(); } }));
  }
  render();
  return scr;
}

// ================================================================================================
// CHECK-INS (proactive, opt-in, discreet)
const SLOTS = [["morning", "Morning encouragement", 8], ["afternoon", "Afternoon reflection", 14], ["evening", "Evening conversation", 19], ["bedtime", "Before-bed support", 22]];
export const CHECKIN_TEXT = { morning: "A moment for yourself?", afternoon: "Time for a short pause?", evening: "Ready for your evening reflection?", bedtime: "Would you like to talk?", custom: "A moment for yourself?" };
function checkinPicker(onDone, onboarding = false) {
  const S = app.S, n = N(S), C = n.checkins, w = riskWindow(S);
  const wrap = h(`<div class="fade"><h1 class="h1">${onboarding ? "Would you like me to check in on you?" : "Check-ins from Ner"}</h1>
    <p class="lede" style="margin-top:8px">During the moments you find hardest, or whenever suits you. Notifications are always discreet, like “A moment for yourself?”, and never mention what Elah is for.</p>
    <div class="card" style="margin-top:18px;padding:4px 18px" data-s></div>
    ${w ? `<button class="pill" data-risk style="margin-top:12px">${icon("sparkle")}<span>Add one before your harder time (${hourLabel((w.start + 23) % 24)})</span></button>` : ""}
    <p class="label" style="margin-top:20px">At most</p>${seg("max", [["1", "1 a day"], ["2", "2 a day"], ["3", "3 a day"]], String(C.max))}
    <p class="tiny" style="margin-top:12px">Quiet hours: ${hourLabel(C.quiet[0])} to ${hourLabel(C.quiet[1])}, except a before-bed check-in you choose. ${isNative ? "" : "Check-in notifications need the Elah phone app."}</p>
    <div class="stack" style="margin-top:20px"><button class="btn block" data-n>${onboarding ? "Continue" : "Done"}</button>${onboarding ? `<button class="link" data-none>Only when I reach out</button>` : C.on ? `<button class="link" data-off>Turn off all check-ins</button>` : ""}</div></div>`);
  const L = wrap.querySelector("[data-s]");
  const has = k => C.slots.some(s => s.k === k);
  function render() {
    L.innerHTML = SLOTS.map(([k, l, hr]) => sw(l, hourLabel(C.slots.find(s => s.k === k)?.h ?? hr), has(k), k)).join("") + C.slots.filter(s => s.k === "custom").map(s => sw("Custom", hourLabel(s.h), true, "c" + s.h)).join("");
    L.querySelectorAll("[data-sw]").forEach(b => b.onclick = () => {
      const k = b.dataset.sw;
      if (k.startsWith("c")) C.slots = C.slots.filter(s => !(s.k === "custom" && s.h === +k.slice(1)));
      else if (has(k)) C.slots = C.slots.filter(s => s.k !== k);
      else C.slots.push({ k, h: SLOTS.find(s => s[0] === k)[2] });
      C.on = C.slots.length > 0; save(); render();
    });
  }
  render();
  wrap.querySelector("[data-risk]")?.addEventListener("click", e => { const hh = (w.start + 23) % 24; if (!C.slots.some(s => s.h === hh)) C.slots.push({ k: "custom", h: hh }); C.on = true; save(); render(); e.currentTarget.remove(); });
  wireSeg(wrap, (k, v) => { C.max = +v; save(); });
  wrap.querySelector("[data-n]").onclick = () => { C.on = C.slots.length > 0; save(); syncCheckins(); onDone?.(); };
  wrap.querySelector("[data-none]")?.addEventListener("click", () => { C.slots = []; C.on = false; save(); syncCheckins(); onDone?.(); });
  wrap.querySelector("[data-off]")?.addEventListener("click", () => { C.slots = []; C.on = false; save(); syncCheckins(); toast("Check-ins are off", "bell"); onDone?.(); });
  return wrap;
}
export function nercheckins() {
  const el = h(`<section class="view" aria-label="Check-ins"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Check-ins</span><span style="width:44px"></span></div><div class="scroll pad" data-b style="padding-bottom:40px"></div></section>`);
  const scr = { el }; wireBack(el, scr);
  el.querySelector("[data-b]").append(checkinPicker(() => close(scr)));
  return scr;
}
/** Tell the phone which discreet reminders to schedule. Respects quiet hours and the daily limit. */
export function syncCheckins() {
  const S = app.S, n = N(S), C = n.checkins;
  const inQuiet = hh => { const [a, b] = C.quiet; return a > b ? hh >= a || hh < b : hh >= a && hh < b; };
  const slots = C.on ? C.slots.filter(s => s.k === "bedtime" || !inQuiet(s.h)).sort((a, b) => a.h - b.h).slice(0, C.max) : [];
  try { NAT?.setCheckins?.(JSON.stringify({ on: slots.length > 0, discreet: true, slots: slots.map(s => ({ h: s.h, m: 0, title: "Elah", body: CHECKIN_TEXT[s.k] || CHECKIN_TEXT.custom, k: s.k })) })); } catch {}
}

/** Opened from a check-in notification. An invitation, never a fake phone call. */
export function nerincoming({ k = "evening" } = {}) {
  const S = app.S, n = N(S);
  const el = h(`<section class="view nerincoming" aria-label="Check-in from Ner"><div class="scroll pad center" style="padding-top:calc(60px + var(--safe-t));padding-bottom:40px">
    <p class="label">Check-in</p><div class="orbwrap" style="width:230px;height:230px;margin:10px auto 0"><canvas></canvas></div>
    <h1 class="h1" style="margin-top:6px" data-t></h1><p class="lede" style="margin:10px auto 0;max-width:30ch">Ner is here if you'd like to talk. No pressure at all.</p>
    <div class="stack" style="margin-top:26px"><button class="btn block" data-c>${icon("phone")} Talk by voice</button><button class="btn soft block" data-m>${icon("chat")} Message instead</button><button class="btn soft block" data-p>${icon("breath")} Just a quick pause</button><button class="link" data-z>Not now</button></div>
    <button class="link" data-o style="margin-top:10px;font-size:13px">Change check-ins</button></div></section>`);
  const orb = new NerOrb(el.querySelector("canvas"), { state: "idle", scale: .3 });
  const scr = { el, destroy: () => orb.destroy() };
  const greet = { morning: "Good morning. How are you starting today?", afternoon: "How's the day going so far?", evening: "How was today, honestly?", bedtime: "Before you rest, how are you feeling?", custom: "Hey. How are you doing right now?" }[k] || "How are you doing right now?";
  el.querySelector("[data-t]").textContent = CHECKIN_TEXT[k] || CHECKIN_TEXT.custom;
  n.checkins.last = Date.now(); save();
  el.querySelector("[data-c]").onclick = () => { close(scr, { instant: true }); open("nercall", { greet }); };
  el.querySelector("[data-m]").onclick = () => { close(scr, { instant: true }); open("nertalk", { greet }); };
  el.querySelector("[data-p]").onclick = () => { close(scr, { instant: true }); open("reset"); };
  el.querySelector("[data-z]").onclick = () => close(scr);
  el.querySelector("[data-o]").onclick = () => { close(scr, { instant: true }); open("nercheckins"); };
  return scr;
}

// ================================================================================================
// A STONE
export function nerstone({ key = "stillness", onEvent } = {}) {
  const S = app.S, s = STONES[key];
  const acts = { stillness: ["breathe", "valley", "safe"], truth: ["scripture", "message", "journal"], strength: ["pray", "scripture"], action: ["valley", "safe", "checkin"], connection: ["trusted", "help"] }[key];
  const el = h(`<section class="view nerstone" aria-label="${esc(s.name)} stone" style="--sg:${s.glow}"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="tiny">Stone ${s.n} of 5</span><span style="width:44px"></span></div>
    <div class="scroll pad center" style="padding-bottom:40px"><div class="stone-hero">${stoneSVG(key, 120)}</div><h1 class="display" style="margin-top:14px">${esc(s.name)}</h1><p class="lede" style="margin:8px auto 0;max-width:28ch">${esc(s.line)}</p>
    <div class="vcard" data-v style="margin:20px auto 0;max-width:none;text-align:center"><p></p><div class="ref"></div></div>
    <div data-extra style="margin-top:16px;text-align:left"></div>
    <div class="stack" data-a style="margin-top:18px"></div>
    <button class="btn soft block" data-ner style="margin-top:10px">${icon("chat")} Talk it through with Ner</button>
    <p class="tiny" style="margin-top:18px">David chose five smooth stones before he faced Goliath (1 Samuel 17:40).</p></div></section>`);
  const scr = { el }; wireBack(el, scr);
  lookup(s.verse).then(v => { if (!v) return el.querySelector("[data-v]").remove(); el.querySelector("[data-v] p").textContent = v.text; el.querySelector("[data-v] .ref").textContent = v.ref + " · KJV · Scripture"; });
  const X = el.querySelector("[data-extra]"), P = S.profile;
  if (key === "truth" && P.motives.length) X.innerHTML = `<p class="label" style="margin:0 0 6px">What matters to you</p><p style="margin:0">${P.motives.map(esc).join(" · ")}</p>`;
  if (key === "action") { const a = (P.grounding.length ? P.grounding : ["Going outside", "Physical activity", "Calling someone"]).slice(0, 4); X.innerHTML = `<p class="label" style="margin:0 0 6px">Things that help you</p><div class="chips">${a.map(x => `<span class="chip sm" style="pointer-events:none">${esc(x)}</span>`).join("")}</div><p class="small" style="margin-top:10px">Change rooms, step outside, put the phone in another room. Movement breaks the pull.</p>`; }
  if (key === "connection") X.innerHTML = `<p class="small" style="margin:0">${P.partner?.name ? `Reach out to ${esc(P.partner.name)}. It doesn't have to explain anything.` : "Is there one person you could message, even just “Can you pray for me tonight?”"} A pastor or counsellor can help too, especially if this keeps coming back.</p>`;
  const A = el.querySelector("[data-a]");
  acts.forEach(k => { const a = ACTIONS[k]; const b = h(`<button class="btn soft block"></button>`); b.textContent = a.label; b.onclick = () => { const ev = a.run({ leave: () => close(scr, { instant: true }) }); if (ev) onEvent?.(ev); }; A.append(b); });
  el.querySelector("[data-ner]").onclick = () => { close(scr, { instant: true }); open("nertalk", { first: `I'd like to use the ${s.name} stone.` }); };
  return scr;
}

// ================================================================================================
// SETTINGS
export function nersettings() {
  const S = app.S, n = N(S);
  const el = h(`<section class="view" aria-label="Ner settings"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Ner settings</span><span style="width:44px"></span></div><div class="scroll pad" data-b style="padding-bottom:40px"></div></section>`);
  const scr = { el }; wireBack(el, scr);
  const B = el.querySelector("[data-b]");
  function render() {
    B.innerHTML = `<p class="label">Support</p>${seg("faith", [["faith", "Faith-based"], ["both", "Both"], ["practical", "Practical"]], n.faith)}
      <p class="label" style="margin-top:18px">Language</p>${seg("lang", [["match", "Match me"], ["standard", "Standard"], ["nigerian", "Nigerian English"], ["pidgin", "Pidgin welcome"]], n.lang)}
      <p class="label" style="margin-top:18px">Ner's manner</p>${seg("tone", [["calm", "Calm"], ["warm", "Warm"], ["gentle", "Gentle"], ["direct", "Direct"]], n.tone)}
      <p class="label" style="margin-top:18px">Reply length</p>${seg("length", [["short", "Short"], ["balanced", "Balanced"], ["deeper", "Deeper"]], n.length)}
      <div class="card" style="margin-top:20px;padding:4px 18px">
        ${row("Voice", "Choose and preview Ner's voice", "listen", "data-voice")}
        ${sw("Live captions on calls", "", n.voice.captions, "captions")}
        ${row("What Ner knows about me", "", "person", "data-mem")}
        ${row("Check-ins", "", "bell", "data-chk")}
        ${nativeAI.available() ? row("Claude API key", nativeAI.ready() ? "Saved on this phone" : "Not added yet", "lock", "data-key") : ""}
        ${row("Meet Ner again", "Go through the introduction", "sparkle", "data-meet")}
      </div>
      <p class="tiny" style="margin-top:14px">${esc(provider()?.name || "No AI connection in this view")}. Model: Claude Opus 5.6 for conversations, Claude Haiku 5.5 for short summaries.</p>`;
    wireSeg(B, (k, v) => { n[k] = v; save(); });
    B.querySelector("[data-voice]").onclick = () => open("nervoice");
    B.querySelector("[data-sw]").onclick = e => { n.voice.captions = !n.voice.captions; e.currentTarget.setAttribute("aria-checked", n.voice.captions); save(); };
    B.querySelector("[data-mem]").onclick = () => open("nermemory");
    B.querySelector("[data-chk]").onclick = () => open("nercheckins");
    B.querySelector("[data-meet]").onclick = () => { close(scr, { instant: true }); n.setup = false; save(); open("nermeet"); };
    B.querySelector("[data-key]")?.addEventListener("click", () => sheet({ title: "Claude API key", html: `<p class="small">Kept ${isIOS ? "in the iPhone Keychain" : "encrypted on this phone"} and only ever sent to Anthropic. Get one at console.anthropic.com → API Keys.</p><div class="stack" style="margin-top:14px"><button class="btn block" data-k>${nativeAI.ready() ? "Change key" : "Add key"}</button>${nativeAI.ready() ? `<button class="btn soft block" data-r>Remove key</button>` : ""}</div>`, mount: (s, cl) => { s.querySelector("[data-k]").onclick = () => { cl(); nativeAI.askKey(); }; s.querySelector("[data-r]")?.addEventListener("click", () => { nativeAI.clearKey(); cl(); toast("Key removed"); render(); }); } }));
  }
  render();
  return scr;
}
