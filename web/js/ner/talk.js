// Ner, in text. Conversation first: everything else (Scripture, actions, memory) appears inside it only when it helps.
import { app, h, esc, save, open, close, haptic, toast, wireBack, sheet, DAY, completedPauses, showUpStreak } from "../core.js";
import { icon } from "../art.js";
import { N, newConvo, keepConvo, remember, deleteConvo, MEM_KINDS } from "./state.js";
import { askNer, provider, summarise } from "./brain.js";
import { actionButton, ACTIONS } from "./tools.js";
import { lookup } from "./bible.js";
import { STONES, stoneSVG } from "./stones.js";
import { NerOrb } from "./orb.js";
import { voice } from "./voice.js";
import { riskWindow, whatHelps } from "../insights.js";
import { nativeAI, isIOS } from "../native.js";
import { speak } from "../audio.js";

export const CRISIS = /suicid|kill (myself|me)|end (it all|my life)|don'?t want to (live|be here)|self[- ]?harm|hurt(ing)? myself|cut(ting)? myself|abus(e|ed|ing)|rape|molest|in danger|not safe|wan kill myself|i wan die/i;
const MODES = { listener: "Listener", coach: "Coach", faith: "Faith guide", rescue: "Rescue", analyst: "Analyst", reflection: "Reflection" };

