// "Call Ner": a real two-way voice conversation. The phone hears you (speech to text), Ner thinks (Claude),
// and the phone speaks Ner's reply sentence by sentence as it streams. Tap the orb to interrupt; on iPhone you can also just talk over Ner.
import { app, h, esc, save, open, close, haptic, toast, sheet, wireBack, fmtTime } from "../core.js";
import { icon } from "../art.js";
import { N, newConvo, keepConvo, remember } from "./state.js";
import { askNer, provider, summarise } from "./brain.js";
import { ACTIONS, actionButton } from "./tools.js";
import { lookup } from "./bible.js";
import { STONES, stoneSVG } from "./stones.js";
import { NerOrb } from "./orb.js";
import { voice, sentences } from "./voice.js";
import { nativeAI, isNative, keepAwake } from "../native.js";
import { CRISIS, errorText } from "./talk.js";

const N_ = window.ElahNative;
const LABEL = { calling: "Calling…", connecting: "Connecting…", listening: "Listening", thinking: "Thinking", speaking: "Speaking", muted: "Muted", reconnecting: "Reconnecting…", denied: "Microphone is off", offline: "No connection", ended: "Call ended", nokey: "Needs your Claude key", noconsent: "Before we talk", novoice: "Voice isn't available here" };

export function nercall({ id = null, priv = false, from = null, greet = null } = {}) {
  const S = app.S, n = N(S);
  const convo = from || (id && n.convos.find(c => c.id === id)) || newConvo("call", priv || true);   // calls aren't kept unless the person saves them
  convo.kind = convo.kind || "call";
  const caps = voice.caps();
  const el = h(`<section class="view nercall" aria-label="Call with Ner">
    <div class="call-top"><button class="iconbtn" data-min aria-label="Back to text">${icon("back")}</button><div class="center" style="flex:1"><b class="call-name">NER</b><span class="call-sub">AI Companion</span><span class="call-st" data-st role="status" aria-live="polite">Calling…</span></div><button class="iconbtn" data-more aria-label="More">${icon("plus")}</button></div>
    <div class="call-stage"><button class="call-orb" data-orb aria-label="Tap to interrupt Ner"><canvas></canvas></button><div class="call-breath" data-br aria-live="polite"></div></div>
    <div class="call-cap" data-cap aria-live="polite"></div>
    <div class="call-extra" data-x></div>
    <div class="call-bar">
      <button class="call-btn" data-mute aria-pressed="false" aria-label="Mute">${icon("listen")}<span>Mute</span></button>
      <button class="call-btn" data-spk aria-pressed="false" aria-label="Speaker"${isNative ? "" : " hidden"}>${icon("play")}<span>Speaker</span></button>
      <button class="call-btn" data-text aria-label="Switch to text">${icon("chat")}<span>Text</span></button>
      <button class="call-btn end" data-end aria-label="End call">${icon("phone")}<span>End</span></button>
    </div></section>`);
  const orb = new NerOrb(el.querySelector("canvas"), { state: "idle", scale: .26 });
  const stEl = el.querySelector("[data-st]"), cap = el.querySelector("[data-cap]"), X = el.querySelector("[data-x]");
  let state = "calling", muted = false, ctrl = null, started = 0, tick = null, ended = false, speakingText = "", heard = "", silentSince = Date.now(), restartT = null, errs = 0, breathing = null;
  const scr = { el, destroy: () => stop(true) };
  wireBack(el, scr);
  keepAwake(true);

  // ---------- state & captions ----------
  function set(s) {
    state = s;
    orb.set({ listening: "listening", thinking: "thinking", speaking: "speaking", muted: "idle", reconnecting: "lost", offline: "lost", denied: "lost", ended: "complete", calling: "idle", connecting: "thinking" }[s] || "idle");
    renderStatus();
  }
  function renderStatus() {
    const dur = started ? fmt(Date.now() - started) : "";
    const A = S.active, valley = A ? ` · Valley ${Math.max(0, Math.ceil((A.end - Date.now()) / 60e3))} min left` : "";
    stEl.textContent = (["listening", "thinking", "speaking", "muted"].includes(state) ? (dur ? dur + " · " : "") : "") + LABEL[state] + valley;
    orb.progress = A ? Math.min(1, (Date.now() - A.start) / (A.end - A.start)) : null;
  }
  const fmt = ms => { const s = Math.floor(ms / 1000); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  function caption(who, text) {
    if (!n.voice.captions) { cap.innerHTML = ""; return; }
    cap.innerHTML = `<p class="cap-${who}"></p>`; cap.firstChild.textContent = text;
  }
  function notice(html, actions = []) {
    X.innerHTML = `<div class="call-note">${html}</div>`;
    if (actions.length) { const row = h(`<div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px"></div>`); actions.forEach(([l, fn, primary]) => { const b = h(`<button class="${primary ? "btn sm" : "pill"}"></button>`); b.textContent = l; b.onclick = fn; row.append(b); }); X.firstChild.append(row); }
  }
  const event = t => convo.msgs.push({ role: "event", content: t, at: Date.now() });

  // ---------- connecting ----------
  async function connect() {
    set("calling"); caption("ner", "");
    await wait(900);
    set("connecting");
    if (!caps.listen || !caps.speak) { set("novoice"); return notice("Voice calls need speech recognition and a voice on this device. You can still talk with Ner in text.", [["Talk in text", toText, true]]); }
    const p = provider();
    if (!p) { set("offline"); return notice("I can't reach my AI from here.", [["Use the guided conversation", () => { close(scr, { instant: true }); open("chat"); }, true]]); }
    if (nativeAI.available() && !nativeAI.ready()) { set("nokey"); return notice("Ner's voice replies are written by Claude, using your own API key. Add it once and you're set.", [["Add my key", () => { nativeAI.askKey(); const t = setInterval(() => { if (nativeAI.ready()) { clearInterval(t); connect(); } }, 500); }, true], ["Not now", () => close(scr)]]); }
    if (!S.prefs.aiConsent) { set("noconsent"); return notice(`<b>Ner is an AI.</b> Your words are turned into text on this phone, and each turn's text goes to Anthropic so Claude can write Ner's reply${nativeAI.available() ? " (kept by Anthropic for up to 30 days, not used for training)" : ""}. No audio is recorded or sent. The call isn't saved unless you choose to save it.`, [["I understand", () => { S.prefs.aiConsent = true; save(); connect(); }, true], ["Not now", () => close(scr)]]); }
    X.innerHTML = "";
    started = Date.now(); tick = setInterval(() => { renderStatus(); idleCheck(); }, 1000);
    const g = greet || (S.active ? "I'm here with you. We can talk, or you can just breathe and I'll stay quiet." : ["Hey, I'm here. What's going on?", "Hi. I'm listening. What's on your mind?", "I'm here. How are you doing, honestly?"][Math.floor(Math.random() * 3)]);
    convo.msgs.push({ role: "assistant", content: g, at: Date.now() });
    speakText(g, () => listen());
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // ---------- hearing ----------
  function listen() {
    if (ended) return;
    if (muted) { set("muted"); return; }
    if (state !== "speaking") set("listening");
    heard = "";
    voice.listen({
      lang: n.lang === "standard" ? "en-US" : n.lang === "match" ? (navigator.language || "en-US") : "en-NG",
      onPartial: t => {
        if (!t) return;
        silentSince = Date.now();
        if (state === "speaking") { if (caps.bargeIn && isInterruption(t)) interrupt(); else return; }
        heard = t; caption("me", t);
      },
      onFinal: t => { silentSince = Date.now(); if (state === "speaking" && !(caps.bargeIn && isInterruption(t))) return; if (t.trim()) turn(t.trim()); },
      onLevel: v => { if (state === "listening") orb.setLevel(v); },
      onError: e => {
        if (e === "denied") { set("denied"); voice.releaseMic(); return notice("Ner needs the microphone to hear you. You can allow it in Settings, or keep talking in text.", [...(N_?.openAppSettings ? [["Open Settings", () => N_.openAppSettings(), true]] : []), ["Talk in text", toText]]); }
        if (e === "unavailable") { set("novoice"); return notice("Speech recognition isn't available on this device right now.", [["Talk in text", toText, true]]); }
        errs++;
      },
      onEnd: () => {
        if (ended || muted || state === "thinking") return;
        if (state === "speaking" && !caps.bargeIn) return;
        // Recognisers stop after a pause. Quietly listen again; never nag "are you still there?"
        clearTimeout(restartT); restartT = setTimeout(() => { if (!ended && !muted && (state === "listening" || (state === "speaking" && caps.bargeIn))) listen(); }, Math.min(1500, 150 + errs * 150));
      }
    });
  }
  // On phones that can't cancel echo perfectly, ignore "interruptions" that are just Ner's own words coming back.
  function isInterruption(t) {
    const w = t.toLowerCase().match(/[a-z']+/g) || []; if (w.length < 3) return false;
    const said = new Set((speakingText.toLowerCase().match(/[a-z']+/g) || []));
    return w.filter(x => !said.has(x)).length / w.length > .5;
  }
  function interrupt() {
    voice.hush(); ctrl?.abort(); haptic(6);
    event("the person interrupted Ner mid-sentence"); set("listening");
  }
  function idleCheck() {
    if (state === "listening" && Date.now() - silentSince > 90e3 && !cap.dataset.waited) { cap.dataset.waited = 1; caption("ner", "Take your time. I'm here."); }
  }

  // ---------- one turn ----------
  async function turn(text) {
    if (ended) return;
    delete cap.dataset.waited;
    if (!caps.bargeIn) voice.stopListening();
    convo.msgs.push({ role: "user", content: text, at: Date.now() }); caption("me", text);
    if (CRISIS.test(text)) showHelp();
    set("thinking"); ctrl = new AbortController();
    let spoken = 0, rest = "", final = null;
    speakingText = "";
    try {
      final = await askNer({ convo, call: true, valley: S.active ? { left: Math.max(0, Math.round((S.active.end - Date.now()) / 60e3)), total: S.active.base } : null, signal: ctrl.signal, onText: p => {
        const [ready] = sentences(p.text);
        for (; spoken < ready.length; spoken++) speakText(ready[spoken]);
        rest = p.text;
      } });
      errs = 0;
      const [ready, tail] = sentences(final.text + " ");
      for (; spoken < ready.length; spoken++) speakText(ready[spoken]);
      if (tail.trim()) speakText(tail.trim());
      convo.msgs.push({ role: "assistant", content: final.raw.trim() || final.text, at: Date.now() });
      if (!final.text) listen();
      extras(final);
    } catch (e) {
      if (e?.name === "AbortError") return;
      if (e?.code === "network" || e?.code === "overloaded") { set("reconnecting"); await wait(2500); if (ended) return; convo.msgs.pop(); return turn(text); }
      convo.msgs.pop(); set("offline");
      notice(esc(errorText(e)), [["Try again", () => { X.innerHTML = ""; listen(); }, true], ["Talk in text", toText]]);
    }
  }
  function speakText(t, after, cap = t) {
    if (!t) return after?.();
    set("speaking"); speakingText += " " + t; caption("ner", cap);
    voice.say(t, {
      voice: n.voice.id, rate: n.voice.rate,
      onLevel: (v, b) => orb.setLevel(v, b),
      onIdle: () => { orb.setLevel(0); speakingText = ""; if (after) after(); else if (!ended && state === "speaking") { set("listening"); if (!caps.bargeIn) listen(); } }
    });
  }
  async function extras(r) {
    X.innerHTML = "";
    if (r.verse) {
      const v = await lookup(r.verse);
      if (v) {
        const c = h(`<div class="vcard call-verse"><p></p><div class="ref"></div></div>`); c.querySelector("p").textContent = v.text; c.querySelector(".ref").textContent = `${v.ref} · ${v.translation} · Scripture`; X.append(c);
        speakText(`${v.ref.replace("–", " to ")}, from the King James Version. ${v.text}`, undefined, `Reading ${v.ref}`); // the card shows the words
      }
    }
    if (r.stone) { const s = STONES[r.stone], c = h(`<button class="stone-chip" aria-pressed="true">${stoneSVG(r.stone, 24)}<span>${esc(s.name)} stone</span></button>`); c.onclick = () => open("nerstone", { key: r.stone, onEvent: event }); X.append(c); }
    if (r.actions.length) { const row = h(`<div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap"></div>`); r.actions.forEach(a => { const b = actionButton(a, ctxA); if (b) row.append(b); }); X.append(row); }
    if (r.remember && n.memory && !convo.private) {
      const c = h(`<div class="call-note"><span class="tiny">Remember for next time?</span><p style="margin:4px 0 8px" data-t></p><div class="row" style="gap:8px;justify-content:center"><button class="btn sm" data-y>Remember</button><button class="link" data-n>No thanks</button></div></div>`);
      c.querySelector("[data-t]").textContent = r.remember;
      c.querySelector("[data-y]").onclick = () => { remember(r.remember); c.innerHTML = `<span class="tiny">${icon("check")} Saved</span>`; event("the person agreed to remember: " + r.remember); };
      c.querySelector("[data-n]").onclick = () => { c.remove(); event("the person chose not to save that"); };
      X.append(c);
    }
  }
  function showHelp() { notice("If you might hurt yourself or you're in danger, please contact your local emergency number now. You deserve real help.", [["Find help near you", () => open("help"), true]]); }

  // ---------- actions during a call ----------
  const ctxA = {
    onEvent: event,
    breathe: () => breathe(),
    pray: () => { orb.set("praying"); event("the person asked Ner to pray with them; pray aloud, briefly, in your own words"); turn("Please pray with me."); },
    call: () => {},
    leave: () => {}
  };
  function breathe() {
    if (breathing) return;
    voice.hush(); ctrl?.abort(); voice.stopListening();
    const B = el.querySelector("[data-br]"); let i = 0; orb.set("rescue");
    const steps = [["Breathe in", 4, 1.18], ["Hold", 4, 1.18], ["Breathe out", 6, .86]];
    caption("ner", "Let's breathe together. Five slow breaths.");
    const run = () => {
      if (ended || i >= 15) { B.textContent = ""; breathing = null; orb.setBreath(1); event("finished five slow breaths with Ner"); speakText("Good. How do you feel now?"); return; }
      const [t, s, sc] = steps[i++ % 3]; B.textContent = t; orb.setBreath(sc); if (i <= 3) voice.say(t, { voice: n.voice.id, rate: .9 });
      breathing = setTimeout(run, s * 1000);
    };
    run();
  }
  function more() {
    sheet({
      title: "With Ner",
      html: `<div class="call-more">${[
        ["valley", "Start Rescue Mode", "timer"], ["pray", "Pray with me", "pray"], ["scripture", "Read Scripture", "word"], ["breathe", "Guide my breathing", "breath"],
        ["message", "Show my personal message", "sparkle"], ["trusted", "Contact someone I trust", "person"], ["voice", "Change voice", "listen"], ["captions", n.voice.captions ? "Hide captions" : "Show captions", "textsize"]
      ].map(([k, l, ic]) => `<button class="setrow" data-k="${k}"><span class="badge sm">${icon(ic)}</span><span class="tx"><b>${l}</b></span>${icon("next")}</button>`).join("")}</div>`,
      mount: (s, cl) => s.querySelectorAll("[data-k]").forEach(b => b.onclick = () => {
        cl(); const k = b.dataset.k;
        if (k === "breathe") return breathe();
        if (k === "pray") return ctxA.pray();
        if (k === "voice") return open("nervoice");
        if (k === "captions") { n.voice.captions = !n.voice.captions; save(); if (!n.voice.captions) cap.innerHTML = ""; return; }
        if (k === "scripture") { event("the person asked for Scripture"); return turn("Could you share a Bible verse for where I am right now?"); }
        const ev = ACTIONS[k].run({ ...ctxA, leave: null }); if (ev) event(ev);   // the call keeps going underneath
      })
    });
  }

  // ---------- controls ----------
  el.querySelector("[data-orb]").onclick = () => { if (state === "speaking" || state === "thinking") interrupt(); else if (state === "listening") { orb.pulse(); } };
  el.querySelector("[data-mute]").onclick = e => {
    muted = !muted; e.currentTarget.setAttribute("aria-pressed", muted); e.currentTarget.querySelector("span").textContent = muted ? "Unmute" : "Mute";
    if (muted) { voice.stopListening(); if (state !== "speaking") set("muted"); } else if (state === "muted") listen();
  };
  el.querySelector("[data-spk]").onclick = e => { const on = e.currentTarget.getAttribute("aria-pressed") !== "true"; e.currentTarget.setAttribute("aria-pressed", on); N_?.voiceSpeaker?.(on); };
  el.querySelector("[data-text]").onclick = toText;
  el.querySelector("[data-min]").onclick = toText;
  el.querySelector("[data-more]").onclick = more;
  el.querySelector("[data-end]").onclick = () => endCall();
  function toText() {
    stop(false);
    const t = convo.msgs.filter(m => m.role !== "event");
    convo.kind = "text";
    if (!priv && n.history && t.some(m => m.role === "user")) { convo.private = false; keepConvo(convo); }
    close(scr, { instant: true }); open("nertalk", { from: convo });
  }
  function stop(fromDestroy) {
    if (ended) return; ended = true;
    clearInterval(tick); clearTimeout(restartT); clearTimeout(breathing);
    ctrl?.abort(); voice.hush(); voice.releaseMic(); keepAwake(false);
    if (fromDestroy) orb.destroy();
  }
  function endCall() {
    const dur = started ? Date.now() - started : 0;
    stop(false); set("ended"); haptic(10);
    setTimeout(() => { close(scr, { instant: true }); if (convo.msgs.some(m => m.role === "user")) open("nercallsummary", { convo, dur }); orb.destroy(); }, 1300);
  }

  setTimeout(connect, 50);
  return scr;
}

/** After a call: nothing is kept unless the person chooses. A summary is made only if they ask. */
export function nercallsummary({ convo, dur = 0 }) {
  const S = app.S, n = N(S);
  const turns = convo.msgs.filter(m => m.role === "user").length;
  const el = h(`<section class="view nercall-sum" aria-label="Call summary"><div class="top"><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button><span class="ttl" style="font-weight:600">Call ended</span><span style="width:44px"></span></div>
    <div class="scroll pad" style="padding-bottom:40px">
      <p class="tiny center">${Math.max(1, Math.round(dur / 60000))} min · ${turns} thing${turns === 1 ? "" : "s"} you said · ${fmtTime(Date.now())}</p>
      <h1 class="h1 center" style="margin-top:8px">Thank you for calling.</h1>
      <p class="lede center" style="margin:10px auto 0;max-width:32ch">Nothing from this call has been saved. You choose what to keep.</p>
      <div class="card" style="margin-top:20px" data-sum><p class="small" style="margin:0">Want a short summary and one next step? This sends the call's text to Claude once more to write it.</p><button class="btn block" style="margin-top:12px" data-mk>Make a summary</button></div>
      <div class="stack" style="margin-top:14px"><button class="btn soft block" data-keep>Keep this conversation</button><button class="btn soft block" data-talk>Continue in text</button><button class="link" data-x>Done</button></div>
    </div></section>`);
  const scr = { el }; wireBack(el, scr);
  el.querySelector("[data-mk]").onclick = async e => {
    const b = e.currentTarget; b.disabled = true; b.textContent = "Writing…";
    try {
      const s = await summarise(convo, { forPerson: true });
      if (!s) throw 0;
      const box = el.querySelector("[data-sum]");
      box.innerHTML = `<p class="label" style="margin:0 0 8px">Summary</p><p style="margin:0;white-space:pre-wrap" data-t></p><div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn sm" data-j>Save to journal</button>${n.memory ? `<button class="btn soft sm" data-m>Remember the next step</button>` : ""}</div>`;
      box.querySelector("[data-t]").textContent = s;
      box.querySelector("[data-j]").onclick = () => { S.journal.push({ id: Math.random().toString(36).slice(2), at: Date.now(), type: "open", title: "Call with Ner", body: s }); save(); toast("Saved to your journal", "journal"); };
      box.querySelector("[data-m]")?.addEventListener("click", () => { const step = (s.match(/Next step:\s*(.+)/i) || [])[1]; if (step && remember("Next step you chose: " + step.trim(), "goal")) toast("Ner will remember it", "check"); });
    } catch { b.disabled = false; b.textContent = "Couldn't write it. Try again"; }
  };
  el.querySelector("[data-keep]").onclick = e => { convo.private = false; convo.kind = "call"; keepConvo(convo); e.currentTarget.textContent = "Kept in your conversations"; e.currentTarget.disabled = true; };
  el.querySelector("[data-talk]").onclick = () => { convo.private = !n.history; convo.kind = "text"; keepConvo(convo); close(scr, { instant: true }); open("nertalk", { from: convo }); };
  el.querySelector("[data-x]").onclick = () => close(scr);
  return scr;
}
