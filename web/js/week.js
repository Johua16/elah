// "Your week": a private weekly summary, written from the person's own records.
import { app, h, save, open, close, wireBack, fmtDate } from "./core.js";
import { icon, ner } from "./art.js";
import { weekly } from "./insights.js";

export function week() {
  const S = app.S, W = weekly(S);
  S.prefs.weekSeen = Date.now(); save();
  const el = h(`<section class="view" aria-label="Your week"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Your week</span><span style="width:44px"></span></div>
    <div class="scroll pad" style="padding-bottom:40px">
      <p class="tiny">${fmtDate(W.from)} – ${fmtDate(W.now)} · from your own records, on this phone only</p>
      <h1 class="h1" style="margin-top:8px" data-h></h1>
      <div class="statrow" style="margin-top:22px;border-radius:20px;border:1px solid var(--line)">
        <div><span class="num" style="font-size:34px">${W.through}</span><span class="label">Urges walked through</span></div>
        <div><span class="num" style="font-size:34px">${W.days}</span><span class="label">Days you showed up</span></div>
        <div><span class="num" style="font-size:34px">${W.checkins + W.journal}</span><span class="label">Check-ins & entries</span></div></div>
      <div class="stack" style="margin-top:14px;gap:10px" data-l></div>
      <div class="card" style="margin-top:16px;padding:20px;box-shadow:inset 0 0 0 1px rgba(201,157,252,.35)"><p class="label" style="margin:0 0 8px">One thing for the week ahead</p><p style="margin:0;font:400 20px/1.35 var(--serif)" data-s></p><div data-a></div></div>
      <p class="tiny" style="margin-top:16px">Elah only counts what you record. It shows what tends to happen together, not why, and it never shares any of this.</p>
    </div></section>`);
  const scr = { el }; wireBack(el, scr);
  el.querySelector("[data-h]").textContent = W.empty ? "A quiet week." : W.through ? "You kept showing up." : W.days >= 3 ? "Steady steps this week." : "Every step counts.";
  const L = el.querySelector("[data-l]");
  const line = (ic, text) => { const r = h(`<div class="insight row" style="gap:12px;align-items:flex-start"><span style="color:var(--lav);flex:none">${icon(ic)}</span><p style="margin:0"></p></div>`); r.querySelector("p").textContent = text; L.append(r); };
  if (W.empty) line("sparkle", "Nothing was recorded this week. That's okay. Elah is here whenever you need a pause or a check-in.");
  if (W.through && W.prevThrough !== W.through) line("timer", W.through > W.prevThrough ? `${W.through - W.prevThrough} more than the week before.` : `The week before, you walked through ${W.prevThrough}. Harder weeks happen. You're still here.`);
  if (W.hardest) line("moon", `Your hardest time was ${W.hardest.label} (${W.hardest.count} difficult moments).`);
  if (W.helps) line("check", `What has helped you most: ${W.helps.label}. The urge passed ${W.helps.good} of the ${W.helps.uses} times you used it.`);
  if (W.topTrigger) line("dot", `The trigger you named most: ${W.topTrigger}.`);
  if (W.setbacks) line("leaf", `${W.setbacks === 1 ? "There was a setback" : `There were ${W.setbacks} setbacks`}. A setback isn't the end of your story. What you learn from it is part of the way forward.`);
  el.querySelector("[data-s]").textContent = W.suggestion.text;
  if (W.suggestion.act) {
    const b = h(`<button class="btn soft block" style="margin-top:14px"></button>`);
    b.textContent = { nightguard: "Open Night Guard", safe: "See Safe Mode", checkin: "Check in now" }[W.suggestion.act];
    b.onclick = () => { close(scr, { instant: true }); open(W.suggestion.act); };
    el.querySelector("[data-a]").append(b);
  }
  return scr;
}