function opener(mode) {
  const hr = new Date().getHours(), late = hr >= 22 || hr < 5;
  const by = {
    listener: "I'm here. Say as much or as little as you like.",
    coach: "Let's make this practical. What do you want to work on?",
    faith: "Would you like to start with Scripture, with prayer, or by telling me what's on your heart?",
    rescue: "I'm right here. First thing: are you somewhere you can step away from what's pulling at you?",
    analyst: "I can walk through what Elah has recorded with you. What would you like to understand?",
    reflection: "Let's look back gently. What's been on your mind?"
  };
  if (by[mode]) return by[mode];
  const pool = late ? ["Still up? I'm here. What's going on?", "It's late. How are you doing, honestly?"] : hr < 12 ? ["Morning. What's on your mind?", "Hi. How are you starting the day?"] : ["Hi. What's going on?", "I'm here. What would help right now?", "How are you doing, really?"];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function nertalk({ id, from = null, priv = false, mode = null, greet = null, valley = null, first = null } = {}) {
  const S = app.S, n = N(S);
  const convo = from || (id && n.convos.find(c => c.id === id)) || newConvo("text", priv || !n.history);
  if (id && !n.convos.find(c => c.id === id)) priv = true;
  const el = h(`<section class="view chat nertalk" aria-label="Talk with Ner">
    <div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button>
      <div class="row" style="gap:10px;flex:1;min-width:0;justify-content:center"><canvas class="ner-av" width="40" height="40" aria-hidden="true"></canvas><span style="min-width:0"><b style="display:block;font-weight:600;font-size:15px">Ner</b><span class="tiny" data-st style="font-size:12px"></span></span></div>
      <button class="iconbtn" data-call aria-label="Call Ner">${icon("phone")}</button><button class="iconbtn" data-more aria-label="Conversation options">${icon("list")}</button></div>
    <div class="scroll" data-sc><p class="tiny center ner-note" data-note></p><div class="msgs" data-m role="log" aria-live="polite"></div></div>
    <div class="replies" data-r></div>
    <form class="composer"><button type="button" class="iconbtn" data-mic aria-label="Speak your message">${icon("listen")}</button><textarea class="box" rows="1" maxlength="1200" placeholder="Say what's on your mind…" aria-label="Message to Ner" autocomplete="off"></textarea><button class="iconbtn send" aria-label="Send">${icon("next")}</button></form></section>`);
  const M = el.querySelector("[data-m]"), R = el.querySelector("[data-r]"), SC = el.querySelector("[data-sc]"), inp = el.querySelector("textarea"), stEl = el.querySelector("[data-st]");
  const av = new NerOrb(el.querySelector(".ner-av"), { state: "idle", scale: .36, quality: "low" });
  let busy = false, ctrl = null;
  const scr = { el, destroy: () => { ctrl?.abort(); av.destroy(); voice.stopListening(); keepConvo(convo); } };
  wireBack(el, scr);
  const scroll = () => requestAnimationFrame(() => SC.scrollTo({ top: SC.scrollHeight, behavior: "smooth" }));
  const status = () => { stEl.textContent = convo.private ? "Private · nothing is saved" : "AI companion" + (convo.mode ? " · " + MODES[convo.mode] : ""); };
  el.querySelector("[data-note]").textContent = "Ner is an AI. Replies are written by Claude. Ner isn't a therapist, a doctor or a voice for God.";
  status();
  const autosize = () => { inp.style.height = "auto"; inp.style.height = Math.min(140, inp.scrollHeight) + "px"; };
  inp.addEventListener("input", autosize);
  inp.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); el.querySelector("form").requestSubmit(); } });

  // ---------- rendering ----------
  function bubble(role, text) { const b = h(`<div class="msg ${role === "user" ? "me" : "ner"}"></div>`); b.textContent = text; b.style.whiteSpace = "pre-wrap"; M.append(b); scroll(); return b; }
  function event(text) { convo.msgs.push({ role: "event", content: text, at: Date.now() }); }
  const ctx = {
    leave: () => close(scr, { instant: true }),
    call: () => { close(scr, { instant: true }); open("nercall", { id: convo.id, priv: convo.private, from: convo }); },
    onEvent: t => { event(t); },
    inline: k => k === "progress" ? progressCard() : patternsCard()
  };
  async function verseCard(ref) {
    const v = await lookup(ref); if (!v) return;   // a reference that doesn't exist is simply not shown
    const c = h(`<div class="vcard"><p></p><div class="ref"></div><div class="row" style="gap:8px;margin-top:12px"><button class="pill" data-l>${icon("play")}<span>Listen</span></button><button class="pill" data-s>${icon("bookmark")}<span>Save</span></button></div></div>`);
    c.querySelector("p").textContent = v.text; c.querySelector(".ref").textContent = `${v.ref} · ${v.translation} · Scripture`;
    c.querySelector("[data-l]").onclick = e => speak(v.text + " " + v.ref + ".", e.currentTarget);
    c.querySelector("[data-s]").onclick = () => { if (v.id && !S.saved.includes(v.id)) { S.saved.push(v.id); save(); } else if (!v.id) { S.ner.savedRefs ||= []; if (!S.ner.savedRefs.includes(v.ref)) S.ner.savedRefs.push(v.ref); save(); } toast("Saved", "bookmark"); };
    M.append(c); scroll();
  }
  function memoryCard(text) {
    if (convo.private || !n.memory) return;
    const c = h(`<div class="card ner-mem"><p class="label" style="margin:0 0 6px">Remember this for next time?</p><p style="margin:0" data-t></p><div class="row" style="gap:8px;margin-top:12px"><button class="btn sm" data-y>Remember</button><button class="btn soft sm" data-e>Edit</button><button class="link" data-n>No thanks</button></div></div>`);
    c.querySelector("[data-t]").textContent = text;
    c.querySelector("[data-y]").onclick = () => { remember(text); c.innerHTML = `<p class="tiny" style="margin:0">${icon("check")} Saved to what Ner knows about you. You can change it any time.</p>`; event("the person agreed to remember: " + text); };
    c.querySelector("[data-e]").onclick = () => editSheet("Edit what Ner remembers", text, t => { remember(t); c.innerHTML = `<p class="tiny" style="margin:0">${icon("check")} Saved.</p>`; event("the person saved to memory: " + t); });
    c.querySelector("[data-n]").onclick = () => { c.remove(); event("the person chose not to save that to memory"); };
    M.append(c); scroll();
  }
  function draftCard(d) {
    const c = h(`<div class="card ner-draft"><p class="label" style="margin:0 0 6px">A draft for your journal</p><b data-t style="display:block;font-weight:600"></b><p class="small" style="margin:6px 0 0;white-space:pre-wrap" data-b></p><div class="row" style="gap:8px;margin-top:12px"><button class="btn sm" data-o>Edit in journal</button></div></div>`);
    c.querySelector("[data-t]").textContent = d.title; c.querySelector("[data-b]").textContent = d.body;
    c.querySelector("[data-o]").onclick = () => { const ev = ACTIONS.journal.run({ draft: d }); event(ev); };
    M.append(c); scroll();
  }
  function stoneChip(k) {
    const s = STONES[k], c = h(`<button class="stone-chip" aria-pressed="true" style="align-self:flex-start">${stoneSVG(k, 26)}<span>${esc(s.name)} stone</span></button>`);
    c.onclick = () => open("nerstone", { key: k, from: scr, onEvent: t => event(t) });
    M.append(c);
  }
  function progressCard() {
    const days = Math.floor((Date.now() - S.goal.start) / DAY), wk = S.sessions.filter(x => x.at > Date.now() - 7 * DAY && x.done).length;
    const c = h(`<div class="card ner-card"><p class="label" style="margin:0 0 10px">Your recorded progress</p><div class="statrow" style="border-radius:16px;border:1px solid var(--line)"><div><span class="num" style="font-size:28px">${S.prefs.hideStreak ? "·" : days}</span><span class="label">Days</span></div><div><span class="num" style="font-size:28px">${completedPauses()}</span><span class="label">Pauses</span></div><div><span class="num" style="font-size:28px">${showUpStreak()}</span><span class="label">Show-up streak</span></div></div><p class="tiny" style="margin:10px 0 0">${wk} pause${wk === 1 ? "" : "s"} in the last 7 days. From your own records, on this phone.</p></div>`);
    M.append(c); scroll(); event("showed the person their recorded progress card");
  }
  function patternsCard() {
    const w = riskWindow(S), hp = whatHelps(S).slice(0, 3);
    const c = h(`<div class="card ner-card"><p class="label" style="margin:0 0 8px">What your records show</p><div data-l class="stack" style="gap:6px"></div><button class="link" data-m style="margin-top:8px">Open your Freedom Map</button></div>`);
    const L = c.querySelector("[data-l]"), line = t => { const p = h(`<p class="small" style="margin:0"></p>`); p.textContent = t; L.append(p); };
    if (w) line(`Harder hours: ${w.label} (${w.count} of ${w.total} difficult moments).`);
    hp.forEach(t => line(`${t.label}: the urge passed ${t.good} of ${t.uses} times.`));
    if (!w && !hp.length) line("Not enough recorded yet. Pauses and check-ins help Elah learn what helps you.");
    c.querySelector("[data-m]").onclick = () => { close(scr, { instant: true }); app.renderTab("map"); };
    M.append(c); scroll(); event("showed the person their patterns card");
  }
  function crisisCard() {
    const c = h(`<div class="notice" style="align-self:stretch">${icon("phone")}<span>If you might hurt yourself, or you're in danger, please contact your local emergency number now. You deserve real help, from a real person, right now.</span></div>`);
    const b = h(`<button class="pill" style="align-self:flex-start">${icon("help")}<span>Find help near you</span></button>`); b.onclick = () => open("help");
    M.append(c, b); scroll();
  }
  function replies(list) {
    R.innerHTML = "";
    list.forEach(t => { const b = h(`<button></button>`); b.textContent = t; b.onclick = () => { R.innerHTML = ""; send(t); }; R.append(b); });
  }
  function renderExtras(r) {
    if (r.verse) verseCard(r.verse);
    if (r.stone) stoneChip(r.stone);
    if (r.actions.length) { const row = h(`<div class="row ner-acts" style="gap:8px;flex-wrap:wrap;align-self:flex-start"></div>`); r.actions.forEach(a => { const b = actionButton(a, ctx); if (b) row.append(b); }); M.append(row); }
    if (r.draft) draftCard(r.draft);
    if (r.remember) memoryCard(r.remember);
    if (r.mode && MODES[r.mode]) { convo.mode = r.mode; status(); }
    replies(r.replies);
    scroll();
  }

  // ---------- talking ----------
  async function send(text) {
    if (busy) return; busy = true; R.innerHTML = "";
    convo.msgs.push({ role: "user", content: text, at: Date.now() }); bubble("user", text); haptic(4);
    if (CRISIS.test(text)) crisisCard();
    const b = h(`<div class="msg ner typing" aria-label="Ner is thinking"><i></i><i></i><i></i></div>`); M.append(b); scroll();
    av.set("thinking"); ctrl = new AbortController();
    try {
      const r = await askNer({ convo, valley: valleyInfo(), signal: ctrl.signal, onText: p => { if (!p.text) return; b.classList.remove("typing"); b.style.whiteSpace = "pre-wrap"; b.textContent = p.text; av.set("speaking"); av.setLevel(.4); scroll(); } });
      b.classList.remove("typing"); b.style.whiteSpace = "pre-wrap"; b.textContent = r.text || "I'm here.";
      convo.msgs.push({ role: "assistant", content: r.raw.trim() || r.text, at: Date.now() });
      renderExtras(r);
      keepConvo(convo);
      maybeSummarise();
    } catch (e) {
      b.classList.remove("typing"); b.textContent = errorText(e); convo.msgs.pop();
      if (e?.code === "bad_key" || e?.code === "unavailable") keyCard();
    }
    av.set("idle"); av.setLevel(0); busy = false;
  }
  function valleyInfo() { const A = S.active; return A ? { left: Math.max(0, Math.round((A.end - Date.now()) / 60e3)), total: A.base } : null; }
  async function maybeSummarise() {
    const talk = convo.msgs.filter(m => m.role !== "event");
    if (talk.length < 24 || (convo.summaryAt || 0) > talk.length - 10 || !nativeAI.available()) return;
    convo.summaryAt = talk.length;
    try { const s = await summarise(convo); if (s) { convo.summary = s; keepConvo(convo); } } catch {}
  }

  // ---------- gates: no provider, no key, no consent ----------
  function keyCard() {
    if (!nativeAI.available()) return;
    const c = h(`<div class="card ner-gate"><b style="display:block;font-weight:600">Add your Claude API key</b><p class="small" style="margin:8px 0 0">Ner's replies are written by Claude. In the app, Ner uses your own key, so messages go from this phone straight to Anthropic. Get one at console.anthropic.com → API Keys. Elah keeps it ${isIOS ? "in the iPhone Keychain" : "encrypted on this phone"}. Each message costs about one or two US cents.</p><div class="stack" style="margin-top:14px"><button class="btn block" data-k>Add my key</button><button class="link" data-g>Use the guided conversation instead</button></div></div>`);
    M.append(c); scroll();
    c.querySelector("[data-k]").onclick = () => { nativeAI.askKey(); let k = 0; const t = setInterval(() => { if (nativeAI.ready()) { clearInterval(t); c.remove(); toast("Key saved", "check"); start(); } else if (++k > 240 || !c.isConnected) clearInterval(t); }, 500); };
    c.querySelector("[data-g]").onclick = () => { close(scr, { instant: true }); open("chat"); };
  }
  function consentCard() {
    const c = h(`<div class="card ner-gate"><b style="display:block;font-weight:600">Before you talk with Ner</b>
      <ul class="small" style="margin:10px 0 0;padding-left:18px;display:grid;gap:6px">
        <li>Ner is an AI. Its replies are written by Claude, made by Anthropic.</li>
        <li>To write each reply, your recent messages and a short context go to Anthropic${nativeAI.available() ? " directly from this phone" : ""}: your preferences, your plan, the patterns Elah has noticed${n.memory ? ", and what you've asked Ner to remember" : ""}. Your journal is never sent.</li>
        <li>${nativeAI.available() ? "Anthropic keeps API messages for up to 30 days for safety, then deletes them. They aren't used to train models." : "In claude.ai, your account's Claude settings apply."}</li>
        <li>${convo.private ? "This is a private conversation: nothing is saved on this phone." : n.history ? "Conversations are kept on this phone so you can come back to them. You can delete any of them, or use a private conversation." : "Conversations aren't kept on this phone."}</li>
        <li>Ner isn't a therapist, a doctor or a voice for God, and can get things wrong.</li></ul>
      <div class="stack" style="margin-top:14px"><button class="btn block" data-y>I understand</button><button class="link" data-g>Use the guided conversation instead</button></div></div>`);
    M.append(c); scroll();
    c.querySelector("[data-y]").onclick = () => { S.prefs.aiConsent = true; save(); c.remove(); start(); };
    c.querySelector("[data-g]").onclick = () => { close(scr, { instant: true }); open("chat"); };
  }
  function start() {
    const p = provider();
    if (!p) { const b = bubble("ner", "I can't reach my AI right now in this view. The guided conversation works offline, or you can try again later."); const g = h(`<button class="pill ner-act" style="align-self:flex-start"><span>Open the guided conversation</span></button>`); g.onclick = () => { close(scr, { instant: true }); open("chat"); }; M.append(g); return false; }
    if (nativeAI.available() && !nativeAI.ready()) { keyCard(); return false; }
    if (!S.prefs.aiConsent) { consentCard(); return false; }
    el.querySelector(".composer").hidden = false;
    if (first) { const f = first; first = null; send(f); }
    return true;
  }

  // ---------- composer, mic, menu ----------
  el.querySelector("form").onsubmit = e => { e.preventDefault(); const t = inp.value.trim(); if (!t || busy) return; inp.value = ""; autosize(); send(t); };
  const mic = el.querySelector("[data-mic]");
  if (voice.kind === "none") mic.hidden = true;
  mic.onclick = () => {
    if (mic.classList.contains("on")) { voice.stopListening(); mic.classList.remove("on"); av.set("idle"); return; }
    mic.classList.add("on"); av.set("listening"); const base = inp.value ? inp.value + " " : "";
    voice.listen({
      onPartial: t => { inp.value = base + t; autosize(); }, onFinal: t => { inp.value = base + t; autosize(); },
      onLevel: v => av.setLevel(v), onError: e => { if (e === "denied") toast("Microphone access is off. You can turn it on in Settings.", "help"); },
      onEnd: () => { mic.classList.remove("on"); av.set("idle"); av.setLevel(0); inp.focus(); }
    });
  };
  el.querySelector("[data-call]").onclick = () => ctx.call();
  el.querySelector("[data-more]").onclick = () => sheet({
    title: "Conversation",
    html: `<div class="stack" style="gap:10px"><button class="btn soft block" data-new>New conversation</button><button class="btn soft block" data-priv>New private conversation</button><button class="btn soft block" data-hist>All conversations</button><button class="btn soft block" data-mem>What Ner knows about me</button>${!convo.private && n.convos.some(c => c.id === convo.id) ? `<button class="btn soft block" data-del style="color:var(--coral)">Delete this conversation</button>` : ""}</div>`,
    mount: (s, cl) => {
      s.querySelector("[data-new]").onclick = () => { cl(); close(scr, { instant: true }); open("nertalk"); };
      s.querySelector("[data-priv]").onclick = () => { cl(); close(scr, { instant: true }); open("nertalk", { priv: true }); };
      s.querySelector("[data-hist]").onclick = () => { cl(); open("nerhistory"); };
      s.querySelector("[data-mem]").onclick = () => { cl(); open("nermemory"); };
      s.querySelector("[data-del]")?.addEventListener("click", () => { cl(); convo.private = true; deleteConvo(convo.id); toast("Conversation deleted"); close(scr); });
    }
  });

  // ---------- open ----------
  el.querySelector(".composer").hidden = true;
  if (convo.msgs.length) {
    convo.msgs.forEach(m => { if (m.role === "user") bubble("user", m.content); else if (m.role === "assistant") bubble("ner", parseText(m.content)); });
  } else {
    if (mode) { convo.mode = mode; event(`the person chose to talk with Ner as ${MODES[mode] || mode}`); status(); }
    if (valley) event("the person opened Ner from inside a Valley session");
    const g = greet || opener(mode);
    convo.msgs.push({ role: "assistant", content: g, at: Date.now() }); bubble("ner", g);
  }
  start();
  setTimeout(() => !el.querySelector(".composer").hidden && inp.focus({ preventScroll: true }), 350);
  return scr;
}
/** A small native-feeling edit sheet (window.prompt doesn't work inside the phone apps). */
export function editSheet(title, text, onSave, { placeholder = "" } = {}) {
  sheet({ title, html: `<textarea class="box" style="min-height:110px" maxlength="240"></textarea><div class="stack" style="margin-top:14px"><button class="btn block" data-s>Save</button><button class="link" data-x>Cancel</button></div>`,
    mount: (s, cl) => { const t = s.querySelector("textarea"); t.value = text || ""; t.placeholder = placeholder; setTimeout(() => t.focus(), 200);
      s.querySelector("[data-s]").onclick = () => { const v = t.value.trim(); if (v) { onSave(v); cl(); } }; s.querySelector("[data-x]").onclick = cl; } });
}
const parseText = raw => raw.replace(/\[\[[^\]]*\]\]/g, "").trim();

export function errorText(e) {
  return ({
    bad_key: "Your Claude API key wasn't accepted. You can change it in Ner → Settings.",
    no_credit: "Your Claude account is out of credit. You can add some at console.anthropic.com, or use the guided conversation.",
    network: "I can't reach the internet right now. The guided conversation and all of Elah's tools still work offline.",
    refusal: "I can't help with that one here. If you're struggling right now, try a Valley session or reach out to someone you trust.",
    rate_limited: "I need a short pause before I can reply. Try again in a minute.",
    overloaded: "Claude is very busy right now. Try again in a moment.",
    not_granted: "Talking with Ner was turned off for this page. The guided conversation still works.",
    unavailable: "I can't reach my AI in this view."
  })[e?.code] || (e?.name === "AbortError" ? "…" : "I couldn't reply just now. Try again in a moment.");
}
