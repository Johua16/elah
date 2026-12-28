import CryptoKit
import Foundation
import Security

/// Keeps the journey on this iPhone only: sealed with AES-GCM, using a key held in the Keychain that never
/// leaves this device and is not part of backups.
final class SecureStore {
    private let service = "app.elah.store"
    private let account = "journey-key"

    private var fileURL: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("journey.sealed")
    }

    func read() -> String? {
        guard let data = try? Data(contentsOf: fileURL), let key = loadKey(create: false),
              let box = try? AES.GCM.SealedBox(combined: data), let plain = try? AES.GCM.open(box, using: key) else { return nil }
        return String(data: plain, encoding: .utf8)
    }

    func write(_ json: String) throws {
        guard let key = loadKey(create: true) else { throw CocoaError(.fileWriteUnknown) }
        let sealed = try AES.GCM.seal(Data(json.utf8), using: key)
        guard let combined = sealed.combined else { throw CocoaError(.fileWriteUnknown) }
        var url = fileURL
        try combined.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var values = URLResourceValues(); values.isExcludedFromBackup = true
        try? url.setResourceValues(values)
    }

    func delete() {
        try? FileManager.default.removeItem(at: fileURL)
        SecItemDelete([kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account] as CFDictionary)
    }

    private func loadKey(create: Bool) -> SymmetricKey? {
        var out: CFTypeRef?
        let query: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account, kSecReturnData: true]
        if SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess, let d = out as? Data { return SymmetricKey(data: d) }
        guard create else { return nil }
        let key = SymmetricKey(size: .bits256)
        let raw = key.withUnsafeBytes { Data($0) }
        let add: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: service, kSecAttrAccount: account,
                                    kSecValueData: raw, kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]
        return SecItemAdd(add as CFDictionary, nil) == errSecSuccess ? key : nil
    }
}
