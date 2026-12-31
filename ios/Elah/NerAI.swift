import Foundation
import Security

/// Ner's free talk on iPhone. Requests go from this app straight to Anthropic's Messages API with the person's
/// own API key, which is kept in the Keychain (this device only) and never handed to the web page.
/// There's no official Anthropic SDK for Swift, so this is plain HTTPS with server-sent events.
@MainActor
final class NerAI {
    static let shared = NerAI()
    private let service = "app.elah.claude"
    private let account = "api-key"
    private var tasks: [String: Task<Void, Never>] = [:]

    // MARK: Key

    var hasKey: Bool { key != nil }

    private var key: String? {
        var out: CFTypeRef?
        let q: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account, kSecReturnData: true]
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return nil }
        return String(data: d, encoding: .utf8)
    }

    func saveKey(_ raw: String) -> Bool {
        let k = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard k.count > 20 else { return false }
        clearKey()
        let add: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account,
                                    kSecValueData: Data(k.utf8), kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        return SecItemAdd(add as CFDictionary, nil) == errSecSuccess
    }

    func clearKey() {
        SecItemDelete([kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account] as CFDictionary)
    }

    // MARK: Messages

    /// Streams a reply. `onText` gets the whole reply so far; `onEnd` gets the final text, or an error code:
    /// bad_key, no_credit, rate_limited, overloaded, refusal, network, error.
    func send(id: String, messagesJSON: String, onText: @escaping (String) -> Void, onEnd: @escaping (String?, String?) -> Void) {
        guard let key else { onEnd(nil, "bad_key"); return }
        // The page sends either a list of messages, or { system, messages, model, effort, max_tokens }.
        guard let data = messagesJSON.data(using: .utf8), let parsed = try? JSONSerialization.jsonObject(with: data) else { onEnd(nil, "error"); return }
        let obj = parsed as? [String: Any] ?? [:]
        let raw = (parsed as? [[String: Any]]) ?? (obj["messages"] as? [[String: Any]]) ?? []
        // Only plain user/assistant text turns are forwarded.
        let messages: [[String: Any]] = raw.compactMap { m in
            guard let role = m["role"] as? String, role == "user" || role == "assistant", let content = m["content"] as? String else { return nil }
            return ["role": role, "content": content]
        }
        guard !messages.isEmpty else { onEnd(nil, "error"); return }
        // Only these models: Opus 5.6 for conversations, Haiku 5.5 for short summaries.
        let model = (obj["model"] as? String) == "claude-haiku-5-5" ? "claude-haiku-5-5" : "claude-opus-5-6"
        let effort = ["low", "medium", "high"].contains(obj["effort"] as? String ?? "") ? obj["effort"] as! String : "low"
        let maxTokens = min(8000, max(256, (obj["max_tokens"] as? NSNumber)?.intValue ?? 4000))
        var body: [String: Any] = [
            "model": model,
            "max_tokens": maxTokens,
            "stream": true,
            "output_config": ["effort": effort],
            "messages": messages
        ]
        // System text blocks (Ner's fixed instructions carry a cache marker, so repeat requests cost less).
        if let sys = obj["system"] as? [[String: Any]] {
            body["system"] = sys.compactMap { b -> [String: Any]? in
                guard let t = b["text"] as? String, !t.isEmpty else { return nil }
                var block: [String: Any] = ["type": "text", "text": t]
                if b["cache_control"] != nil { block["cache_control"] = ["type": "ephemeral"] }
                return block
            }
        } else if let sys = obj["system"] as? String { body["system"] = sys }
        // Server-side fallbacks: if a safety check declines, Anthropic retries on a suitable model (not offered on Haiku).
        let fallbacks = model != "claude-haiku-5-5"
        if fallbacks { body["fallbacks"] = "default" }
        var req = URLRequest(url: URL(string: "https://api.anthropic.com/v1/messages")!)
        req.httpMethod = "POST"
        req.timeoutInterval = 120
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.setValue(key, forHTTPHeaderField: "x-api-key")
        req.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
        if fallbacks { req.setValue("server-side-fallback-2026-07-01", forHTTPHeaderField: "anthropic-beta") }
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)

        tasks[id] = Task { [weak self] in
            var text = "", stop: String?, failure: String?
            do {
                let (bytes, response) = try await URLSession.shared.bytes(for: req)
                let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                if status != 200 {
                    var errBody = ""
                    for try await line in bytes.lines { errBody += line; if errBody.count > 4000 { break } }
                    failure = Self.code(status: status, body: errBody)
                } else {
                    for try await line in bytes.lines {
                        if Task.isCancelled { break }
                        guard line.hasPrefix("data:"), let d = line.dropFirst(5).trimmingCharacters(in: .whitespaces).data(using: .utf8),
                              let ev = try? JSONSerialization.jsonObject(with: d) as? [String: Any], let type = ev["type"] as? String else { continue }
                        switch type {
                        case "content_block_delta":
                            if let delta = ev["delta"] as? [String: Any], delta["type"] as? String == "text_delta", let t = delta["text"] as? String {
                                text += t
                                let snapshot = text
                                onText(snapshot)
                            }
                        case "message_delta":
                            if let delta = ev["delta"] as? [String: Any], let s = delta["stop_reason"] as? String { stop = s }
                        case "error":
                            let e = ev["error"] as? [String: Any]
                            failure = (e?["type"] as? String) == "overloaded_error" ? "overloaded" : "error"
                        default: break
                        }
                    }
                }
            } catch {
                failure = (error as? URLError)?.code == .cancelled || Task.isCancelled ? "cancelled" : "network"
            }
            if failure == nil && stop == "refusal" && text.isEmpty { failure = "refusal" }
            let result = text, fail = failure
            self?.tasks[id] = nil
            if fail == "cancelled" { return }
            onEnd(fail == nil ? result : nil, fail)
        }
    }

    func cancel(id: String) { tasks[id]?.cancel(); tasks[id] = nil }

    nonisolated private static func code(status: Int, body: String) -> String {
        let lower = body.lowercased()
        switch status {
        case 401, 403: return "bad_key"
        case 429: return "rate_limited"
        case 529, 503: return "overloaded"
        case 400 where lower.contains("credit"): return "no_credit"
        default: return "error"
        }
    }
}
