// Ner's own corner of the person's data: preferences, user-approved memories, conversations and check-ins.
// Added alongside existing data so earlier journeys load unchanged.
import { app, save, uid } from "../core.js";

const DEFAULTS = () => ({
  setup: false,            // finished "Meet Ner"
  adult: false,            // confirmed 18+ (Elah is designed for adults)
  memory: false,           // long-term memory, off until the person turns it on
  history: true,           // keep conversations on this phone (each can be deleted; private ones never are kept)
  faith: "both",           // "faith" | "practical" | "both"
  lang: "match",           // "match" | "standard" | "nigerian" | "pidgin"
  tone: "warm",            // "calm" | "warm" | "gentle" | "direct"
  length: "short",         // "short" | "balanced" | "deeper"
  voice: { id: "", gender: "any", rate: 1, captions: true },
  memories: [],            // { id, text, kind, at }
  convos: [],              // { id, at, updated, title, kind: "text"|"call", msgs: [{ role, content, at }], summary }
  checkins: { on: false, slots: [], quiet: [22, 7], max: 2, snoozeUntil: 0, last: 0 },
  callSummaries: true      // offer a summary after a call (made only if the person asks)
});

export function N(S = app.S) {
  // Fill in missing settings in place, so every screen shares the same object.
  const d = DEFAULTS();
  if (!S.ner || typeof S.ner !== "object") S.ner = {};
  for (const k in d) if (!(k in S.ner)) S.ner[k] = d[k];
  for (const k of ["voice", "checkins"]) for (const j in d[k]) if (!(j in S.ner[k])) S.ner[k][j] = d[k][j];
  return S.ner;
}

// ---------- memory: only what the person approved ----------
export const MEM_KINDS = { name: "What to call you", goal: "Goals", motive: "Why it matters", faith: "Faith", trigger: "Harder moments", helps: "What helps", style: "How you like to talk", milestone: "Milestones", note: "Notes" };

export function remember(text, kind = "note") {
  const n = N(); text = String(text || "").trim().slice(0, 240);
  if (!n.memory || !text || n.memories.some(m => m.text.toLowerCase() === text.toLowerCase())) return null;
  const m = { id: uid(), text, kind: MEM_KINDS[kind] ? kind : "note", at: Date.now() };
  n.memories.push(m); save(); return m;
}
export function forget(id) { const n = N(); n.memories = n.memories.filter(m => m.id !== id); save(); }
export function forgetAll() { const n = N(); n.memories = []; save(); }

// ---------- conversations ----------
export function newConvo(kind = "text", priv = false) {
  return { id: uid(), at: Date.now(), updated: Date.now(), title: "", kind, msgs: [], private: priv };
}
/** Keep a conversation on this phone, unless it is private or the person turned history off. */
export function keepConvo(c) {
  const n = N();
  if (c.private || !n.history || !c.msgs.some(m => m.role === "user")) return;
  c.updated = Date.now();
  if (!c.title) c.title = c.msgs.find(m => m.role === "user").content.slice(0, 60);
  const i = n.convos.findIndex(x => x.id === c.id);
  if (i >= 0) n.convos[i] = c; else n.convos.unshift(c);
  n.convos = n.convos.slice(0, 60);
  save();
}
export function deleteConvo(id) { const n = N(); n.convos = n.convos.filter(c => c.id !== id); save(); }
export function deleteAllConvos() { N().convos = []; save(); }
