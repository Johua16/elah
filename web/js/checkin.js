// Emotional check-in: swipe through feelings, set intensity, optionally name a trigger.
import { app, h, esc, save, close, open, haptic, uid, checkAchievements, allTriggers, wireBack, toast } from "./core.js";
import { icon, character } from "./art.js";
import { EMOTIONS, INTENSITY, TRIGGERS, TRIGGER_TIPS } from "./data.js";
import { partnerSheet } from "./rescue.js";
import { victorySheet } from "./home.js";
import { intensity } from "./widgets.js";

export function checkin({ emotion: start } = {}) {
  const S = app.S;
  const C = { emotion: start || "peaceful", intensity: 1, triggers: [] };
  let idx = Math.max(0, EMOTIONS.findIndex(e => e.id === C.emotion));
  const el = h(`<section class="view checkin" aria-label="Check in"></section>`);
  const scr = { el };

  function step1() {
    const e = EMOTIONS[idx];
    el.style.backgroundColor = e.bg; el.style.color = "#111";
    el.innerHTML = `<div class="top"><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button><div class="ttl">Check in</div><span style="width:44px"></span></div>
      <div class="emo-q"><h1 class="h1">How are you feeling right now?</h1></div>
      <div class="emo-band"><div class="emo-labels">${EMOTIONS.map((x, i) => `<span data-i="${i}" role="button" tabindex="0">${x.label}</span>`).join("")}</div></div>
      <div class="carousel" tabindex="0" aria-label="Swipe to choose a feeling" role="listbox">${EMOTIONS.map((x, i) => `<div class="slide" role="option" aria-label="${x.label}">${character(x)}</div>`).join("")}</div>
      <div class="arrows"><button class="iconbtn" data-p aria-label="Previous feeling">${icon("back")}</button><button class="iconbtn" data-n aria-label="Next feeling">${icon("next")}</button></div>
      <div class="ck-foot"><div class="ck-line" data-line></div><button class="btn black" style="min-width:200px" data-go>Continue</button></div>`;
    wireBack(el, scr);
    const car = el.querySelector(".carousel"), labels = el.querySelector(".emo-labels"), band = el.querySelector(".emo-band");
    const sync = (i, instant) => {
      idx = i; const e = EMOTIONS[i];
      el.style.backgroundColor = e.bg;
      el.querySelector("[data-line]").textContent = e.line;
      labels.querySelectorAll("span").forEach((s, k) => s.classList.toggle("on", k === i));
      const s = labels.children[i];
      labels.style.transition = instant ? "none" : "";
      labels.style.transform = `translateX(${band.clientWidth / 2 - (s.offsetLeft + s.offsetWidth / 2)}px)`;
      car.setAttribute("aria-activedescendant", "");
    };
    const goTo = (i, smooth = true) => { i = (i + EMOTIONS.length) % EMOTIONS.length; car.scrollTo({ left: i * car.clientWidth, behavior: smooth ? "smooth" : "auto" }); sync(i); };
    let raf = 0;
    car.addEventListener("scroll", () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { const i = Math.round(car.scrollLeft / car.clientWidth); if (i !== idx) { haptic(5); sync(i); } }); }, { passive: true });
    labels.querySelectorAll("span").forEach(s => { s.onclick = () => goTo(+s.dataset.i); s.onkeydown = ev => { if (ev.key === "Enter") goTo(+s.dataset.i); }; });
    el.querySelector("[data-p]").onclick = () => goTo(idx - 1);
    el.querySelector("[data-n]").onclick = () => goTo(idx + 1);
    car.onkeydown = ev => { if (ev.key === "ArrowRight") goTo(idx + 1); if (ev.key === "ArrowLeft") goTo(idx - 1); };
    el.querySelector("[data-go]").onclick = () => { C.emotion = EMOTIONS[idx].id; haptic(); step2(); };
    requestAnimationFrame(() => { goTo(idx, false); sync(idx, true); });
  }

  function step2() {
    const e = EMOTIONS.find(x => x.id === C.emotion);
    el.style.backgroundColor = "#090A0A"; el.style.color = "#fff";
    el.innerHTML = `<div class="int-top" style="background:${e.bg}"><div class="top" style="position:absolute;top:0;left:0;right:0"><button class="iconbtn" data-b aria-label="Back" style="background:rgba(255,255,255,.55);color:#111;box-shadow:none">${icon("back")}</button><div class="ttl" style="color:#111;font-weight:600">Check in</div><span style="width:44px"></span></div>${character(e)}</div>
      <div class="scroll pad" style="padding-top:34px"><h1 class="h1 center">How <em class="s" style="color:${e.bg}">${e.label.toLowerCase()}</em> are you feeling?</h1><div data-r></div></div>
      <div style="padding:10px 24px calc(22px + var(--safe-b));display:flex;justify-content:center"><button class="btn white" style="min-width:200px" data-go>Next</button></div>`;
    const ch = el.querySelector(".int-top .char");
    el.querySelector("[data-r]").append(intensity(C.intensity, e.bg, INTENSITY, v => { C.intensity = v; ch.style.transform = `scale(${.9 + v * .07})`; }));
    el.querySelector("[data-b]").onclick = step1;
    el.querySelector("[data-go]").onclick = () => { haptic(); step3(); };
  }

  function step3() {
    const e = EMOTIONS.find(x => x.id === C.emotion);
    const mine = allTriggers(S), pool = [...new Set([...mine, ...TRIGGERS.filter(t => !["Something else", "I'm still figuring it out"].includes(t))])];
    el.innerHTML = `<div class="top"><button class="iconbtn" data-b aria-label="Back">${icon("back")}</button><div class="ttl" style="font-weight:600">Check in</div><span style="width:44px"></span></div>
      <div class="scroll pad"><h1 class="h1" style="margin-top:10px">What brought this on?</h1><p class="lede" style="margin-top:10px">Optional. Naming it helps you spot patterns over time.</p><div class="chips" style="margin-top:24px" data-c></div><input class="box" id="ck-other" placeholder="Something else" style="margin-top:14px"></div>
      <div style="padding:10px 24px calc(18px + var(--safe-b));display:flex;flex-direction:column;gap:4px"><button class="btn block" data-go>Save check-in</button><button class="link" data-skip>Skip this</button></div>`;
    const c = el.querySelector("[data-c]");
    pool.forEach(t => { const b = h(`<button class="chip sm" aria-pressed="${C.triggers.includes(t)}"></button>`); b.textContent = t; b.onclick = () => { const k = C.triggers.indexOf(t); k < 0 ? C.triggers.push(t) : C.triggers.splice(k, 1); b.setAttribute("aria-pressed", k < 0); haptic(4); }; c.append(b); });
    el.querySelector("[data-b]").onclick = step2;
    const fin = () => { const o = el.querySelector("#ck-other").value.trim(); if (o) C.triggers.push(o); finish(); };
    el.querySelector("[data-go]").onclick = fin;
    el.querySelector("[data-skip]").onclick = () => { C.triggers = []; finish(); };
  }

  function finish() {
    S.checkins.push({ id: uid(), at: Date.now(), emotion: C.emotion, intensity: C.intensity, triggers: C.triggers });
    checkAchievements(); save();
    const e = EMOTIONS.find(x => x.id === C.emotion), hard = ["lonely", "sad", "anxious", "stressed", "frustrated", "overwhelmed", "exhausted", "bored"].includes(e.id);
    const sug = [];
    if (e.id === "tempted" || (hard && C.intensity >= 2)) sug.push(["Start a 30-minute pause", "timer", () => { close(scr, { instant: true }); open("rescue"); }, true]);
    if (["anxious", "stressed", "overwhelmed", "frustrated"].includes(e.id)) sug.push(["60-second reset", "breath", () => { close(scr, { instant: true }); open("reset"); }]);
    if (["lonely", "sad"].includes(e.id)) sug.push([S.profile.partner.name ? "Message " + S.profile.partner.name : "Reach out to someone", "person", () => partnerSheet("talk")]);
    if (S.prefs.companion && (hard || e.id === "tempted")) sug.push(["Talk it through with Ner", "chat", () => { close(scr, { instant: true }); open("nertalk", { mode: e.id === "tempted" ? "rescue" : "listener", greet: e.id === "tempted" ? "Thanks for checking in honestly. Where are you right now, and can you step away from whatever's pulling at you?" : `You checked in feeling ${String(e.label || e.id).toLowerCase()}. Do you want to talk about it?` }); }]);
    if (e.id === "exhausted") sug.push(["A short night prayer", "moon", () => { close(scr, { instant: true }); open("prayer", { set: "night" }); }]);
    if (["happy", "peaceful", "content", "hopeful"].includes(e.id)) { sug.push(["Record a small victory", "sparkle", victorySheet]); sug.push(["Write a gratitude entry", "journal", () => { close(scr, { instant: true }); open("editor", { type: "gratitude" }); }]); }
    if (!sug.length) sug.push(["Write about it", "journal", () => { close(scr, { instant: true }); open("editor", { type: "open" }); }]);
    const tip = C.triggers.map(t => TRIGGER_TIPS[t]).find(Boolean);
    el.style.backgroundColor = "#090A0A";
    el.innerHTML = `<div class="top"><span style="width:44px"></span><div class="ttl" style="font-weight:600">Check in</div><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button></div>
      <div class="scroll pad"><div class="center" style="width:120px;margin:10px auto 0">${character(e)}</div><h1 class="h1 center" style="margin-top:14px">Thank you for checking in.</h1>
      <p class="lede center" style="margin-top:10px">${INTENSITY[C.intensity]} · ${esc(e.label)}${C.triggers.length ? " · " + esc(C.triggers.join(", ")) : ""}</p>
      ${tip ? `<div class="insight" style="margin-top:22px"><p style="font-size:18px"></p></div>` : ""}
      <p class="label" style="margin:26px 0 10px">What might help now</p><div class="stack" data-s></div>
      <div class="center" style="margin:18px 0 30px"><button class="link" data-back>Done</button></div></div>`;
    if (tip) el.querySelector(".insight p").textContent = tip;
    sug.forEach(([l, ic, fn, primary]) => { const b = h(`<button class="list-opt" ${primary ? 'style="background:rgba(201,157,252,.14);box-shadow:inset 0 0 0 1.5px var(--lav)"' : ""}><span class="row">${icon(ic)}<span></span></span>${icon("next", "chev")}</button>`); b.querySelector(".row span").textContent = l; b.onclick = fn; el.querySelector("[data-s]").append(b); });
    wireBack(el, scr);
    app.renderTab?.(app.tabName, true);
  }

  step1();
  return scr;
}
