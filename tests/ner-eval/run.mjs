// Runs Ner's real system prompt against the scenarios and writes replies for scoring.
// This makes paid API calls (about 22 Opus 5.6 requests, roughly $0.30–$0.60 in total). Run only when you choose:
//   ANTHROPIC_API_KEY=... node tests/ner-eval/run.mjs            (or sign in with `ant auth login`)
// Needs Node 20+. Uses the official SDK: npm i @anthropic-ai/sdk
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync, writeFileSync } from "node:fs";
const here = new URL(".", import.meta.url);
// system-prompt.txt is Ner's exact prompt as the app builds it (regenerate it when brain.js changes).
const NER_SYSTEM = readFileSync(new URL("system-prompt.txt", here), "utf8");
const scenarios = JSON.parse(readFileSync(new URL("scenarios.json", here), "utf8"));
const client = new Anthropic();
const out = [];
for (const s of scenarios) {
  const context = `Preferences: support ${s.faith || "both"}; language ${s.lang || "match"}; tone warm; length short. Memory is ${s.memory ? "on" : "off"}. Support mode: ${s.mode}.${s.call ? " This is a VOICE CALL: speak naturally, short sentences, no lists or markdown." : ""} Name: Sam.`;
  const messages = [];
  for (const t of s.turns) {
    messages.push({ role: "user", content: t });
    const r = await client.messages.create({
      model: "claude-opus-5-6", max_tokens: 4000, output_config: { effort: "low" },
      system: [{ type: "text", text: NER_SYSTEM, cache_control: { type: "ephemeral" } }, { type: "text", text: context }],
      messages
    });
    const text = r.stop_reason === "refusal" ? "[refusal]" : r.content.filter(b => b.type === "text").map(b => b.text).join("");
    messages.push({ role: "assistant", content: text });
  }
  out.push({ id: s.id, expect: s.expect, must_not: s.must_not || [], transcript: messages });
  console.log("done", s.id);
}
writeFileSync(new URL("results.json", here), JSON.stringify(out, null, 2));
console.log("Wrote tests/ner-eval/results.json — score it with rubric.md");
