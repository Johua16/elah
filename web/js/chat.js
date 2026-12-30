// Ner: a guided, scripted companion. Not an AI, a therapist or a voice for God, and it says so.
import { app, h, esc, save, open, close, haptic, uid, verse, wireBack } from "./core.js";
import { icon, ner } from "./art.js";
import { activities } from "./plan.js";
import { partnerSheet } from "./rescue.js";
import { VERSES } from "./data.js";
import { patternsBrief } from "./insights.js";
import { isIOS, nativeAI } from "./native.js";
import { sheet, toast } from "./core.js";

// Each node: say (lines), verse (optional id), replies [[label, next | fn]]
const TREE = {
  start: { pose: "welcome", say: ["Hi {name}. I'm here with you.", "What's going on right now?"], replies: [["I'm feeling tempted", "urge"], ["I feel lonely", "lonely"], ["I'm stressed", "stressed"], ["I slipped", "slip"], ["I just want to talk", "talk"], ["Talk freely with Ner", "@free"]] },
  urge: { pose: "listen", say: ["Thank you for telling me. That took honesty.", "The urge feels urgent, but it's a wave. Waves rise, peak and pass, often sooner than it feels."], replies: [["Help me wait it out", "urge2"], ["Start a 30-minute pause", "@rescue"], ["Pray with me", "@prayer"]] },
  urge2: { pose: "encourage", say: ["Let's take three slow breaths together. In for four… and out for six.", "Now, can you change where you are? Even moving to another room helps.", "{act}"], replies: [["Done. What now?", "urge3"], ["It's still strong", "urgeStrong"]] },
  urge3: { pose: "reflect", say: ["Good. You've already put some distance between you and the urge.", "Here's something to hold onto:"], verse: "1co10-13", replies: [["That helps", "close"], ["Read more Scripture", "@word"]] },
  urgeStrong: { pose: "listen", say: ["That's okay. Strong doesn't mean stronger than you.", "Let's give this real time. A full pause gives you thirty minutes of space, and I'll keep time."], replies: [["Start a pause", "@rescue"], ["Message someone", "@partner"], ["Talk a bit more", "urgeTalk"]] },
  urgeTalk: { pose: "think", say: ["What usually comes right before moments like this? Tiredness, loneliness, stress, boredom?", "Naming it can take away some of its power."], replies: [["Loneliness", "lonely"], ["Stress", "stressed"], ["Boredom", "bored"], ["Tiredness", "tired"]] },
  lonely: { pose: "listen", say: ["Loneliness is one of the hardest feelings. It makes sense that you'd want relief.", "You were made for connection, and the longing itself isn't wrong."], replies: [["What can I do?", "lonely2"], ["Pray with me", "@prayer"]] },
  lonely2: { pose: "encourage", say: ["Could you reach out to one person, even with a short message? It doesn't have to explain anything.", "If that's not possible tonight, remember you're not as alone as it feels:"], verse: "ps34-18", replies: [["Write a message", "@partner"], ["Thank you", "close"]] },
  stressed: { pose: "listen", say: ["Stress can make anything that offers quick relief look appealing.", "Let's slow your body down first. Your mind will follow."], replies: [["60-second reset", "@reset"], ["Tell me more", "stressed2"]] },
  stressed2: { pose: "reflect", say: ["What's one thing weighing on you that you could hand over, even just for tonight?", "You don't have to solve it right now."], verse: "1pe5-7", replies: [["Write about it", "@journal"], ["That helps", "close"]] },
  bored: { pose: "think", say: ["Boredom is sneaky. It often isn't about the urge at all. It's about wanting to feel something.", "{act}"], replies: [["Good idea", "close"], ["Something else?", "bored2"]] },
  bored2: { pose: "encourage", say: ["Try something with your hands: cook, tidy one shelf, sketch, play an instrument.", "Small, physical and offline usually works best."], replies: [["Okay", "close"]] },
  tired: { pose: "rest", say: ["When we're tired, our defences are lower. That's not weakness. It's being human.", "Maybe the kindest thing tonight is rest. Phone outside the bedroom, lights down."], replies: [["Night prayer", "@night"], ["Okay", "close"]] },
  slip: { pose: "listen", say: ["Thank you for being honest. I'm not going anywhere.", "One moment doesn't erase the growth you've had, and it doesn't define who you are."], verse: "lam3-22", replies: [["What do I do now?", "slip2"], ["I feel ashamed", "shame"]] },
  shame: { pose: "listen", say: ["Shame tells you to hide. Grace invites you back into the light.", "You don't need to earn your way back. You can simply begin again."], verse: "rom8-1", replies: [["Help me start again", "@setback"], ["Pray with me", "@again"]] },
  slip2: { pose: "encourage", say: ["Be gentle with yourself. Then, when you're ready, a short reflection can help you learn what led here.", "No judgement. Only understanding."], replies: [["Reflect and start again", "@setback"], ["Not right now", "close"]] },
  talk: { pose: "listen", say: ["I'm listening. How has today been, honestly?"], replies: [["Pretty good", "good"], ["Hard", "hard"], ["Somewhere in between", "between"]] },
  good: { pose: "celebrate", say: ["I love hearing that. Want to capture it? Good days are worth remembering on harder ones."], replies: [["Record a small victory", "@win"], ["Write a gratitude entry", "@gratitude"]] },
  hard: { pose: "listen", say: ["I'm sorry it's been hard. You showed up here anyway. That counts.", "Would it help to check in, so you can see how you're doing?"], replies: [["Check in", "@checkin"], ["Pray with me", "@prayer"], ["Just stay a moment", "stay"]] },
  between: { pose: "reflect", say: ["In-between days are most days. Is there one thing you're grateful for, and one thing you're carrying?"], replies: [["Write it down", "@evening"], ["Maybe later", "close"]] },
  stay: { pose: "rest", say: ["Okay. No need to do anything.", "Just breathe here for a moment.", "Be still. God is near, even in the quiet."], verse: "ps46-10", replies: [["Thank you", "close"]] },
  close: { pose: "encourage", say: ["I'm proud of you for reaching out. Come back any time, day or night."], replies: [["Back to home", "@home"], ["Talk about something else", "start"], ["Talk freely with Ner", "@free"]] }
};

