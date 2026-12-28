// Real stories: shared with consent, reviewed by the owner before anyone else sees them.
import { app, h, esc, open, close, toast, sheet, confirmSheet, fmtDate, uid, wireBack } from "./core.js";
import { icon, ner } from "./art.js";
import { STORIES } from "./data.js";

const THEMES = ["Late nights", "Accountability", "Starting again", "Loneliness", "Faith", "Small steps", "Marriage", "Other"];
let ctx = null;
async function conn() {
  if (ctx) return ctx;
  try {
    const db = await window.claude?.use?.("db"), user = await window.claude?.use?.("user");
    if (!db || !user) return null;
    const id = await user.id();
    const owner = !!(await user.isOwner?.()) || !!(await user.canEdit?.());
    const canWrite = await user.can?.("data.write");
    ctx = { db, id, owner, canWrite: canWrite !== false };
  } catch (e) { ctx = null; }
  return ctx;
}
const docs = snap => (snap?.docs || []).map(d => ({ ...d.data(), _id: d.id }));

export function stories() {
  const el = h(`<section class="view" aria-label="Real stories"><div class="top"><button class="iconbtn" data-back aria-label="Back">${icon("back")}</button><span class="ttl" style="font-weight:600">Real stories</span><span style="width:44px"></span></div>
   <div class="scroll pad" style="padding-bottom:40px"><p class="lede">Moments from people walking the same road, shared with their permission. Names and identifying details are left out.</p>
   <div data-mod></div><div data-mine></div><div data-s style="margin-top:16px"><p class="tiny">Loading stories…</p></div>
   <div class="card" style="margin-top:20px;text-align:center;padding:24px 20px" data-share><span class="badge sm lav" style="margin:0 auto 12px">${icon("edit")}</span><h2 class="h3">Has something helped you?</h2><p class="small" style="margin:8px 0 16px">Your story could help someone in a hard moment. It's reviewed before it appears.</p><button class="btn" data-w>Share your story</button></div>
   </div></section>`);
  const scr = { el }; wireBack(el, scr);
  el.querySelector("[data-w]").onclick = () => form(render);
  const timer = setTimeout(() => { if (!loaded) showList([], "Stories couldn't load right now."); }, 10000);
  let loaded = false;
  async function render() {
    const c = await conn();
    if (!c) { loaded = true; clearTimeout(timer); el.querySelector("[data-w]").disabled = true; el.querySelector("[data-share] .small").textContent = "Sharing needs you to be signed in to Claude."; return showList([]); }
    let list = [];
    try { list = docs(await c.db.collection("stories").get()).sort((a, b) => b.at - a.at); } catch (e) {}
    loaded = true; clearTimeout(timer); showList(list);
    // Your own pending story
    const mine = el.querySelector("[data-mine]"); mine.innerHTML = "";
    try {
      const s = await c.db.doc("submissions/" + c.id).get();
      if (s.exists) {
        const d = s.data(), card = h(`<div class="notice info" style="margin-top:16px">${icon("timer")}<span><b>Your story is waiting for review.</b> “<span data-t></span>” · sent ${fmtDate(d.at)}. <button class="link" data-x style="padding:0;min-height:0;color:var(--lav)">Withdraw it</button></span></div>`);
        card.querySelector("[data-t]").textContent = d.title;
        card.querySelector("[data-x]").onclick = () => confirmSheet({ title: "Withdraw your story?", text: "It will be deleted and won't be reviewed.", yes: "Withdraw", onYes: async () => { await c.db.doc("submissions/" + c.id).delete().catch(() => {}); toast("Story withdrawn"); render(); } });
        mine.append(card);
      }
    } catch (e) {}
    if (!c.canWrite) { el.querySelector("[data-w]").disabled = true; el.querySelector("[data-share] .small").textContent = "To share a story, ask whoever shared Elah with you for Contributor access."; }
    // Owner moderation
    const mod = el.querySelector("[data-mod]"); mod.innerHTML = "";
    if (c.owner) {
      let subs = [];
      try { subs = docs(await c.db.collection("submissions").get()).sort((a, b) => a.at - b.at); } catch (e) {}
      const b = h(`<button class="setrow" style="margin-top:14px"><span class="badge sm lav">${icon("check")}</span><span class="tx"><b>Review shared stories</b><span>${subs.length ? subs.length + " waiting" : "Nothing waiting"} · only you see this</span></span>${icon("next", "chev")}</button>`);
      b.onclick = () => review(subs, render); mod.append(b);
    }
  }
  function showList(list, err) {
    const S = el.querySelector("[data-s]"); S.innerHTML = "";
    if (err) S.append(h(`<p class="small">${esc(err)}</p>`));
    list.forEach(s => S.append(storyCard(s, false, el)));
    if (!list.length) {
      S.append(h(`<div class="card center" style="padding:24px 20px">${ner("read", 76)}<h3 class="h3" style="margin-top:10px">No stories shared yet.</h3><p class="small" style="margin:8px 0 0">The ones below are samples written to show the layout. They aren't real people.</p></div>`));
      STORIES.forEach(s => S.append(storyCard({ title: s.title, tag: s.tag, text: s.lines }, true, el)));
    }
  }
  render();
  return scr;
}

