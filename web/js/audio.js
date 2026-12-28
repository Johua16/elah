// Read-aloud: a Claude voice where the platform offers one, the device's voice otherwise.
import { toast } from "./core.js";
import { icon } from "./art.js";
import { isNative, say, hush } from "./native.js";

let tts = null, ready = null, activeBtn = null, idleLabel = "Listen";
const deviceOK = () => "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

export function initAudio() {
  if (ready) return ready;
  ready = (async () => {
    try { tts = await window.claude?.use?.("tts"); } catch (e) { tts = null; }
    tts?.onState?.(({ state }) => { if (state === "idle") resetBtn(); });
  })();
  return ready;
}
export const audioAvailable = () => isNative || !!tts || deviceOK();
window.elahSpoke = () => resetBtn();
export const usingClaudeVoice = () => !!tts;

function resetBtn() { if (activeBtn) { activeBtn.innerHTML = icon("play") + `<span>${idleLabel}</span>`; activeBtn.setAttribute("aria-pressed", "false"); } activeBtn = null; }
function setBtn(btn, label) { resetBtn(); idleLabel = label; activeBtn = btn; if (btn) { btn.innerHTML = icon("stop") + "<span>Stop</span>"; btn.setAttribute("aria-pressed", "true"); } }

export function stopAudio() {
  if (isNative) hush();
  try { tts?.stop?.(); } catch (e) {}
  try { if (deviceOK()) speechSynthesis.cancel(); } catch (e) {}
  resetBtn();
}

// Toggle: tapping the same button again stops it.
export async function speak(text, btn, { label = "Listen", rate = 0.92, voice = "rounded" } = {}) {
  if (btn && btn === activeBtn) return stopAudio();
  stopAudio();
  setBtn(btn, label);
  if (isNative && say(text, rate)) return;
  if (tts) {
    try { await tts.speak(text.slice(0, 2000), { voice, rate, language: "en" }); resetBtn(); return; }
    catch (e) {
      if (e?.code === "viewer_stopped" || e?.code === "interrupted") return resetBtn();
      if (e?.code === "not_granted") tts = null; // fall through to the device voice
      else if (e?.code === "rate_limited") { resetBtn(); return toast("Audio is busy. Try again in a moment.", "help"); }
      else if (e?.code === "busy") { resetBtn(); return toast("Finish dictating first, then tap Listen.", "help"); }
    }
  }
  if (!deviceOK()) { resetBtn(); return toast("Audio isn't available here", "help"); }
  try {
    const u = new SpeechSynthesisUtterance(text); u.rate = rate * 0.94;
    u.onend = resetBtn; u.onerror = resetBtn;
    speechSynthesis.speak(u);
  } catch (e) { resetBtn(); toast("Audio isn't available here", "help"); }
}
