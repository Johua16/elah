// Bridge to the Elah Android app, when Elah runs inside it. Every call is safe to make on the web too.
const N = typeof window !== "undefined" ? window.ElahNative || null : null;
const call = (fn, ...a) => { try { return N && typeof N[fn] === "function" ? N[fn](...a) : null; } catch (e) { return null; } };
export const isNative = !!N;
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
