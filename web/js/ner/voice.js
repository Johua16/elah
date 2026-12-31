// Voice for Ner's calls, provider-independent. Today: the phone's own speech recognition and voices
// (iPhone: Apple Speech, on-device where the phone supports it; Android: the system recogniser; browser: Web Speech).
// No audio is recorded or kept by Elah. Only the recognised words of a turn go to the AI provider, like a text message.
const N = window.ElahNative;
const call = (m, ...a) => { try { return N && typeof N[m] === "function" ? N[m](...a) : undefined; } catch { return undefined; } };

const listeners = { hear: null, speech: null };
if (N) {
  window.__elahHear = (kind, data) => listeners.hear?.(kind, data);
  window.__elahSpeech = (kind, data) => listeners.speech?.(kind, data);
}

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export const voice = {
  kind: N && typeof N.hearStart === "function" ? "native" : SR && window.speechSynthesis ? "web" : "none",
  /** Can this device hear and speak? bargeIn: can the person interrupt by talking (needs echo cancellation). */
  caps() {
    if (this.kind === "native") { try { return JSON.parse(call("voiceCaps") || "{}"); } catch { return {}; } }
    return { listen: !!SR, speak: !!window.speechSynthesis, bargeIn: false, onDevice: false };
  },
  voices() {
    if (this.kind === "native") { try { return JSON.parse(call("voices") || "[]"); } catch { return []; } }
    return (window.speechSynthesis?.getVoices() || []).filter(v => /^en/i.test(v.lang)).map(v => ({ id: v.voiceURI, name: v.name, lang: v.lang, quality: v.localService ? "device" : "network" }));
  },

  // ---------- hearing ----------
  _rec: null, _ms: null, _ac: null, _raf: 0,
  listen({ lang = "en-US", onPartial, onFinal, onLevel, onError, onEnd } = {}) {
    if (this.kind === "native") {
      listeners.hear = (k, d) => ({ partial: () => onPartial?.(d), final: () => onFinal?.(d), level: () => onLevel?.(+d), error: () => onError?.(d), denied: () => onError?.("denied"), end: () => onEnd?.() })[k]?.();
      const r = call("hearStart", lang);
      if (r === "denied") onError?.("denied"); else if (r === "unavailable") onError?.("unavailable");
      return;
    }
    if (!SR) { onError?.("unavailable"); return; }
    const rec = new SR(); this._rec = rec;
    rec.lang = lang; rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
    rec.onresult = e => { let fin = "", part = ""; for (const r of e.results) (r.isFinal ? (fin += r[0].transcript) : (part += r[0].transcript)); if (fin) onFinal?.(fin.trim()); else onPartial?.(part.trim()); };
    rec.onerror = e => onError?.(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied" : e.error === "no-speech" ? "silence" : e.error === "network" ? "network" : e.error);
    rec.onend = () => onEnd?.();
    try { rec.start(); } catch { onError?.("busy"); }
    // microphone level for the orb (browser only; native sends its own)
    if (!this._ms && navigator.mediaDevices?.getUserMedia) navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then(ms => {
      this._ms = ms; const ac = this._ac = new (window.AudioContext || window.webkitAudioContext)(); const an = ac.createAnalyser(); an.fftSize = 512;
      ac.createMediaStreamSource(ms).connect(an); const buf = new Uint8Array(an.fftSize);
      const tick = () => { an.getByteTimeDomainData(buf); let s = 0; for (const v of buf) s += ((v - 128) / 128) ** 2; onLevel?.(Math.min(1, Math.sqrt(s / buf.length) * 4)); this._raf = requestAnimationFrame(tick); }; tick();
    }).catch(() => {});
  },
  stopListening() {
    if (this.kind === "native") { call("hearStop"); listeners.hear = null; return; }
    try { this._rec?.abort(); } catch {} this._rec = null;
  },
  releaseMic() {
    this.stopListening();
    cancelAnimationFrame(this._raf); this._ms?.getTracks().forEach(t => t.stop()); this._ms = null; this._ac?.close().catch(() => {}); this._ac = null;
    if (this.kind === "native") call("voiceEnd");
  },

  // ---------- speaking ----------
  _q: [], _speaking: false, _cb: null,
  /** Queue text to say. Sentences are queued as they stream in, so Ner starts speaking sooner. */
  say(text, opts = {}) { if (!text.trim()) return; this._q.push({ text, opts }); if (!this._speaking) this._next(); },
  _next() {
    const it = this._q.shift();
    if (!it) { this._speaking = false; this._cb?.onIdle?.(); return; }
    this._speaking = true; const o = it.opts; this._cb = o;
    const done = () => { o.onLevel?.(0); this._next(); };
    if (this.kind === "native") {
      listeners.speech = (k, d) => { if (k === "start") o.onStart?.(); if (k === "word") pulse(o, d); if (k === "end") done(); if (k === "level") o.onLevel?.(+d); };
      if (call("speakVoice", it.text, JSON.stringify({ voice: o.voice || "", rate: o.rate || 1 })) === false) done();
      return;
    }
    const u = new SpeechSynthesisUtterance(it.text);
    const v = speechSynthesis.getVoices().find(v => v.voiceURI === o.voice); if (v) u.voice = v;
    u.rate = o.rate || 1; u.onstart = () => o.onStart?.(); u.onboundary = e => pulse(o, e.charLength || 4); u.onend = u.onerror = done;
    speechSynthesis.speak(u);
  },
  get speaking() { return this._speaking; },
  /** Stop speaking now (the person interrupted). */
  hush() { this._q = []; this._speaking = false; if (this.kind === "native") { listeners.speech = null; call("stopSpeaking"); } else speechSynthesis?.cancel(); this._cb?.onLevel?.(0); },
  preview(id, text = "Hi, I'm Ner. I'm here whenever you need a moment.") { this.hush(); this.say(text, { voice: id }); }
};

// Phone voices don't expose their audio, so while speaking the orb follows each spoken word:
// a quick rise and fall per word, sized by its length. (On the web with an audio stream it can use real amplitude.)
function pulse(o, len) {
  if (!o.onLevel) return;
  const peak = Math.min(1, .45 + (+len || 4) * .06), bands = Array.from({ length: 12 }, () => Math.random() * peak);
  o.onLevel(peak, bands); clearTimeout(o._t); o._t = setTimeout(() => o.onLevel(.15, bands.map(b => b * .3)), 140);
}

/** Split streaming text into sentences that are ready to speak; returns [ready[], rest]. */
export function sentences(text) {
  const out = []; let rest = text, m;
  const re = /^([\s\S]*?[.!?…](?:["”’)]+)?)(\s+|$)/;
  while ((m = rest.match(re)) && m[2] !== "" ) { if (m[1].trim()) out.push(m[1].trim()); rest = rest.slice(m[0].length); }
  return [out, rest];
}
