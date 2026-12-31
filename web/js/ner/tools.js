// What Ner can do inside Elah. Ner only ever *suggests* an action (a marker in its reply).
// The person taps to run it, Elah runs it, and only then is Ner told it happened (as an app event).
import { app, save, open, close, toast, sheet, esc, h, confirmSheet } from "../core.js";
import { partnerSheet } from "../rescue.js";
import { safeActive } from "../safe.js";

/** run(ctx) returns the event Ner will be told about, or null if nothing happened yet. */
export const ACTIONS = {
  valley:     { label: "Start a 30-minute Valley session", icon: "timer", stone: "stillness", run: c => { c.leave?.(); open("rescue"); return "opened a 30-minute Valley session (Rescue Mode)"; } },
  extend:     { label: "Add 10 more minutes", icon: "timer", run: () => { const A = app.S.active; if (!A) { toast("There's no Valley session running", "help"); return null; } A.end += 10 * 60e3; A.base += 10; save(); toast("10 minutes added", "timer"); return "added 10 minutes to the Valley session"; } },
  safe:       { label: "Set up Safe Mode", icon: "shield", stone: "action", run: c => { if (safeActive()) { toast("Safe Mode is already on", "shield"); return null; } c.leave?.(); open("safe"); return "opened Safe Mode (they still choose whether to start it)"; } },
  breathe:    { label: "Breathe with me (60 seconds)", icon: "breath", stone: "stillness", run: c => { c.breathe ? c.breathe() : open("reset"); return "started a breathing exercise"; } },
  pray:       { label: "Pray with me", icon: "pray", stone: "strength", run: c => { c.pray ? c.pray() : open("prayer", { set: "urge" }); return "opened guided prayer"; } },
  scripture:  { label: "Read Scripture", icon: "word", stone: "truth", run: c => { c.leave?.(); app.renderTab("word"); return "opened the Scripture tab"; } },
  message:    { label: "Show my message to myself", icon: "heart", stone: "truth", run: () => { const m = app.S.profile.message; sheet({ title: "From you, for a hard day", html: m ? `<p class="verse" style="font-size:22px;text-align:center">“${esc(m)}”</p>` : `<p class="lede center">You haven't written one yet. You can add it in your plan.</p>` }); return m ? "showed them the message they wrote to themselves" : null; } },
  trusted:    { label: "Message someone I trust", icon: "chat", stone: "connection", run: () => { partnerSheet("urge"); return "opened a message to someone they trust (nothing is sent unless they send it)"; } },
  journal:    { label: "Write it in my journal", icon: "journal", stone: "truth", run: c => { if (c.draft) app.S.draft = { type: "open", title: c.draft.title || "", body: c.draft.body || "" }; open("editor", { type: "open" }); return "opened the journal" + (c.draft ? " with a draft to edit" : ""); } },
  checkin:    { label: "Check in", icon: "dot", run: () => { open("checkin"); return "opened a check-in"; } },
  progress:   { label: "Show my progress", icon: "map", inline: "progress" },
  patterns:   { label: "Show my patterns", icon: "list", inline: "patterns" },
  checkins:   { label: "Set up check-ins from Ner", icon: "bell", run: () => { open("nercheckins"); return "opened check-in settings"; } },
  plan:       { label: "Update my plan", icon: "edit", run: () => { open("onboarding", { edit: true }); return "opened their plan"; } },
  memory:     { label: "What Ner knows about me", icon: "person", run: () => { open("nermemory"); return "opened what Ner remembers"; } },
  protection: { label: "Protection settings", icon: "shield", run: () => { open("protection"); return "opened protection settings"; } },
  nightguard: { label: "Night Guard", icon: "moon", run: () => { open("nightguard"); return "opened Night Guard"; } },
  week:       { label: "See my week", icon: "calendar", run: () => { open("week"); return "opened their weekly summary"; } },
  call:       { label: "Call Ner", icon: "phone", run: c => { c.call ? c.call() : open("nercall"); return "switched to a voice call"; } },
  help:       { label: "Get help now", icon: "help", run: () => { open("help"); return "opened crisis and emergency resources"; } }
};

export const ACTION_LIST = Object.keys(ACTIONS).filter(k => !ACTIONS[k].hidden);

/** A tappable suggestion. ctx: { leave, breathe, pray, call, draft, onEvent(text), inline(kind) } */
export function actionButton(key, ctx = {}) {
  const A = ACTIONS[key]; if (!A) return null;
  const b = h(`<button class="pill ner-act"><span></span></button>`);
  b.querySelector("span").textContent = A.label;
  b.onclick = () => {
    if (A.inline) { ctx.inline?.(A.inline); return; }
    const ev = A.run(ctx);
    if (ev) ctx.onEvent?.(ev);
  };
  return b;
}
