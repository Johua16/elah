import AVFoundation
import Speech

/// Ner's voice calls on iPhone: hearing (Apple Speech, on-device when the iPhone supports it) and speaking
/// (Apple voices). No audio is recorded or saved; only the recognised words are handed to the web page.
/// With echo cancellation on, the person can talk over Ner to interrupt.
@MainActor
final class NerVoice: NSObject, AVSpeechSynthesizerDelegate {
    static let shared = NerVoice()

    /// Sends events to the page: hear(kind, data) and speech(kind, data).
    var emit: ((_ channel: String, _ kind: String, _ data: String) -> Void)?

    private let engine = AVAudioEngine()
    private let synth = AVSpeechSynthesizer()
    private var recognizer: SFSpeechRecognizer?
    private var request: SFSpeechAudioBufferRecognitionRequest? { didSet { feed.set(request) } }
    private let feed = Feed()
    private var task: SFSpeechRecognitionTask?
    private var tapInstalled = false
    private var echoCancel = false
    private var lastText = ""
    private var endpoint: Timer?
    private var lastLevel = Date.distantPast
    private var listening = false

    override init() {
        super.init()
        synth.delegate = self
        synth.usesApplicationAudioSession = true
    }

    // MARK: What this iPhone can do

    static func capsJSON() -> String {
        let r = SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
        let caps: [String: Any] = [
            "listen": r != nil,
            "speak": true,
            "bargeIn": true,                          // echo cancellation via voice processing
            "onDevice": r?.supportsOnDeviceRecognition ?? false,
            "speaker": true
        ]
        return (try? String(data: JSONSerialization.data(withJSONObject: caps), encoding: .utf8)) ?? "{}"
    }

    static func voicesJSON() -> String {
        let list = AVSpeechSynthesisVoice.speechVoices().filter { $0.language.hasPrefix("en") }.map { v -> [String: String] in
            let q: String
            switch v.quality { case .premium: q = "Premium"; case .enhanced: q = "Enhanced"; default: q = "" }
            return ["id": v.identifier, "name": v.name, "lang": v.language, "quality": q]
        }
        return (try? String(data: JSONSerialization.data(withJSONObject: list), encoding: .utf8)) ?? "[]"
    }

    // MARK: Hearing

    func start(locale: String) {
        if listening { return }
        listening = true
        SFSpeechRecognizer.requestAuthorization { status in
            Task { @MainActor in
                guard status == .authorized else { self.listening = false; self.emit?("hear", "denied", ""); return }
                AVAudioSession.sharedInstance().requestRecordPermission { ok in
                    Task { @MainActor in
                        guard ok else { self.listening = false; self.emit?("hear", "denied", ""); return }
                        self.begin(locale: locale)
                    }
                }
            }
        }
    }

