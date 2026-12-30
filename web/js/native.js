// Bridge to the Elah Android app, when Elah runs inside it. Every call is safe to make on the web too.
const N = typeof window !== "undefined" ? window.ElahNative || null : null;
const call = (fn, ...a) => { try { return N && typeof N[fn] === "function" ? N[fn](...a) : null; } catch (e) { return null; } };
export const isNative = !!N;
export const platform = N ? (N.platform || "android") : null;
export const isIOS = platform === "ios";
export const nativeStore = N ? {
  load: () => { const s = call("storeGet"); try { return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  set: data => Promise.resolve(call("storeSet", JSON.stringify(data)) === true ? true : (() => { throw new Error("store"); })()),
  delete: () => Promise.resolve(call("storeDelete"))
} : null;
export const pin = { start: () => call("startPin"), stop: () => call("stopPin"), active: () => call("isPinned") === true, settings: () => call("openPinSettings") };
export const setNightGuard = (on, hours, discreet) => call("setNightGuard", !!on, (hours || []).join(","), !!discreet);
export const shareText = t => call("shareText", t) === true;
export const say = (t, rate) => call("speak", t, rate || 0.9) === true;
export const hush = () => call("stopSpeaking");
export const keepAwake = on => call("keepAwake", !!on);

// Safe Mode (Android): covers every app except Phone, Messages and Elah until the time is up.
export const safe = {
  status: () => { const s = call("safeStatus"); try { return s ? JSON.parse(s) : null; } catch (e) { return null; } },
  start: minutes => call("safeStart", minutes),
  end: () => call("safeEnd"),
  openUsage: () => call("openUsageSettings"),
  openOverlay: () => call("openOverlaySettings")
};
const openLink = href => { const a = document.createElement("a"); a.href = href; a.target = "_top"; a.rel = "noopener"; document.body.append(a); a.click(); a.remove(); };
export const dial = number => { if (N) return call("dial", number || ""); openLink("tel:" + (number || "")); };
export const textTo = number => { if (N) return call("textTo", number || ""); openLink("sms:" + (number || "")); };

// Ner's free talk in the iPhone app. The request goes from the app itself (not this page) straight to Anthropic,
// with the person's own Claude API key, which stays in the iPhone Keychain and is never visible to this page.
const aiWait = {};
if (N) window.__elahAI = (id, kind, data) => {
  const w = aiWait[id]; if (!w) return;
  if (kind === "text") return w.onText?.({ text: data });
  delete aiWait[id];
  if (kind === "done") w.resolve({ text: data });
  else { const e = new Error(data || "error"); e.code = data; w.reject(e); }
};
export const nativeAI = {
  available: () => typeof N?.aiSend === "function",
  ready: () => call("aiReady") === true,
  askKey: () => call("aiAskKey"),
  clearKey: () => call("aiClearKey"),
  sample: (messages, { onText, signal } = {}) => new Promise((resolve, reject) => {
    const id = "r" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    aiWait[id] = { resolve, reject, onText };
    signal?.addEventListener("abort", () => { call("aiCancel", id); delete aiWait[id]; const e = new Error("aborted"); e.name = "AbortError"; reject(e); });
    call("aiSend", id, JSON.stringify(messages));
  })
};
