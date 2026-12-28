// Splash and onboarding: a private conversation, one question at a time.
import { app, h, esc, save, open, close, tab, haptic, reducedMotion, checkAchievements, toast } from "./core.js";
import { Orb } from "./orb.js";
import { icon, mark, ner } from "./art.js";
import { STRUGGLES, MOTIVES, TRIGGERS, GROUNDING, FAITH, VERSES } from "./data.js";
import { clock24 } from "./widgets.js";
import { buildPlan } from "./plan.js";

export function wordmark(size = 56) {
  return `<span class="wordmark" style="font-size:${size}px" aria-label="Elah">el<span class="a">a</span>h</span>`;
}

export function splash({ returning, onDone }) {
  const el = h(`<div class="splash" role="img" aria-label="Elah"><button class="link skip">Skip</button><canvas></canvas>${wordmark(54)}<div class="tag2">Pause. Breathe. Choose.</div></div>`);
  app.root.append(el);
  const orb = new Orb(el.querySelector("canvas"), { form: 0, scale: .3 });
  let done = false;
  const finish = () => { if (done) return; done = true; el.style.transition = "opacity .6s"; el.style.opacity = "0"; setTimeout(() => { orb.destroy(); el.remove(); }, 600); onDone(); };
  el.querySelector(".skip").onclick = finish;
  el.onclick = finish;
  if (reducedMotion()) { orb.form = 1; setTimeout(finish, 700); return; }
  const t0 = performance.now(), dur = returning ? 900 : 1700;
  const grow = now => { const k = Math.min(1, (now - t0) / dur); orb.form = 1 - (1 - k) ** 3; if (k < 1 && !done) requestAnimationFrame(grow); };
  requestAnimationFrame(grow);
  setTimeout(finish, returning ? 1500 : 2900);
}

const STEPS = [
  { id: "welcome" }, { id: "alone" },
  { id: "name", q: "What should we call you?", sub: "A first name, a nickname, or nothing at all.", skip: true },
  { id: "struggles", q: "What would you like support with?", sub: "Choose any that fit. This stays with you.", skip: true, opts: STRUGGLES, key: "struggles" },
  { id: "motives", q: "What makes this journey important to you?", sub: "We'll bring these back when you need them.", skip: true, opts: MOTIVES, key: "motives" },
  { id: "triggers", q: "What usually brings these feelings on?", sub: "Noticing is the first step. Pick any.", skip: true, opts: TRIGGERS, key: "triggers", custom: true },
  { id: "hours", q: "When is it most difficult?", sub: "Tap or drag across the hours on the clock.", skip: true },
  { id: "grounding", q: "What usually helps you feel grounded?", sub: "Your pauses will suggest these first.", skip: true, opts: GROUNDING, key: "grounding" },
  { id: "faith", q: "How would you like faith to support your journey?", sub: "You can change this anytime.", skip: true, opts: FAITH, key: "faith" },
  { id: "message", q: "Leave a message for a difficult day.", sub: "Write to yourself. It will come back during a strong urge.", skip: true },
  { id: "plan" }, { id: "begin" }
];

