import AVFoundation
import SwiftUI
import UIKit
import UniformTypeIdentifiers
import WebKit

/// Elah's screens are the same web app as the Android app, served from inside the app bundle.
/// The page never reaches the internet: only elah:// files load, and every http(s) request is blocked.
final class WebViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, WKURLSchemeHandler {
    private var web: WKWebView!
    private let store = SecureStore()
    private let speech = AVSpeechSynthesizer()
    private var privacyCover: UIView?
    private static let dark = UIColor(red: 0.035, green: 0.04, blue: 0.04, alpha: 1)

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .portrait }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Self.dark

        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(self, forURLScheme: "elah")
        config.websiteDataStore = .nonPersistent() // the journey lives in SecureStore, not in web storage
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(WeakHandler(self), name: "elah")
        installBridge(into: config.userContentController)

        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.isOpaque = false
        web.backgroundColor = Self.dark
        web.scrollView.backgroundColor = Self.dark
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.bounces = false
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsLinkPreview = false
        view.addSubview(web)

        // Block every remote request, so nothing the page does can reach the internet.
        let rules = #"[{"trigger":{"url-filter":"^https?://.*"},"action":{"type":"block"}}]"#
        WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "elah-offline", encodedContentRuleList: rules) { [weak self] list, _ in
            guard let self else { return }
            if let list { self.web.configuration.userContentController.add(list) }
            self.web.load(URLRequest(url: URL(string: "elah://app/index.html")!))
        }

        let nc = NotificationCenter.default
        nc.addObserver(self, selector: #selector(becameActive), name: UIApplication.didBecomeActiveNotification, object: nil)
        nc.addObserver(self, selector: #selector(willResign), name: UIApplication.willResignActiveNotification, object: nil)
        nc.addObserver(self, selector: #selector(deliverCheckin), name: .elahCheckin, object: nil)
    }

    // MARK: Bridge

    /// The web app calls window.ElahNative synchronously. Reads come from values handed over here;
    /// writes go to Swift as messages.
    private func installBridge(into ucc: WKUserContentController) {
        ucc.removeAllUserScripts()
        let stored = store.read()
        let storedJS = stored.flatMap { try? String(data: JSONEncoder().encode($0), encoding: .utf8) } ?? "null"
        let js = """
        (function(){
          var post = function(m, a){ window.webkit.messageHandlers.elah.postMessage({ m: m, a: a || [] }); };
          var stored = \(storedJS), status = \(SafeModeController.statusJSON()), aiReady = \(NerAI.shared.hasKey);
          var voiceCaps = \(NerVoice.capsJSON()), voices = \(NerVoice.voicesJSON());
          window.__elahStatus = function(s){ status = s; };
          window.__elahAIReady = function(b){ aiReady = !!b; };
          window.ElahNative = {
            platform: "ios",
            storeGet: function(){ return stored; },
            storeSet: function(j){ stored = j; post("storeSet", [String(j)]); return true; },
            storeDelete: function(){ stored = null; post("storeDelete"); return true; },
            startPin: function(){}, stopPin: function(){}, isPinned: function(){ return false; }, openPinSettings: function(){},
            keepAwake: function(on){ post("keepAwake", [!!on]); },
            setNightGuard: function(on, h, d){ post("setNightGuard", [!!on, String(h || ""), !!d]); },
            shareText: function(t){ post("shareText", [String(t)]); return true; },
            speak: function(t, r){ post("speak", [String(t), +r || 0.9]); return true; },
            stopSpeaking: function(){ post("stopSpeaking"); },
            safeStatus: function(){ return JSON.stringify(status); },
            safeStart: function(m){ if (!status.usage) return "needs-permissions"; status.active = true; status.endsAt = Date.now() + m * 60000; post("safeStart", [m]); return "ok"; },
            safeEnd: function(){ status.active = false; status.endsAt = 0; post("safeEnd"); },
            openUsageSettings: function(){ post("authorize"); },
            openOverlaySettings: function(){ post("pickApps"); },
            dial: function(n){ post("dial", [String(n || "")]); },
            textTo: function(n){ post("textTo", [String(n || "")]); },
            aiReady: function(){ return aiReady; },
            aiAskKey: function(){ post("aiAskKey"); },
            aiClearKey: function(){ aiReady = false; post("aiClearKey"); },
            aiSend: function(id, json){ post("aiSend", [String(id), String(json)]); },
            aiCancel: function(id){ post("aiCancel", [String(id)]); },
            voiceCaps: function(){ return JSON.stringify(voiceCaps); },
            voices: function(){ return JSON.stringify(voices); },
            hearStart: function(l){ post("hearStart", [String(l || "en-US")]); return "ok"; },
            hearStop: function(){ post("hearStop"); },
            voiceEnd: function(){ post("voiceEnd"); },
            voiceSpeaker: function(on){ post("voiceSpeaker", [!!on]); },
            speakVoice: function(t, o){ post("speakVoice", [String(t), String(o || "{}")]); return true; },
            setCheckins: function(j){ post("setCheckins", [String(j)]); },
            openAppSettings: function(){ post("openAppSettings"); }
          };
        })();
        """
        ucc.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.frameInfo.request.url?.scheme == "elah",
              let body = message.body as? [String: Any], let m = body["m"] as? String else { return }
        let a = body["a"] as? [Any] ?? []
        let str = { (i: Int) in a.count > i ? (a[i] as? String ?? "") : "" }
        let bool = { (i: Int) in a.count > i ? (a[i] as? Bool ?? false) : false }
        let num = { (i: Int) in a.count > i ? ((a[i] as? NSNumber)?.doubleValue ?? 0) : 0 }

        switch m {
        case "storeSet": try? store.write(str(0))
        case "storeDelete":
            store.delete(); SafeModeController.end(); NightGuard.set(on: false, hoursCSV: "", discreet: false); NerAI.shared.clearKey()
        case "keepAwake": UIApplication.shared.isIdleTimerDisabled = bool(0)
        case "setNightGuard": NightGuard.set(on: bool(0), hoursCSV: str(1), discreet: bool(2))
        case "shareText": share(str(0))
        case "speak": say(str(0), rate: num(1))
        case "stopSpeaking": speech.stopSpeaking(at: .immediate); NerVoice.shared.hush()
        case "authorize":
            Task { @MainActor in _ = await SafeModeController.requestAuthorization(); self.pushStatus() }
        case "pickApps": pickApps()
        case "safeStart":
            do { try SafeModeController.start(minutes: Int(num(0))) } catch {
                pushStatus()
                let msg = (error as? LocalizedError)?.errorDescription ?? "Screen Time couldn't start Safe Mode. Try again."
                js("window.elahSafeFailed && window.elahSafeFailed(\(jsString(msg)))")
            }
        case "safeEnd": SafeModeController.end(); pushStatus()
        case "dial": dial(str(0))
        case "textTo": open("sms:" + clean(str(0)))
        case "aiAskKey": askForKey()
        case "hearStart": wireVoice(); NerVoice.shared.start(locale: str(0))
        case "hearStop": NerVoice.shared.stopListening()
        case "voiceEnd": NerVoice.shared.end()
        case "voiceSpeaker": NerVoice.shared.speaker(bool(0))
        case "speakVoice":
            wireVoice()
            let o = (try? JSONSerialization.jsonObject(with: Data(str(1).utf8))) as? [String: Any] ?? [:]
            NerVoice.shared.speak(str(0), voiceID: o["voice"] as? String ?? "", rate: (o["rate"] as? NSNumber)?.doubleValue ?? 1)
        case "setCheckins": Checkins.set(json: str(0))
        case "openAppSettings": if let u = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(u) }
        case "aiClearKey": NerAI.shared.clearKey(); js("window.__elahAIReady && window.__elahAIReady(false)")
        case "aiCancel": NerAI.shared.cancel(id: str(0))
        case "aiSend":
            let id = str(0), idJS = jsString(str(0))
            NerAI.shared.send(id: id, messagesJSON: str(1),
                onText: { [weak self] t in self?.js("window.__elahAI && window.__elahAI(\(idJS), 'text', \(self?.jsString(t) ?? "''"))") },
                onEnd: { [weak self] text, err in
                    guard let self else { return }
                    if let err { self.js("window.__elahAI && window.__elahAI(\(idJS), 'error', \(self.jsString(err)))") }
                    else { self.js("window.__elahAI && window.__elahAI(\(idJS), 'done', \(self.jsString(text ?? "")))") }
                })
        default: break
        }
    }

    private func pushStatus() { js("window.__elahStatus && window.__elahStatus(\(SafeModeController.statusJSON()))") }
    private func js(_ s: String) { web?.evaluateJavaScript(s, completionHandler: nil) }
    private func jsString(_ s: String) -> String { (try? String(data: JSONEncoder().encode(s), encoding: .utf8)) ?? "\"\"" }
    private func clean(_ n: String) -> String { n.filter { "0123456789+*#".contains($0) } }

    // MARK: Native actions

    private func pickApps() {
        var host: UIViewController?
        let picker = AllowedAppsPicker(selection: SafeShared.allowed) { [weak self] chosen in
            if let chosen {
                SafeShared.allowed = chosen
                if SafeShared.active { SafeShared.applyShield() }
            }
            host?.dismiss(animated: true)
            self?.pushStatus()
        }
        host = UIHostingController(rootView: picker)
        if let host { present(host, animated: true) }
    }

    /// The key is typed into a secure iOS field, so it never passes through the web page.
    private func askForKey() {
        let alert = UIAlertController(title: "Your Claude API key",
                                      message: "From console.anthropic.com → API Keys. It's kept in this iPhone's Keychain and only sent to Anthropic.",
                                      preferredStyle: .alert)
        alert.addTextField { f in f.isSecureTextEntry = true; f.placeholder = "sk-ant-…"; f.autocorrectionType = .no; f.autocapitalizationType = .none }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        alert.addAction(UIAlertAction(title: "Save", style: .default) { [weak self, weak alert] _ in
            let ok = NerAI.shared.saveKey(alert?.textFields?.first?.text ?? "")
            self?.js("window.__elahAIReady && window.__elahAIReady(\(ok))")
            if !ok {
                let bad = UIAlertController(title: "That doesn't look like a key", message: "Copy the whole key from console.anthropic.com and try again.", preferredStyle: .alert)
                bad.addAction(UIAlertAction(title: "OK", style: .default))
                self?.present(bad, animated: true)
            }
        })
        present(alert, animated: true)
    }

    private func dial(_ number: String) {
        let n = clean(number)
        if !n.isEmpty { open("tel:" + n); return }
        // iOS has no link that just opens the Phone app, so ask for the number here.
        let alert = UIAlertController(title: "Call someone",
                                      message: "For an emergency, press and hold the side button and a volume button for Emergency SOS.",
                                      preferredStyle: .alert)
        alert.addTextField { $0.keyboardType = .phonePad; $0.placeholder = "Phone number" }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        alert.addAction(UIAlertAction(title: "Call", style: .default) { [weak self, weak alert] _ in
            let typed = self?.clean(alert?.textFields?.first?.text ?? "") ?? ""
            if !typed.isEmpty { self?.open("tel:" + typed) }
        })
        present(alert, animated: true)
    }

    private func open(_ link: String) {
        guard let url = URL(string: link) else { return }
        UIApplication.shared.open(url)
    }

    private func share(_ text: String) {
        let vc = UIActivityViewController(activityItems: [text], applicationActivities: nil)
        vc.popoverPresentationController?.sourceView = view
        vc.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 80, width: 1, height: 1)
        present(vc, animated: true)
    }

    private func say(_ text: String, rate: Double) {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        try? AVAudioSession.sharedInstance().setActive(true)
        speech.stopSpeaking(at: .immediate)
        let u = AVSpeechUtterance(string: text)
        u.voice = AVSpeechSynthesisVoice(language: "en-US")
        u.rate = Float(Double(AVSpeechUtteranceDefaultSpeechRate) * (rate > 0 ? rate : 0.9))
        speech.speak(u)
    }

    // MARK: App life

    /// Hands the web page Ner's voice events.
    private func wireVoice() {
        NerVoice.shared.emit = { [weak self] channel, kind, data in
            guard let self else { return }
            let fn = channel == "hear" ? "__elahHear" : "__elahSpeech"
            self.js("window.\(fn) && window.\(fn)(\(self.jsString(kind)), \(self.jsString(data)))")
        }
    }

    private var pageReady = false
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { pageReady = true; deliverCheckin() }

    @objc private func deliverCheckin() {
        guard pageReady, let k = Checkins.pending else { return }
        Checkins.pending = nil
        js("window.elahCheckin && window.elahCheckin(\(jsString(k)))")
    }

    @objc private func becameActive() {
        privacyCover?.removeFromSuperview(); privacyCover = nil
        SafeModeController.tidy()
        pushStatus()
    }

    /// Hide the screen in the app switcher, so a journal entry never shows there.
    @objc private func willResign() {
        guard privacyCover == nil else { return }
        let cover = UIView(frame: view.bounds)
        cover.backgroundColor = Self.dark
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(cover)
        privacyCover = cover
    }

    // MARK: Navigation: only Elah's own files; phone and message links go to their apps.

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, let scheme = url.scheme?.lowercased() else { return decisionHandler(.cancel) }
        if scheme == "elah" || scheme == "about" || scheme == "blob" || scheme == "data" { return decisionHandler(.allow) }
        if ["tel", "sms", "mailto"].contains(scheme) { UIApplication.shared.open(url) }
        decisionHandler(.cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        installBridge(into: webView.configuration.userContentController) // hand over the latest saved journey
        webView.reload()
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, ["tel", "sms", "mailto"].contains(url.scheme?.lowercased() ?? "") { UIApplication.shared.open(url) }
        return nil
    }

    // MARK: elah:// files from the app bundle

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let root = Bundle.main.resourceURL?.appendingPathComponent("www", isDirectory: true) else {
            return task.didFailWithError(URLError(.badURL))
        }
        var path = url.path.isEmpty || url.path == "/" ? "/index.html" : url.path
        path = path.removingPercentEncoding ?? path
        let file = root.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path), let data = try? Data(contentsOf: file) else {
            let r = HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: [:])!
            task.didReceive(r); task.didReceive(Data()); return task.didFinish()
        }
        let mime: String = {
            switch file.pathExtension.lowercased() {
            case "html": return "text/html; charset=utf-8"
            case "js", "mjs": return "text/javascript; charset=utf-8"
            case "css": return "text/css; charset=utf-8"
            case "json": return "application/json"
            case "svg": return "image/svg+xml"
            case "woff2": return "font/woff2"
            case "png": return "image/png"
            default: return UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            }
        }()
        let r = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                headerFields: ["Content-Type": mime, "Content-Length": String(data.count), "Cache-Control": "no-cache"])!
        task.didReceive(r); task.didReceive(data); task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Avoids a retain cycle between the web view and its message handler.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ ucc: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(ucc, didReceive: message)
    }
}
