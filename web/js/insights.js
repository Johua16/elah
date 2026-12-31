// Elah's on-device learning. Everything here is counted from what the person records in Elah (pauses, Safe Mode,
// check-ins, setbacks, journal) and never leaves the phone. Patterns are shown only when there's enough data,
// and the wording says what tends to happen together, not why.
import { app, difficultMoments, hourLabel, DAY, dayKey, startOfDay, activeDays, verse, emotion } from "./core.js";
import { TRIGGER_TIPS } from "./data.js";

export const MODE_LABEL = { breathe: "Stillness (breathing)", word: "Truth (Scripture)", pray: "Strength (prayer)", plan: "Action (your plan)", connect: "Connection (reaching out)", quiet: "Quiet time", safe: "Safe Mode" };
const good = x => x.done && (x.outcome === "passed" || x.outcome === "control" || x.outcome === "safe");
const dayName = d => new Date(2024, 0, 7 + d).toLocaleDateString([], { weekday: "long" });
const urgeTimes = (S, since) => [...S.sessions.filter(x => x.kind !== "reset").map(x => x.at), ...S.setbacks.map(x => x.at)].filter(t => t >= since);

/** The 3-hour stretch of the day when difficult moments cluster, if there is one. */
export function riskWindow(S = app.S) {
  const ms = difficultMoments(S, Date.now() - 120 * DAY);
  if (ms.length < 5) return null;
  const hc = Array(24).fill(0); ms.forEach(t => hc[new Date(t).getHours()]++);
  let best = 0, start = 0;
  // The busiest 3 hours, centred on the busiest hour when there's a tie.
  let bestScore = -1;
  for (let i = 0; i < 24; i++) { const v = hc[i] + hc[(i + 1) % 24] + hc[(i + 2) % 24], sc = v * 100 + hc[(i + 1) % 24]; if (sc > bestScore) { bestScore = sc; best = v; start = i; } }
  if (best < 3 || best / ms.length < .35) return null;
  const dc = Array(7).fill(0); ms.forEach(t => dc[new Date(t).getDay()]++);
  const md = dc.indexOf(Math.max(...dc));
  const hardDay = ms.length >= 7 && dc[md] / ms.length >= .28 ? md : null;
  return { start, end: (start + 3) % 24, hours: [start, (start + 1) % 24, (start + 2) % 24], count: best, total: ms.length,
    hardDay, hardDayName: hardDay != null ? dayName(hardDay) : null, dayCount: hardDay != null ? dc[hardDay] : 0,
    label: `${hourLabel(start)} and ${hourLabel((start + 3) % 24)}`, range: `${hourLabel(start)} to ${hourLabel((start + 3) % 24)}` };
}

/** A hard time is coming up or happening now: from 45 minutes before the window until it ends. */
export function riskNow(S = app.S, now = new Date()) {
  const w = riskWindow(S);
  if (!w || (S.prefs.riskSnooze || 0) > now.getTime()) return null;
  const mins = now.getHours() * 60 + now.getMinutes();
  const since = ((mins - (w.start * 60 - 45)) % 1440 + 1440) % 1440;
  if (since > 45 + 180) return null;
  return { ...w, inside: since >= 45, today: w.hardDay === now.getDay() };
}

/** Feelings named in a check-in within 3 hours before an urge. */
export function feelingsBefore(S = app.S) {
  const urges = urgeTimes(S, 0), c = {};
  S.checkins.forEach(k => { if (k.emotion !== "tempted" && urges.some(t => t > k.at && t - k.at < 3 * 3600e3)) c[k.emotion] = (c[k.emotion] || 0) + 1; });
  const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 3 ? { id: top[0], label: emotion(top[0]).label.toLowerCase(), count: top[1] } : null;
}

/** What has helped this person get through, ranked by how often the urge passed when they used it. */
export function whatHelps(S = app.S) {
  const tally = {};
  const add = (key, kind, label, ok) => { const t = tally[key] ||= { key, kind, label, uses: 0, good: 0 }; t.uses++; if (ok) t.good++; };
  S.sessions.filter(x => x.kind === "pause" || x.kind === "safe").forEach(x => {
    const ok = good(x);
    if (x.kind === "safe") add("mode:safe", "mode", MODE_LABEL.safe, ok);
    (x.modes || []).forEach(m => m !== "safe" && MODE_LABEL[m] && add("mode:" + m, "mode", MODE_LABEL[m], ok));
    (x.did || []).forEach(d => add("did:" + d, "did", d.replace(/\.$/, ""), ok));
    (x.verses || []).forEach(v => { const vv = verse(v); if (vv) add("verse:" + v, "verse", vv.ref, ok); });
  });
  return Object.values(tally).filter(t => t.uses >= 2 && t.good >= 1)
    .map(t => ({ ...t, id: t.key.split(":").slice(1).join(":"), score: (t.good + 1) / (t.uses + 2) }))
    .sort((a, b) => b.score - a.score || b.good - a.good);
}
export const bestOf = (kind, S = app.S) => whatHelps(S).find(t => t.kind === kind) || null;
/** Put the activities that helped first. */
export function rankActivities(acts, S = app.S) {
  const score = Object.fromEntries(whatHelps(S).filter(t => t.kind === "did").map(t => [t.id, t.score]));
  return [...acts].sort((a, b) => (score[b] || 0) - (score[a] || 0));
}

