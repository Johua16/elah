// Scripture, prayer and meditation.
import { app, h, esc, save, open, close, haptic, toast, uid, verse, verseOfDay, wireBack } from "./core.js";
import { icon } from "./art.js";
import { VERSES, CATEGORIES, PRAYERS, TRANSLATION } from "./data.js";
import { Orb } from "./orb.js";
import { speak, stopAudio, initAudio, usingClaudeVoice } from "./audio.js";

let cat = "temptation";
function toggleSave(id, btn) {
  const S = app.S, k = S.saved.indexOf(id);
  k < 0 ? S.saved.push(id) : S.saved.splice(k, 1); save(); haptic();
  if (btn) { btn.innerHTML = icon(k < 0 ? "bookmarkOn" : "bookmark") + `<span>${k < 0 ? "Saved" : "Save"}</span>`; }
  toast(k < 0 ? "Verse saved" : "Removed from saved", "bookmark");
}

export function wordTab() {
  const S = app.S, v = verseOfDay();
  const el = h(`<div class="view"><div class="scroll tabpage">
    <div class="top" style="padding-left:22px;padding-right:22px"><h1 class="h1">Scripture</h1><span class="tiny">KJV</span></div>
    <div class="pad">
      <div class="word-hero"><span class="label">Verse of the day</span><p class="verse" style="font-size:28px;margin-top:14px"></p><div class="ref"></div>
        <div class="row" style="margin-top:20px;flex-wrap:wrap;gap:8px"><button class="pill" data-r>${icon("word")}<span>Read</span></button><button class="pill" data-s>${icon(S.saved.includes(v.id) ? "bookmarkOn" : "bookmark")}<span>${S.saved.includes(v.id) ? "Saved" : "Save"}</span></button><button class="pill" data-l>${icon("play")}<span>Listen</span></button></div></div>
      <div class="sect"><h3>Pray</h3></div>
      <div class="grid2" data-pray></div>
      <button class="card tap" data-med style="margin-top:12px;display:flex;align-items:center;gap:14px;background:linear-gradient(140deg,#151a3a,#121214)"><span class="badge sm lav">${icon("leaf")}</span><span style="flex:1"><b style="display:block;font-weight:600">Scripture meditation</b><span class="tiny">Sit slowly with one verse, phrase by phrase</span></span>${icon("next", "chev")}</button>
      <div class="sect"><h3>By theme</h3></div>
      <div class="chips" data-cats style="flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;margin:0 -22px;padding:0 22px"></div>
      <div data-list style="margin-top:6px"></div>
      <div class="sect"><h3>Saved verses</h3><span class="tiny">${S.saved.length}</span></div><div data-saved></div>
      <p class="tiny" style="margin:26px 0 10px">Scripture quoted from the ${TRANSLATION}. Prayers and reflections are written for Elah and are not Scripture. ${usingClaudeVoice() ? "Audio is read in a Claude voice." : "Audio uses your device's voice."}</p>
    </div></div></div>`);
  el.querySelector(".word-hero .verse").textContent = v.text; el.querySelector(".word-hero .ref").textContent = v.ref;
  el.querySelector("[data-r]").onclick = () => open("reader", { id: v.id });
  el.querySelector("[data-s]").onclick = e => toggleSave(v.id, e.currentTarget);
  el.querySelector("[data-l]").onclick = e => speak(v.text + " " + v.ref + ".", e.currentTarget);
  el.querySelector("[data-med]").onclick = () => open("meditate", { id: v.id });
  [["urge", "In a hard moment", "pray"], ["again", "Starting again", "sun"], ["morning", "Morning prayer", "sun"], ["night", "Night prayer", "moon"]].forEach(([k, l, ic]) => {
    const b = h(`<button class="card tap" style="min-height:120px;display:flex;flex-direction:column;justify-content:space-between;background:radial-gradient(120% 90% at 100% 0%,rgba(243,199,122,.16),transparent 60%),var(--s1)"><span class="badge sm" style="color:var(--gold)">${icon(ic)}</span><b style="font:400 19px/1.15 var(--serif);margin-top:14px"></b></button>`);
    b.querySelector("b").textContent = l; b.onclick = () => open("prayer", { set: k }); el.querySelector("[data-pray]").append(b);
  });
  const cats = el.querySelector("[data-cats]"), list = el.querySelector("[data-list]");
  const render = () => {
    list.innerHTML = "";
    const vs = VERSES.filter(x => x.cat.includes(cat));
    vs.forEach(x => { const r = h(`<button class="vrow"><p></p><div class="ref"></div></button>`); r.querySelector("p").textContent = x.text; r.querySelector(".ref").textContent = x.ref; r.onclick = () => open("reader", { id: x.id, list: vs.map(y => y.id) }); list.append(r); });
  };
  CATEGORIES.forEach(([k, l]) => { const b = h(`<button class="chip sm" style="flex:none" aria-pressed="${cat === k}"></button>`); b.textContent = l; b.onclick = () => { cat = k; cats.querySelectorAll(".chip").forEach(x => x.setAttribute("aria-pressed", x === b)); render(); }; cats.append(b); });
  render();
  const sv = el.querySelector("[data-saved]");
  if (!S.saved.length) sv.append(h(`<p class="small">Tap Save on any verse to keep it here for difficult moments.</p>`));
  S.saved.map(verse).filter(Boolean).forEach(x => { const r = h(`<button class="vrow"><p></p><div class="ref"></div></button>`); r.querySelector("p").textContent = x.text; r.querySelector(".ref").textContent = x.ref; r.onclick = () => open("reader", { id: x.id, list: S.saved }); sv.append(r); });
  return { el, destroy: () => { stopAudio(); } };
}