function storyCard(s, sample) {
  const c = h(`<div class="card" style="margin-top:12px;padding:24px 22px"><span class="tag lav"></span><h2 class="h3" style="margin:14px 0 10px"></h2><p style="font:400 19px/1.4 var(--serif);color:#e6e6ec;margin:0;white-space:pre-wrap"></p><p class="tiny" style="margin:12px 0 0"></p></div>`);
  c.querySelector(".tag").textContent = s.tag || "Story";
  c.querySelector("h2").textContent = s.title;
  c.querySelector("p").textContent = "“" + s.text + "”";
  c.querySelector(".tiny").textContent = sample ? "Sample story · not a real person" : "Shared with permission" + (s.at ? " · " + new Date(s.at).toLocaleDateString([], { month: "long", year: "numeric" }) : "");
  return c;
}

function form(after) {
  sheet({
    title: "Share your story",
    html: `<input class="box" id="st-t" maxlength="60" placeholder="A short title"><div class="chips" data-th style="margin:12px 0"></div>
      <textarea class="box" id="st-x" maxlength="800" placeholder="What helped you? What would you tell someone in a hard moment?" style="min-height:150px"></textarea><p class="tiny" data-n style="text-align:right;margin:4px 0 10px">0 / 800</p>
      <div class="stack" data-c style="gap:8px"></div>
      <p class="tiny" style="margin:12px 0 0">Your name isn't attached. The person who runs this Elah reviews every story, may shorten it or remove details, and can see when it was sent. You can withdraw it while it's waiting.</p>
      <div class="stack" style="margin-top:16px"><button class="btn block" data-s disabled>Send for review</button></div>`,
    mount: (s, cl) => {
      let theme = "";
      THEMES.forEach(t => { const b = h(`<button class="chip sm" aria-pressed="false"></button>`); b.textContent = t; b.onclick = () => { theme = t; s.querySelectorAll("[data-th] .chip").forEach(x => x.setAttribute("aria-pressed", x === b)); check(); }; s.querySelector("[data-th]").append(b); });
      const consents = ["This is my own story.", "I'm okay with it being shown to others in Elah, without my name.", "I've left out names, places and details that could identify me or anyone else."];
      consents.forEach(t => { const b = h(`<button class="list-opt" aria-pressed="false" style="min-height:52px;padding:10px 14px"><span class="small" style="color:#fff"></span><span class="tick">${icon("check")}</span></button>`); b.querySelector("span").textContent = t; b.onclick = () => { b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"); check(); }; s.querySelector("[data-c]").append(b); });
      const T = s.querySelector("#st-t"), X = s.querySelector("#st-x"), go = s.querySelector("[data-s]");
      function check() { s.querySelector("[data-n]").textContent = X.value.length + " / 800"; go.disabled = !(T.value.trim() && X.value.trim().length >= 40 && theme && [...s.querySelectorAll("[data-c] .list-opt")].every(b => b.getAttribute("aria-pressed") === "true")); }
      T.oninput = check; X.oninput = check;
      go.onclick = async () => {
        const c = await conn(); if (!c) return toast("Sign in to Claude to share a story", "help");
        go.disabled = true; go.textContent = "Sending…";
        try {
          await c.db.doc("submissions/" + c.id).set({ title: T.value.trim(), tag: theme, text: X.value.trim(), at: Date.now(), consent: { own: true, show: true, anonymised: true } });
          cl(); toast("Thank you. Your story is waiting for review.", "check"); after();
        } catch (e) { go.disabled = false; go.textContent = "Send for review"; toast("It couldn't be sent. You may not have permission to share here.", "help"); }
      };
    }
  });
}

function review(subs, after) {
  sheet({
    title: "Review shared stories",
    html: `<p class="lede center" style="margin:-4px 0 16px">Remove anything identifying before approving. Approved stories are visible to everyone who can open Elah.</p><div data-l></div>`,
    mount: (s, cl) => {
      const L = s.querySelector("[data-l]");
      if (!subs.length) L.append(h(`<p class="small center">Nothing is waiting.</p>`));
      subs.forEach(d => {
        const c = h(`<div class="card" style="margin-bottom:12px"><div class="row between"><span class="tag lav"></span><span class="tiny"></span></div><input class="box" maxlength="60" style="margin-top:12px"><textarea class="box" maxlength="800" style="margin-top:8px;min-height:130px"></textarea><div class="row" style="margin-top:12px;gap:8px"><button class="btn" data-a style="flex:1">Approve</button><button class="btn soft" data-d style="flex:1">Decline</button></div></div>`);
        c.querySelector(".tag").textContent = d.tag; c.querySelector(".tiny").textContent = fmtDate(d.at);
        c.querySelector("input").value = d.title; c.querySelector("textarea").value = d.text;
        const c2 = () => conn();
        c.querySelector("[data-a]").onclick = async () => {
          const x = await c2(); if (!x) return;
          try { await x.db.doc("stories/" + uid()).set({ title: c.querySelector("input").value.trim(), tag: d.tag, text: c.querySelector("textarea").value.trim(), at: Date.now() }); await x.db.doc("submissions/" + d._id).delete(); c.remove(); toast("Approved and shared"); after(); }
          catch (e) { toast("Couldn't approve it. Try again.", "help"); }
        };
        c.querySelector("[data-d]").onclick = async () => {
          const x = await c2(); if (!x) return;
          try { await x.db.doc("submissions/" + d._id).delete(); c.remove(); toast("Declined and deleted"); after(); } catch (e) { toast("Couldn't delete it. Try again.", "help"); }
        };
        L.append(c);
      });
      // Owner can also remove an approved story
      conn().then(async x => {
        if (!x) return;
        const live = docs(await x.db.collection("stories").get().catch(() => null));
        if (!live.length) return;
        L.append(h(`<p class="label" style="margin:18px 0 8px">Approved stories</p>`));
        live.sort((a, b) => b.at - a.at).forEach(st => { const r = h(`<div class="setrow"><span class="tx"><b></b></span><button class="iconbtn" aria-label="Remove story">${icon("trash")}</button></div>`); r.querySelector("b").textContent = st.title; r.querySelector("button").onclick = () => { x.db.doc("stories/" + st._id).delete().then(() => { r.remove(); toast("Story removed"); after(); }).catch(() => toast("Couldn't remove it", "help")); }; L.append(r); });
      });
    }
  });
}