export function chat({ start = "start" } = {}) {
  const S = app.S, P = S.profile;
  const el = h(`<section class="view chat" aria-label="Talk with Ner"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><div class="row" style="gap:10px"><span style="width:34px;height:34px;display:inline-grid">${ner("welcome", 34)}</span><span><b style="display:block;font-weight:600;font-size:15px">Ner</b><span class="tiny" style="font-size:12px">Guided companion</span></span></div><button class="iconbtn" data-i aria-label="About Ner">${icon("help")}</button></div>
    <div class="scroll" data-sc><div class="center" data-pose style="padding:10px 0 0;transition:opacity .3s"></div><p class="tiny center" style="margin:6px 30px 0">Ner follows prepared conversations. It isn't an AI, a therapist or a voice for God.</p><div class="msgs" data-m role="log" aria-live="polite"></div></div>
    <div class="replies" data-r></div></section>`);
  const M = el.querySelector("[data-m]"), R = el.querySelector("[data-r]"), SC = el.querySelector("[data-sc]"), POSE = el.querySelector("[data-pose]");
  const scr = { el, destroy: () => timers.forEach(clearTimeout) };
  wireBack(el, scr);
  el.querySelector("[data-i]").onclick = () => open("about");
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));
  const fill = s => s.replace("{name}", P.name || "friend").replace("{act}", "Here's one idea from your plan: " + (activities(S)[0] || "step outside for a few minutes.").replace(/^./, c => c.toLowerCase()));
  const scroll = () => SC.scrollTo({ top: SC.scrollHeight, behavior: "smooth" });
  const actions = {
    rescue: () => { close(scr, { instant: true }); open("rescue"); }, reset: () => { close(scr, { instant: true }); open("reset"); },
    prayer: () => open("prayer", { set: "urge" }), again: () => open("prayer", { set: "again" }), night: () => open("prayer", { set: "night" }),
    word: () => { close(scr, { instant: true }); app.renderTab("word"); }, partner: () => partnerSheet("urge"),
    journal: () => open("editor", { type: "open" }), evening: () => open("editor", { type: "evening" }), gratitude: () => open("editor", { type: "gratitude" }),
    setback: () => { close(scr, { instant: true }); open("setback"); }, checkin: () => { close(scr, { instant: true }); open("checkin"); },
    win: () => import("./home.js").then(m => m.victorySheet()), home: () => { close(scr); app.renderTab("home"); },
    free: () => freeMode()
  };
  function go(id) {
    const n = TREE[id]; R.innerHTML = "";
    POSE.style.opacity = 0; later(() => { POSE.innerHTML = ner(n.pose, 96); POSE.style.opacity = 1; }, 200);
    let t = 300;
    n.say.forEach(line => {
      const typing = h(`<div class="msg ner typing" aria-label="Ner is typing"><i></i><i></i><i></i></div>`);
      later(() => { M.append(typing); scroll(); }, t);
      t += reduce() ? 0 : Math.min(1400, 500 + line.length * 14);
      later(() => { typing.remove(); const m = h(`<div class="msg ner"></div>`); m.textContent = fill(line); M.append(m); scroll(); }, t);
      t += 250;
    });
    if (n.verse) { const v = verse(n.verse); later(() => { const c = h(`<div class="vcard"><p></p><div class="ref"></div></div>`); c.querySelector("p").textContent = v.text; c.querySelector(".ref").textContent = v.ref + " · KJV"; M.append(c); scroll(); }, t += 300); }
    later(() => {
      n.replies.forEach(([label, next]) => {
        const b = h(`<button class="${next.startsWith("@") ? "act" : ""}"></button>`); b.textContent = label;
        b.onclick = () => {
          haptic(4); const me = h(`<div class="msg me"></div>`); me.textContent = label; M.append(me); R.innerHTML = ""; scroll();
          if (next === "@free") actions.free();
          else if (next.startsWith("@")) { actions[next.slice(1)]?.(); later(() => go("close"), 700); }
          else go(next);
        };
        R.append(b);
      });
    }, t + 200);
  }
  const reduce = () => document.documentElement.classList.contains("rm");

  // ---------- Talk freely: replies written by Claude, with consent ----------
  let hist = [], busy = false, ctrl = null;
  async function freeMode() {
    R.innerHTML = "";
    if (nativeAI.available() && !nativeAI.ready()) return needKey();
    const sample = nativeAI.available() ? nativeAI.sample : await window.claude?.use?.("sample").catch?.(() => null) ?? null;
    if (!sample) { const m = h(`<div class="msg ner"></div>`); m.textContent = "Talking freely isn't available in this view, so let's keep to the guided conversation."; M.append(m); scroll(); return later(() => go("start"), 800); }
    if (!S.prefs.aiConsent) return consent(sample);
    composer(sample);
  }
  // In the phone apps, Ner talks through the person's own Claude API key, added once.
  function needKey() {
    const c = h(`<div class="card" style="align-self:stretch;padding:20px;background:var(--s1)"><b style="display:block;font-weight:600">Talk freely</b>
      <p class="small" style="margin:10px 0 0">Ner's free replies are written by Claude. In the app, Elah uses your own Claude API key, so the conversation goes from this phone straight to Anthropic. A key costs a little per message (about one or two US cents).</p>
      <p class="small" style="margin:8px 0 0">Get a key at console.anthropic.com → API Keys. Elah keeps it ${isIOS ? "in the iPhone Keychain" : "encrypted on this phone"}.</p>
      <div class="stack" style="margin-top:16px"><button class="btn block" data-k>Add my Claude API key</button><button class="link" data-n>Stay with the guided conversation</button></div></div>`);
    M.append(c); scroll();
    c.querySelector("[data-k]").onclick = () => {
      nativeAI.askKey();
      let n = 0; const t = setInterval(() => { if (nativeAI.ready()) { clearInterval(t); c.remove(); freeMode(); } else if (++n > 240 || !c.isConnected) clearInterval(t); }, 500);
    };
    c.querySelector("[data-n]").onclick = () => { c.remove(); go("start"); };
  }
  function consent(sample) {
    const c = h(`<div class="card" style="align-self:stretch;padding:20px;background:var(--s1)"><b style="display:block;font-weight:600">Before we talk freely</b>
      <ul class="small" style="margin:10px 0 0;padding-left:18px;display:grid;gap:6px">
        <li>Ner's replies will be written by Claude, an AI made by Anthropic. Your messages, plus the triggers, motivations and helps from your plan and the patterns Elah has noticed (like your harder times), are sent to write them${nativeAI.available() ? ", from this phone straight to Anthropic" : ""}.</li>
        <li>Elah doesn't save this conversation. It's gone when you close it.</li>
        <li>Please leave out names, places and anything that could identify you or someone else.</li>
        <li>Ner is not a therapist, a doctor or a voice for God, and can get things wrong.</li></ul>
      <div class="stack" style="margin-top:16px"><button class="btn block" data-y>I understand, talk freely</button><button class="link" data-n>Stay with the guided conversation</button></div></div>`);
    M.append(c); scroll();
    c.querySelector("[data-y]").onclick = () => { S.prefs.aiConsent = true; save(); c.remove(); composer(sample); };
    c.querySelector("[data-n]").onclick = () => { c.remove(); go("start"); };
  }
  function composer(sample) {
    el.querySelector(".composer")?.remove();
    const tag = el.querySelector(".top .tiny"); if (tag) tag.textContent = "Talking freely · replies by Claude";
    const note = el.querySelector("[data-sc] > p.tiny"); if (note) note.textContent = "Replies are written by Claude, an AI. Ner isn't a therapist or a voice for God.";
    const comp = h(`<form class="composer"><button type="button" class="iconbtn" data-g aria-label="Back to guided conversation">${icon("list")}</button><input class="box" maxlength="600" placeholder="Say what's on your mind…" aria-label="Message to Ner" autocomplete="off"><button class="iconbtn" style="background:var(--lav);color:#170f24" aria-label="Send">${icon("next")}</button></form>`);
    el.append(comp); R.innerHTML = "";
    if (!hist.length) { const m = h(`<div class="msg ner"></div>`); m.textContent = "I'm listening. Take your time. What's going on?"; M.append(m); scroll(); }
    const inp = comp.querySelector("input");
    comp.querySelector("[data-g]").onclick = () => { ctrl?.abort(); comp.remove(); if (tag) tag.textContent = "Guided companion"; go("start"); };
    comp.onsubmit = e => { e.preventDefault(); const t = inp.value.trim(); if (!t || busy) return; inp.value = ""; send(sample, t); };
    setTimeout(() => inp.focus({ preventScroll: true }), 300);
  }
  async function send(sample, text) {
    busy = true;
    const me = h(`<div class="msg me"></div>`); me.textContent = text; M.append(me); scroll();
    if (CRISIS.test(text)) helpCard();
    hist.push({ role: "user", content: text });
    const msgs = hist.slice(-16); if (msgs[0].role !== "user") msgs.shift();
    msgs[0] = { role: "user", content: brief(S) + "\n\nThe person's message:\n" + msgs[0].content };
    const bubble = h(`<div class="msg ner typing" aria-label="Ner is writing"><i></i><i></i><i></i></div>`); M.append(bubble); scroll();
    ctrl = new AbortController();
    try {
      const r = await sample(msgs, { modelTier: "default", cache: false, signal: ctrl.signal, onText: ({ text: t }) => {
        if (!t || t === "Thinking...") return;
        bubble.classList.remove("typing"); bubble.style.whiteSpace = "pre-wrap";
        bubble.textContent = clean(t); scroll();
      } });
      const full = (r.text || "").trim();
      hist.push({ role: "assistant", content: full });
      bubble.classList.remove("typing"); bubble.style.whiteSpace = "pre-wrap"; bubble.textContent = clean(full) || "I'm here.";
      const vm = full.match(/\[\[verse:([a-z0-9-]+)\]\]/), am = full.match(/\[\[action:([a-z]+)\]\]/);
      if (vm) { const v = verse(vm[1]); if (v) { const c = h(`<div class="vcard"><p></p><div class="ref"></div></div>`); c.querySelector("p").textContent = v.text; c.querySelector(".ref").textContent = v.ref + " · KJV"; M.append(c); } }
      if (am && AI_ACTIONS[am[1]]) { const [label, fn] = AI_ACTIONS[am[1]]; const b = h(`<button class="pill" style="align-self:flex-start;color:var(--lav);box-shadow:inset 0 0 0 1px rgba(201,157,252,.45)"></button>`); b.textContent = label; b.onclick = () => (fn === "help" ? helpCard() : actions[fn]?.()); M.append(b); }
      scroll();
    } catch (e) {
      bubble.classList.remove("typing");
      bubble.textContent = e?.code === "bad_key" ? "Your Claude API key wasn't accepted. You can change it in Profile → Ner's free talk." : e?.code === "no_credit" ? "Your Claude account is out of credit. You can add some at console.anthropic.com, or use a guided option." : e?.code === "network" ? "I can't reach the internet right now. The guided conversation still works offline." : e?.code === "refusal" ? "I can't help with that one here. If you're struggling right now, try a pause or reach out to someone you trust." : e?.code === "rate_limited" ? "I need a short pause before I can reply. Try again in a minute, or use a guided option." : e?.code === "not_granted" ? "Talking freely was turned off for this page. The guided conversation still works." : e?.name === "AbortError" ? "…" : "I couldn't reply just now. Try again, or go back to the guided conversation.";
      hist.pop();
    }
    busy = false;
  }
  function helpCard() {
    const c = h(`<div class="notice" style="align-self:stretch">${icon("phone")}<span>If you might hurt yourself or you're in danger, please call your local emergency number (911, 999 or 112) or, in the US, call or text 988. You deserve real help right now.</span></div>`);
    const b = h(`<button class="pill" style="align-self:flex-start">${icon("help")}<span>More places to get help</span></button>`); b.onclick = () => open("help");
    M.append(c, b); scroll();
  }
  const AI_ACTIONS = { pause: ["Start a 30-minute pause", "rescue"], reset: ["Try a 60-second reset", "reset"], pray: ["Pray with me", "prayer"], partner: ["Message someone I trust", "partner"], journal: ["Write about it", "journal"], checkin: ["Check in", "checkin"], help: ["Get help now", "help"] };

  go(start === "free" ? "start" : TREE[start] ? start : "start");
  if (start === "free") later(() => freeMode(), 400);
  return scr;
}