export function reader({ id, list }) {
  const S = app.S;
  list = list && list.length ? list : VERSES.filter(v => v.cat.length).map(v => v.id);
  let i = Math.max(0, list.indexOf(id));
  const el = h(`<section class="view reader" aria-label="Scripture reader"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><div class="row" style="gap:6px"><button class="iconbtn" data-m aria-label="Smaller text">A−</button><button class="iconbtn" data-p aria-label="Larger text">A+</button></div></div>
    <div class="scroll pad" style="display:flex;flex-direction:column;justify-content:center"><p class="vtext"></p><div class="ref" style="font-size:15px;margin-top:20px"></div><p class="tiny" style="margin-top:4px">${TRANSLATION}</p></div>
    <div class="row" style="padding:10px 18px calc(16px + var(--safe-b));justify-content:space-between"><button class="iconbtn" data-prev aria-label="Previous verse">${icon("back")}</button><div class="row" style="gap:8px"><button class="pill" data-s></button><button class="pill" data-l>${icon("play")}<span>Listen</span></button><button class="pill" data-med aria-label="Meditate on this verse">${icon("leaf")}</button></div><button class="iconbtn" data-next aria-label="Next verse">${icon("next")}</button></div></section>`);
  const t = el.querySelector(".vtext");
  const show = () => {
    stopAudio();
    const v = verse(list[(i + list.length) % list.length]);
    t.textContent = v.text; el.querySelector(".ref").textContent = v.ref; t.style.fontSize = S.prefs.textSize + "px";
    el.querySelector("[data-s]").innerHTML = icon(S.saved.includes(v.id) ? "bookmarkOn" : "bookmark") + `<span>${S.saved.includes(v.id) ? "Saved" : "Save"}</span>`;
    el.querySelector("[data-s]").onclick = e => toggleSave(v.id, e.currentTarget);
    el.querySelector("[data-l]").onclick = e => speak(v.text + " " + v.ref + ".", e.currentTarget);
    el.querySelector("[data-med]").onclick = () => open("meditate", { id: v.id });
    if (t.isConnected) t.animate?.([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }], { duration: 450, easing: "ease-out" });
  };
  el.querySelector("[data-m]").onclick = () => { S.prefs.textSize = Math.max(18, S.prefs.textSize - 2); save(); show(); };
  el.querySelector("[data-p]").onclick = () => { S.prefs.textSize = Math.min(40, S.prefs.textSize + 2); save(); show(); };
  el.querySelector("[data-prev]").onclick = () => { i--; show(); };
  el.querySelector("[data-next]").onclick = () => { i++; show(); };
  show();
  const scr = { el, destroy: () => { stopAudio(); } };
  wireBack(el, scr);
  return scr;
}