    private func begin(locale: String) {
        guard listening else { return }
        let wanted = Locale(identifier: locale.replacingOccurrences(of: "_", with: "-"))
        let supported = SFSpeechRecognizer.supportedLocales()
        let loc = supported.contains(wanted) ? wanted : (supported.contains(Locale(identifier: "en-US")) ? Locale(identifier: "en-US") : wanted)
        guard let rec = SFSpeechRecognizer(locale: loc), rec.isAvailable else { listening = false; emit?("hear", "error", "unavailable"); return }
        recognizer = rec
        do {
            try configureSession()
            if !tapInstalled {
                let input = engine.inputNode
                // Voice processing cancels echo from the speaker, so Ner doesn't hear itself.
                if !engine.isRunning { echoCancel = (try? input.setVoiceProcessingEnabled(true)) != nil }
                if #available(iOS 17.0, *), echoCancel {
                    input.voiceProcessingOtherAudioDuckingConfiguration = .init(enableAdvancedDucking: false, duckingLevel: .min)
                }
                let format = input.outputFormat(forBus: 0)
                guard format.sampleRate > 0, format.channelCount > 0 else { listening = false; emit?("hear", "error", "unavailable"); return }
                let feed = self.feed
                input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
                    feed.append(buffer)
                    guard let self else { return }
                    let level = Self.rms(buffer)
                    Task { @MainActor in self.level(level) }
                }
                tapInstalled = true
            }
            if !engine.isRunning { engine.prepare(); try engine.start() }
            newTask()
        } catch {
            listening = false
            emit?("hear", "error", "unavailable")
        }
    }

    private func configureSession() throws {
        let s = AVAudioSession.sharedInstance()
        try s.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetooth, .allowBluetoothA2DP])
        try s.setActive(true, options: [])
    }

    /// One recognition task per thing the person says. A short pause ends the turn.
    private func newTask() {
        task?.cancel()
        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        if recognizer?.supportsOnDeviceRecognition == true { req.requiresOnDeviceRecognition = true }
        if #available(iOS 16.0, *) { req.addsPunctuation = true }
        request = req; lastText = ""
        task = recognizer?.recognitionTask(with: req) { [weak self] result, error in
            Task { @MainActor in
                guard let self, self.request === req else { return }
                if let result {
                    let text = result.bestTranscription.formattedString
                    if result.isFinal { self.finish(text); return }
                    if text != self.lastText {
                        self.lastText = text
                        self.emit?("hear", "partial", text)
                        self.endpoint?.invalidate()
                        self.endpoint = Timer.scheduledTimer(withTimeInterval: 1.1, repeats: false) { [weak self] _ in
                            Task { @MainActor in self?.finish(self?.lastText ?? "") }
                        }
                    }
                } else if error != nil {
                    // No speech, or the recogniser timed out: quietly start again.
                    if self.listening { self.emit?("hear", "end", ""); self.newTask() }
                }
            }
        }
    }

    private func finish(_ text: String) {
        endpoint?.invalidate(); endpoint = nil
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        request?.endAudio()
        request = nil
        task?.cancel(); task = nil
        if !t.isEmpty { emit?("hear", "final", t) }
        if listening { newTask() }
    }

    func stopListening() {
        listening = false
        endpoint?.invalidate(); endpoint = nil
        request?.endAudio(); request = nil
        task?.cancel(); task = nil
    }

    /// The call ended: release the microphone completely.
    func end() {
        stopListening()
        synth.stopSpeaking(at: .immediate)
        if tapInstalled { engine.inputNode.removeTap(onBus: 0); tapInstalled = false }
        if engine.isRunning { engine.stop() }
        if echoCancel { try? engine.inputNode.setVoiceProcessingEnabled(false); echoCancel = false }
        try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
    }

    func speaker(_ on: Bool) {
        try? AVAudioSession.sharedInstance().overrideOutputAudioPort(on ? .speaker : .none)
    }

    private func level(_ v: Float) {
        guard listening, Date().timeIntervalSince(lastLevel) > 0.06 else { return }
        lastLevel = Date()
        emit?("hear", "level", String(format: "%.3f", min(1, v * 6)))
    }

    nonisolated private static func rms(_ b: AVAudioPCMBuffer) -> Float {
        guard let ch = b.floatChannelData, b.frameLength > 0 else { return 0 }
        let n = Int(b.frameLength); var s: Float = 0
        for i in 0..<n { let x = ch[0][i]; s += x * x }
        return sqrt(s / Float(n))
    }

    // MARK: Speaking

    func speak(_ text: String, voiceID: String, rate: Double) {
        if !engine.isRunning { try? configureSession() }
        let u = AVSpeechUtterance(string: text)
        if !voiceID.isEmpty, let v = AVSpeechSynthesisVoice(identifier: voiceID) { u.voice = v }
        else { u.voice = AVSpeechSynthesisVoice(language: Locale.current.identifier.hasPrefix("en") ? Locale.current.identifier.replacingOccurrences(of: "_", with: "-") : "en-US") }
        u.rate = AVSpeechUtteranceDefaultSpeechRate * Float(max(0.7, min(1.3, rate)))
        u.prefersAssistiveTechnologySettings = false
        synth.speak(u)
    }

    func hush() { synth.stopSpeaking(at: .immediate) }

    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didStart u: AVSpeechUtterance) { Task { @MainActor in self.emit?("speech", "start", "") } }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, willSpeakRangeOfSpeechString r: NSRange, utterance u: AVSpeechUtterance) { Task { @MainActor in self.emit?("speech", "word", String(r.length)) } }
    nonisolated func speechSynthesizer(_ s: AVSpeechSynthesizer, didFinish u: AVSpeechUtterance) { Task { @MainActor in self.emit?("speech", "end", "") } }
}

/// Hands microphone buffers to the current recognition request from the audio thread.
final class Feed: @unchecked Sendable {
    private let lock = NSLock()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    func set(_ r: SFSpeechAudioBufferRecognitionRequest?) { lock.lock(); request = r; lock.unlock() }
    func append(_ b: AVAudioPCMBuffer) { lock.lock(); request?.append(b); lock.unlock() }
}