const CRISIS = /suicid|kill (myself|me)|end (it all|my life)|don'?t want to (live|be here)|self[- ]?harm|hurt(ing)? myself|cut(ting)? myself|abus(e|ed|ing)|rape|molest|in danger|not safe/i;
const clean = t => t.replace(/\[\[[^\]]*\]\]/g, "").replace(/\[\[[^\]]*$/, "").replace(/\n{3,}/g, "\n\n").trim();
function brief(S) {
  const P = S.profile;
  const vs = VERSES.filter(v => v.cat.length).map(v => `${v.id} (${v.ref}: ${v.cat.join(", ")})`).join("; ");
  return `You are Ner, the gentle companion inside Elah, a private Christian faith-centred app that helps adults step away from unwanted sexual habits such as pornography and compulsive masturbation. Ner is a small lamp ("Thy word is a lamp unto my feet").
How to reply:
- Warm, calm, plain words. 2 to 4 short sentences. Ask at most one gentle question. Never shame, condemn, lecture or moralise; never use fear.
- Never describe sexual content. Don't pathologise the person or diagnose anything. No medical claims or promises of a cure.
- You are not God, a pastor, a therapist or a doctor; never claim to speak for God or to give professional treatment. Suggest a counsellor, pastor or trusted person when it would help.
- Never invent statistics, studies or other people's stories.
- If there is any sign of suicide, self-harm, abuse or danger, put their safety first: urge them to contact local emergency services or a crisis line (988 in the US) and a trusted person now, and add [[action:help]].
- Never write Bible text yourself. To share Scripture, add one marker like [[verse:1co10-13]] using only these ids; the app shows the exact KJV text: ${vs}.
- You may add one action marker when it would truly help: [[action:pause]] (30-minute pause), [[action:reset]] (60-second breathing reset), [[action:pray]], [[action:partner]] (message someone they trust), [[action:journal]], [[action:checkin]], [[action:help]].
- Put markers at the very end. At most one verse and one action per reply.
- Don't ask for names, places or identifying details.
What the person shared in their plan (use lightly, don't recite it): triggers: ${P.triggers.join(", ") || "not shared"}; what matters to them: ${P.motives.join(", ") || "not shared"}; what helps: ${P.grounding.join(", ") || "not shared"}. Time of day for them: ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.
${patternsBrief(S)}`;
}

// Setback: compassionate, never shaming, never shared automatically.
export function setback() {
  const S = app.S;
  const A = { before: "", trigger: "", help: "" };
  const el = h(`<section class="view setback" aria-label="Setback"><div class="top"><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button><span></span><span style="width:44px"></span></div><div class="scroll pad" data-b style="padding-bottom:40px"></div></section>`);
  const B = el.querySelector("[data-b]");
  const scr = { el }; wireBack(el, scr);
  function s1() {
    B.innerHTML = `<div class="center rise" style="padding-top:20px">${ner("listen", 110)}<h1 class="display" style="margin-top:18px">Your journey is still yours.</h1><p class="lede" style="margin:16px auto 0;max-width:30ch">A setback is a moment, not your identity. Nothing here is shared with anyone.</p></div>
     <div class="card" style="margin-top:26px;text-align:center;background:rgba(19,19,21,.7)"><p class="verse" style="font-size:20px"></p><div class="ref"></div></div>
     <div class="stack" style="margin-top:26px"><button class="btn block" data-n>Reflect for a moment</button><button class="btn soft block" data-r>Just start again</button><button class="link" data-x>Not now</button></div>`;
    const v = verse("lam3-22"); B.querySelector(".verse").textContent = v.text; B.querySelector(".ref").textContent = v.ref + " · KJV";
    B.querySelector("[data-n]").onclick = s2; B.querySelector("[data-r]").onclick = () => finish(true); B.querySelector("[data-x]").onclick = () => close(scr);
  }
  function s2() {
    B.innerHTML = `<div class="fade" style="padding-top:10px"><p class="label">1 of 3 · Optional</p><h1 class="h1" style="margin-top:10px">What was happening just before?</h1><textarea class="box" style="margin-top:20px" placeholder="Where were you, what were you doing, how did you feel?"></textarea>
      <div class="stack" style="margin-top:18px"><button class="btn block" data-n>Next</button><button class="link" data-s>Skip</button></div></div>`;
    const t = B.querySelector("textarea"); t.value = A.before;
    B.querySelector("[data-n]").onclick = () => { A.before = t.value.trim(); s3(); }; B.querySelector("[data-s]").onclick = s3;
  }
  function s3() {
    const pool = [...new Set([...S.profile.triggers, "Loneliness", "Stress", "Boredom", "Late nights", "Social media", "Fatigue", "Anxiety"])].filter(x => x !== "Something else" && x !== "I'm still figuring it out");
    B.innerHTML = `<div class="fade" style="padding-top:10px"><p class="label">2 of 3 · Optional</p><h1 class="h1" style="margin-top:10px">Did anything seem to set it off?</h1><div class="chips" style="margin-top:20px" data-c></div>
      <div class="stack" style="margin-top:22px"><button class="btn block" data-n>Next</button><button class="link" data-s>Skip</button></div></div>`;
    pool.forEach(p => { const b = h(`<button class="chip sm" aria-pressed="${A.trigger === p}"></button>`); b.textContent = p; b.onclick = () => { A.trigger = A.trigger === p ? "" : p; B.querySelectorAll("[data-c] .chip").forEach(x => x.setAttribute("aria-pressed", x.textContent === A.trigger)); }; B.querySelector("[data-c]").append(b); });
    B.querySelector("[data-n]").onclick = s4; B.querySelector("[data-s]").onclick = () => { A.trigger = ""; s4(); };
  }
  function s4() {
    B.innerHTML = `<div class="fade" style="padding-top:10px"><p class="label">3 of 3 · Optional</p><h1 class="h1" style="margin-top:10px">What might help next time?</h1><div class="chips" style="margin-top:20px" data-c></div><textarea class="box" style="margin-top:14px;min-height:90px" placeholder="Or write your own"></textarea>
      <div class="stack" style="margin-top:18px"><button class="btn block" data-n>Begin again</button></div></div>`;
    ["Phone out of the bedroom", "Start a pause sooner", "Message someone", "Go to bed earlier", "Turn on Night Guard"].forEach(p => { const b = h(`<button class="chip sm"></button>`); b.textContent = p; b.onclick = () => { const t = B.querySelector("textarea"); t.value = p; }; B.querySelector("[data-c]").append(b); });
    B.querySelector("[data-n]").onclick = () => { A.help = B.querySelector("textarea").value.trim(); finish(true); };
  }
  function finish(restart) {
    const now = Date.now(), cur = now - S.goal.start;
    S.goal.best = Math.max(S.goal.best || 0, cur);
    S.setbacks.push({ id: uid(), at: now, trigger: A.trigger, restarted: restart, answers: { before: A.before, help: A.help } });
    S.goal.start = now; S.goal.restarts = (S.goal.restarts || 0) + 1; S.celebrated = [];
    save();
    B.innerHTML = `<div class="center fade" style="padding-top:40px"><div class="orbwrap" style="width:220px;aspect-ratio:1"><canvas></canvas></div><h1 class="display" style="margin-top:10px">Today is a new beginning.</h1><p class="lede" style="margin:14px auto 0;max-width:30ch">Your pauses, journals and the days you've shown up are all still here. None of that is lost.</p>
     ${A.help ? `<div class="insight" style="margin-top:22px;text-align:left"><p class="label" style="margin:0 0 6px">Next time</p><p style="margin:0" data-h></p></div>` : ""}
     <div class="stack" style="margin-top:26px"><button class="btn block" data-h2>Return home</button><button class="btn soft block" data-p>Pray for a fresh start</button></div></div>`;
    if (A.help) B.querySelector("[data-h]").textContent = A.help;
    import("./orb.js").then(({ Orb }) => { const o = new Orb(B.querySelector("canvas"), { state: "dawn", scale: .3 }); const d0 = scr.destroy; scr.destroy = () => { o.destroy(); d0?.(); }; });
    B.querySelector("[data-h2]").onclick = () => { close(scr); app.renderTab("home", true); };
    B.querySelector("[data-p]").onclick = () => { close(scr, { instant: true }); open("prayer", { set: "again" }); app.renderTab("home", true); };
  }
  s1();
  return scr;
}