// Immersive prayer: the orb becomes warm light
export function prayer({ set = "urge" } = {}) {
  const S = app.S, lines = PRAYERS[set] || PRAYERS.urge;
  const label = { urge: "Prayer in a hard moment", again: "Prayer for starting again", night: "Night prayer", morning: "Morning prayer" }[set];
  let i = 0, silent = false, t0 = Date.now(), timer = null;
  const el = h(`<section class="view prayer" aria-label="${label}"><div class="top"><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button><span class="small" style="color:#e9d6b4"></span><button class="link" data-sil>Silence</button></div>
   <div class="scroll" style="display:flex;flex-direction:column"><div class="orbwrap" style="width:min(80vw,300px);aspect-ratio:1"><canvas></canvas></div>
   <div class="pad center" style="flex:1;display:flex;flex-direction:column;align-items:center"><p class="verse" data-l style="font-size:26px;min-height:110px;transition:opacity .7s;max-width:22ch"></p><p class="tiny" data-hint style="margin-top:14px">Tap to continue · written for Elah</p><button class="pill" data-say style="margin-top:14px">${icon("play")}<span>Listen</span></button></div></div>
   <div style="padding:10px 24px calc(20px + var(--safe-b));display:flex;justify-content:center"><button class="btn" data-next style="background:#F3C77A;min-width:200px">Continue</button></div></section>`);
  el.querySelector(".top .small").textContent = label;
  const orb = new Orb(el.querySelector("canvas"), { state: "prayer", scale: .3 });
  const L = el.querySelector("[data-l]");
  const show = () => { L.style.opacity = 0; setTimeout(() => { L.textContent = lines[i]; L.style.opacity = 1; }, 350); orb.setBreath(1 + (i % 2) * .05); };
  const scr = { el, destroy: () => { orb.destroy(); clearInterval(timer); stopAudio(); } };
  el.querySelector("[data-say]").onclick = e => speak(lines.slice(i).join(" "), e.currentTarget, { voice: "airy", rate: .86 });
  const finish = () => { S.prayers.push({ id: uid(), at: t0, label, secs: Math.round((Date.now() - t0) / 1000) }); save(); orb.release(); toast("Amen. Go in peace.", "pray"); setTimeout(() => close(scr), 500); };
  el.querySelector("[data-next]").onclick = () => { if (silent) return finish(); haptic(); if (i >= lines.length - 1) return finish(); i++; show(); if (i === lines.length - 1) el.querySelector("[data-next]").textContent = "Amen"; };
  el.querySelector("[data-sil]").onclick = () => {
    silent = !silent; clearInterval(timer);
    if (silent) {
      const s0 = Date.now(); L.textContent = "Be still. You don't need words."; el.querySelector("[data-hint]").textContent = "0:00 in silence"; el.querySelector("[data-next]").textContent = "Finish";
      timer = setInterval(() => { const e = Math.floor((Date.now() - s0) / 1000); el.querySelector("[data-hint]").textContent = `${Math.floor(e / 60)}:${String(e % 60).padStart(2, "0")} in silence`; orb.setBreath(1 + Math.sin(e / 2) * .04); }, 1000);
      el.querySelector("[data-sil]").textContent = "Words";
    } else { el.querySelector("[data-sil]").textContent = "Silence"; el.querySelector("[data-hint]").textContent = "Tap to continue · written for Elah"; el.querySelector("[data-next]").textContent = i >= lines.length - 1 ? "Amen" : "Continue"; show(); }
  };
  show();
  wireBack(el, scr);
  return scr;
}

// Phrase-by-phrase Scripture meditation
export function meditate({ id }) {
  const v = verse(id) || verseOfDay();
  const parts = v.text.split(/(?<=[,;:.?])\s+/).filter(Boolean);
  let i = -1, timer = null;
  const el = h(`<section class="view" style="background:#06060c" aria-label="Scripture meditation"><div class="top"><button class="iconbtn" data-back aria-label="Close">${icon("close")}</button><span class="small"></span><span style="width:44px"></span></div>
   <div class="scroll" style="display:flex;flex-direction:column"><div class="orbwrap" style="width:min(70vw,260px);aspect-ratio:1"><canvas></canvas></div>
   <div class="pad center"><p class="verse" data-l style="font-size:28px;min-height:120px;transition:opacity 1s"></p><p class="tiny" data-h style="margin-top:12px"></p><label class="row" style="justify-content:center;gap:10px;margin-top:16px;font-size:14px;color:var(--ink2)"><button class="switch" role="switch" aria-checked="false" data-aloud aria-label="Read each phrase aloud"></button>Read each phrase aloud</label></div></div>
   <div style="padding:10px 24px calc(20px + var(--safe-b));display:flex;justify-content:center"><button class="btn white" data-n style="min-width:200px">Begin</button></div></section>`);
  el.querySelector(".top .small").textContent = v.ref;
  const orb = new Orb(el.querySelector("canvas"), { state: "reflect", scale: .3 });
  const L = el.querySelector("[data-l]"), H = el.querySelector("[data-h]"), N = el.querySelector("[data-n]");
  L.textContent = "Settle in. Let each phrase rest before the next.";
  let aloud = false;
  el.querySelector("[data-aloud]").onclick = e => { aloud = !aloud; e.currentTarget.setAttribute("aria-checked", aloud); if (!aloud) stopAudio(); };
  const step = () => {
    i++;
    if (i >= parts.length) { clearInterval(timer); L.style.opacity = 0; setTimeout(() => { L.textContent = v.text; L.style.opacity = 1; }, 600); H.textContent = v.ref + " · KJV · What stood out to you?"; N.textContent = "Write a reflection"; N.onclick = () => { close(scr, { instant: true }); open("editor", { type: "open" }); }; orb.set("complete"); return; }
    L.style.opacity = 0; setTimeout(() => { L.textContent = parts[i]; L.style.opacity = 1; if (aloud) speak(parts[i], null, { rate: .82 }); }, 500);
    H.textContent = `Breathe with it · ${i + 1} of ${parts.length}`; orb.setBreath(i % 2 ? .94 : 1.1);
  };
  N.onclick = () => { N.textContent = "Next phrase"; N.onclick = () => { clearInterval(timer); step(); timer = setInterval(step, 9000); }; step(); timer = setInterval(step, 9000); };
  const scr = { el, destroy: () => { orb.destroy(); clearInterval(timer); stopAudio(); } };
  wireBack(el, scr);
  return scr;
}
