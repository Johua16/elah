// The living personal plan: built only from what the person chose.
import { ACTIVITIES, DEFAULT_ACTIVITIES } from "./data.js";
import { app, allTriggers, rangesLabel, hourLabel } from "./core.js";

export function activities(S = app.S) {
  const a = S.profile.grounding.map(g => ACTIVITIES[g]).filter(Boolean);
  return a.length ? a : DEFAULT_ACTIVITIES;
}

export function buildPlan(S = app.S) {
  const p = S.profile, faith = p.faith.filter(f => f !== "I prefer practical support for now");
  const hours = p.hours, late = hours.some(x => x >= 21 || x <= 3);
  const steps = ["Tap the orb and start a 30-minute pause. Nothing to fill in first."];
  steps.push(activities(S)[0]);
  if (p.partner.name) steps.push(`Send ${p.partner.name} a short message. You review it before anything is sent.`);
  else if (p.grounding.includes("Talking to someone")) steps.push("Reach out to someone you trust.");
  if (p.message) steps.push("Read the message you left yourself.");
  if (faith.includes("Guided prayers")) steps.push("Pray the guided prayer for difficult moments.");

  const routine = [];
  routine.push(["Morning", faith.includes("Daily Bible verses") ? "Read the verse of the day and set one small intention." : "Set one small, practical intention for the day."]);
  if (p.motives.length) routine.push(["Midday", "A 60-second reset whenever you need it."]);
  if (late) {
    const first = hours.filter(x => x >= 18).sort((a, b) => a - b)[0] ?? hours[0];
    routine.push(["Evening", `Before ${hourLabel((first + 23) % 24)}, move your phone out of your bedroom.`]);
    routine.push(["Night", "Turn on Night Guard for your harder hours."]);
  } else routine.push(["Evening", p.grounding.includes("Journaling") ? "A short evening reflection." : "Notice what challenged you today."]);
  if (faith.includes("Guided prayers") || faith.includes("Christian devotionals")) routine.push(["Before sleep", "A short night prayer."]);

  return {
    motives: p.motives.length ? p.motives : ["Your own reasons"],
    triggers: allTriggers(S),
    hours: hours.length ? rangesLabel(hours) : "",
    grounding: p.grounding,
    steps, routine
  };
}