export function onboarding({ edit = false } = {}) {
  const S = app.S, P = S.profile;
  let i = edit ? 2 : 0, dir = 1, orb = null;
  const el = h(`<section class="view ob clockbg" aria-label="Welcome to Elah"><div class="top"><button class="iconbtn" data-b aria-label="Back">${icon("back")}</button><div class="prog" aria-hidden="true"></div><button class="link support-now" data-now>Support now</button></div><div class="scroll" data-body></div><div class="foot" data-foot></div></section>`);
  const body = el.querySelector("[data-body]"), foot = el.querySelector("[data-foot]");
  const prog = el.querySelector(".prog");
  const qSteps = STEPS.filter(s => s.q);
  prog.innerHTML = qSteps.map(() => "<i></i>").join("");

  el.querySelector("[data-now]").onclick = () => open("rescue", { from: "onboarding" });
  el.querySelector("[data-b]").onclick = () => { if (i === 0 || (edit && i === 2)) return edit ? close(scr) : null; go(i - 1); };

  function go(n) { dir = n > i ? 1 : -1; i = n; render(); }
  function next() { haptic(); go(i + 1); }

  function chips(opts, key) {
    const wrap = h(`<div class="stack"></div>`);
    opts.forEach(o => {
      const b = h(`<button class="list-opt" aria-pressed="${P[key].includes(o)}"><span></span><span class="tick">${icon("check")}</span></button>`);
      b.firstChild.textContent = o;
      b.onclick = () => { const k = P[key].indexOf(o); k < 0 ? P[key].push(o) : P[key].splice(k, 1); b.setAttribute("aria-pressed", k < 0); haptic(5); };
      wrap.append(b);
    });
    return wrap;
  }

  function render() {
    const s = STEPS[i];
    orb?.destroy(); orb = null;
    el.style.background = "";
    const qi = qSteps.indexOf(s);
    el.querySelector(".top").style.visibility = s.id === "welcome" ? "hidden" : "visible";
    prog.style.visibility = qi >= 0 ? "visible" : "hidden";
    [...prog.children].forEach((x, k) => x.classList.toggle("on", k <= qi));
    body.innerHTML = ""; foot.innerHTML = "";
    const wrap = h(`<div class="qtrans ${dir < 0 ? "back" : ""}"></div>`);
    body.append(wrap); body.scrollTop = 0;
    const cont = (label = "Continue", fn = next) => { const b = h(`<button class="btn block"></button>`); b.textContent = label; b.onclick = fn; foot.append(b); return b; };
    const skip = () => { if (!s.skip) return; const b = h(`<button class="link">Skip for now</button>`); b.onclick = next; foot.append(b); };

    if (s.id === "welcome") {
      wrap.innerHTML = `<div style="height:calc(40px + var(--safe-t))"></div><div class="center" style="margin-bottom:4px">${mark(30)}</div><div class="orbwrap" style="width:min(90vw,360px);aspect-ratio:1;margin-top:-10px"><canvas></canvas></div>
        <div class="pad center rise" style="margin-top:-16px"><h1 class="display">A little space to choose again.</h1><p class="lede" style="margin:16px auto 0;max-width:30ch">Find strength, understand your patterns and take your journey one day at a time.</p></div>`;
      orb = new Orb(wrap.querySelector("canvas"), { scale: .3 });
      cont("Begin my journey");
      const n = h(`<button class="link support-now">I need support now</button>`); n.onclick = () => open("rescue", { from: "onboarding" }); foot.append(n);
    }
    if (s.id === "alone") {
      wrap.innerHTML = `<div class="q rise"><h1 class="display" style="margin-top:20px">You're not alone in this.</h1>
        <p class="lede" style="margin-top:18px">Others have faced similar struggles and found ways forward. Your journey can begin here, quietly, at your own pace.</p></div>
        <div class="pad" style="margin-top:34px"><div class="card" style="padding:26px 22px;background:linear-gradient(160deg,#17121f,#0f0f12)"><p class="verse">“There hath no temptation taken you but such as is common to man: but God is faithful.”</p><div class="ref">1 Corinthians 10:13 · KJV</div></div>
        <p class="tiny" style="margin-top:16px">Elah won't show you recovery numbers or testimonials unless they're real and verified.</p></div>`;
      cont();
    }
    if (s.q) {
      wrap.append(h(`<div class="q"><h1 class="h1"></h1><p class="lede"></p></div>`));
      wrap.querySelector("h1").textContent = s.q; wrap.querySelector(".lede").textContent = s.sub;
      const opts = h(`<div class="opts"></div>`); wrap.append(opts);
      if (s.opts) opts.append(chips(s.opts, s.key));
      if (s.custom) {
        const inp = h(`<input class="box" style="margin-top:14px" id="ob-custom" placeholder="Add your own, separated by commas" autocomplete="off">`);
        inp.value = P.customTrigger; inp.oninput = () => P.customTrigger = inp.value; opts.append(inp);
      }
      if (s.id === "name") {
        opts.innerHTML = `<input class="field" id="ob-name" placeholder="Your name or nickname" autocomplete="off" maxlength="30"><div class="row" style="margin-top:46px;align-items:flex-end;justify-content:flex-end;gap:6px"><div class="msg ner" data-hi style="opacity:0;transition:opacity .4s">Hi there. I'm Ner.</div>${ner("welcome", 92)}</div><p class="tiny" style="margin-top:18px">Ner is Elah's guide, a small lamp. Its name is Hebrew for "lamp", from Psalm 119:105.</p>`;
        const inp = opts.querySelector("input"), hi = opts.querySelector("[data-hi]");
        inp.value = P.name;
        const greet = () => { hi.style.opacity = 1; hi.textContent = inp.value.trim() ? `Hi, ${inp.value.trim()}. I'm Ner.` : "Hi there. I'm Ner."; };
        inp.oninput = () => { P.name = inp.value.trim(); greet(); };
        setTimeout(greet, 500);
        inp.onkeydown = e => { if (e.key === "Enter") next(); };
        const anon = h(`<button class="link">Stay anonymous</button>`); anon.onclick = () => { P.name = ""; next(); };
        cont(); foot.append(anon); return;
      }
      if (s.id === "hours") { opts.append(clock24(P.hours, v => P.hours = v, { bgEl: el })); }
      if (s.id === "message") {
        opts.innerHTML = `<textarea class="area" id="ob-msg" placeholder="Remember why you started. You wanted peace, freedom and the ability to make your own choices."></textarea><p class="tiny">You can edit this later in your plan.</p>`;
        const t = opts.querySelector("textarea"); t.value = P.message; t.oninput = () => P.message = t.value;
      }
      cont(); skip();
    }
    if (s.id === "plan") {
      const pl = buildPlan(S);
      wrap.innerHTML = `<div class="q"><h1 class="h1">Here's your plan${P.name ? ", " + esc(P.name) : ""}.</h1><p class="lede">Built only from what you told us. It changes whenever you do.</p></div><div class="pad rise" style="margin-top:22px" data-pl></div>`;
      const box = wrap.querySelector("[data-pl]");
      const line = (k, v) => { const r = h(`<div class="plan-line"><div class="k"></div><div class="v"></div></div>`); r.firstChild.textContent = k; r.lastChild.textContent = v; box.append(r); };
      line("Why", pl.motives.join(", "));
      if (pl.triggers.length) line("Watch for", pl.triggers.join(", "));
      if (pl.hours) line("Harder times", pl.hours);
      if (pl.grounding.length) line("What helps", pl.grounding.join(", "));
      const st = h(`<div class="card" style="margin-top:22px"><p class="label" style="margin:0 0 12px">When an urge comes</p><ol style="margin:0;padding-left:20px;display:grid;gap:8px"></ol></div>`);
      pl.steps.forEach(x => { const li = document.createElement("li"); li.textContent = x; st.querySelector("ol").append(li); });
      box.append(st);
      const rt = h(`<div class="card" style="margin-top:12px"><p class="label" style="margin:0 0 6px">A gentle daily rhythm</p></div>`);
      pl.routine.forEach(([k, v]) => { const r = h(`<div class="plan-line" style="border:0;padding:10px 0"><div class="k"></div><div class="v"></div></div>`); r.firstChild.textContent = k; r.lastChild.textContent = v; rt.append(r); });
      box.append(rt);
      box.append(h(`<p class="tiny" style="margin-top:14px">This is a starting point, not an assessment or diagnosis.</p>`));
      cont(edit ? "Save my plan" : "Continue", () => { if (edit) { save(); toast("Plan updated"); close(scr); app.renderTab?.(app.tabName, true); } else next(); });
    }
    if (s.id === "begin") {
      wrap.innerHTML = `<div class="orbwrap" style="width:min(80vw,300px);aspect-ratio:1;margin-top:10px"><canvas></canvas></div><div class="pad center rise"><h1 class="display">One moment at a time.</h1><p class="lede" style="margin:14px auto 0;max-width:32ch">Before you go in, choose where your journey lives.</p></div>
       <div class="pad stack" style="margin-top:22px" data-store></div>`;
      orb = new Orb(wrap.querySelector("canvas"), { state: "dawn", scale: .3 });
      const opts = [app.native ? ["account", "Keep it on this phone", "Encrypted with a key held by your phone's secure hardware. It never leaves the device."] : ["account", "Keep it on my Claude account", "Saved privately under your sign-in, so it's here next time. Only you can read it. It isn't end-to-end encrypted."], ["session", "Only this session", "Nothing is saved. Close this page and it's gone."]];
      const st = wrap.querySelector("[data-store]");
      if (!app.remote) S.prefs.storage = "session"; else if (app.native) S.prefs.storage = "account";
      opts.forEach(([k, t, d]) => {
        const b = h(`<button class="list-opt" aria-pressed="${S.prefs.storage === k}"><span><b style="display:block;font-weight:600"></b><span class="tiny" style="display:block;margin-top:4px"></span></span><span class="tick">${icon("check")}</span></button>`);
        b.querySelector("b").textContent = t; b.querySelector(".tiny").textContent = d;
        if (k === "account" && !app.remote) { b.disabled = true; b.style.opacity = .45; b.querySelector(".tiny").textContent = "Not available in this view. Sign in to use it."; }
        b.onclick = () => { S.prefs.storage = k; st.querySelectorAll(".list-opt").forEach(x => x.setAttribute("aria-pressed", x === b)); };
        st.append(b);
      });
      cont("Enter Elah", () => {
        S.onboarded = true; S.goal.start = S.goal.start || Date.now();
        checkAchievements(); save();
        orb?.set("complete"); orb?.release();
        setTimeout(() => { close(scr); tab("home"); }, reducedMotion() ? 0 : 500);
      });
    }
  }
  const scr = { el, destroy: () => orb?.destroy() };
  render();
  return scr;
}