/** Night Guard follows the patterns when the person asked it to: it adds hard hours, never removes any. */
export function syncNightGuard(S = app.S) {
  if (!S.prefs.autoGuard) return null;
  const w = riskWindow(S); if (!w) return null;
  const Pr = S.protect, add = w.hours.filter(hh => !Pr.nightHours.includes(hh));
  if (!add.length && Pr.night) return null;
  Pr.nightHours = [...Pr.nightHours, ...add]; Pr.night = true;
  return { added: add, label: w.range };
}

/** A short, honest summary of the last 7 days. */
export function weekly(S = app.S, now = Date.now()) {
  const from = startOfDay(now) - 6 * DAY, prevFrom = from - 7 * DAY;
  const inW = t => t >= from && t <= now, inP = t => t >= prevFrom && t < from;
  const ses = S.sessions.filter(x => inW(x.at) && x.kind !== "reset");
  const through = ses.filter(good).length, prevThrough = S.sessions.filter(x => inP(x.at) && x.kind !== "reset" && good(x)).length;
  const setbacks = S.setbacks.filter(x => inW(x.at)).length;
  const checkins = S.checkins.filter(c => inW(c.at)).length, journal = S.journal.filter(j => inW(j.at)).length;
  const act = activeDays(); let days = 0; for (let i = 0; i < 7; i++) if (act.has(dayKey(from + i * DAY))) days++;
  const ms = difficultMoments(S, from).filter(t => t <= now);
  let hardest = null;
  if (ms.length >= 2) {
    const c = {}; ms.forEach(t => { const d = new Date(t), part = d.getHours() < 5 || d.getHours() >= 21 ? "night" : d.getHours() < 12 ? "morning" : d.getHours() < 17 ? "afternoon" : "evening"; const k = dayName(d.getDay()) + " " + part; c[k] = (c[k] || 0) + 1; });
    const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; if (top[1] >= 2) hardest = { label: top[0], count: top[1] };
  }
  const helps = whatHelps(S)[0] || null;
  const trig = {}; [...S.checkins.filter(c => inW(c.at)).flatMap(c => c.triggers || []), ...S.setbacks.filter(x => inW(x.at) && x.trigger).map(x => x.trigger)].forEach(t => trig[t] = (trig[t] || 0) + 1);
  const topTrigger = Object.entries(trig).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const w = riskWindow(S), Pr = S.protect;
  let suggestion;
  if (w && !(Pr.night && w.hours.every(hh => Pr.nightHours.includes(hh)))) suggestion = { text: `Let Night Guard cover ${w.range}, your hardest stretch lately.`, act: "nightguard" };
  else if (w) suggestion = { text: `Before ${hourLabel(w.start)}, put your phone in Safe Mode for 20 minutes, ahead of the pull.`, act: "safe" };
  else if (topTrigger && TRIGGER_TIPS[topTrigger]) suggestion = { text: TRIGGER_TIPS[topTrigger], act: "checkin" };
  else if (days < 4) suggestion = { text: "Try one check-in a day this week. It takes ten seconds and helps Elah learn what helps you.", act: "checkin" };
  else suggestion = { text: helps ? `${helps.label} has helped you most. Reach for it first next time.` : "Keep showing up. You're building something steady.", act: null };
  return { from, now, days, through, prevThrough, setbacks, checkins, journal, urges: ms.length, hardest, helps, topTrigger, suggestion, empty: !ses.length && !checkins && !journal && !setbacks };
}

/** Lines for Ner's instructions, so Ner can use what Elah has noticed. Only sent with the person's consent. */
export function patternsBrief(S = app.S) {
  const out = [], w = riskWindow(S), f = feelingsBefore(S), hp = whatHelps(S).slice(0, 3);
  if (w) out.push(`harder times: between ${w.label} (${w.count} of ${w.total} difficult moments)${w.hardDayName ? `, and ${w.hardDayName}s` : ""}`);
  if (f) out.push(`a feeling that often comes before an urge: ${f.label}`);
  if (hp.length) out.push(`what has helped them before: ${hp.map(t => `${t.label} (urge passed ${t.good} of ${t.uses} times)`).join(", ")}`);
  return out.length ? "Patterns Elah has noticed from their own records (use gently, only if relevant): " + out.join("; ") + "." : "";
}
