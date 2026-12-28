import Foundation
import FamilyControls
import ManagedSettings

/// What the app and its two Screen Time extensions share: when Safe Mode ends, which apps stay open,
/// and how to put the shield up and take it down. Kept in the shared App Group.
enum SafeShared {
    static let appGroup: String = Bundle.main.object(forInfoDictionaryKey: "ElahAppGroup") as? String ?? "group.app.elah"
    static var defaults: UserDefaults { UserDefaults(suiteName: appGroup) ?? .standard }
    static let storeName = ManagedSettingsStore.Name("elah.safe")

    /// When Safe Mode ends, in milliseconds since 1970. 0 when it's off.
    static var endsAt: Double {
        get { defaults.double(forKey: "safeEnd") }
        set { defaults.set(newValue, forKey: "safeEnd") }
    }
    static var nowMs: Double { Date().timeIntervalSince1970 * 1000 }
    static var active: Bool { endsAt > nowMs }

    /// The apps the person chose to keep open (for example Messages and Elah).
    static var allowed: FamilyActivitySelection {
        get {
            guard let d = defaults.data(forKey: "allowed"), let s = try? JSONDecoder().decode(FamilyActivitySelection.self, from: d) else { return FamilyActivitySelection() }
            return s
        }
        set {
            defaults.set(try? JSONEncoder().encode(newValue), forKey: "allowed")
            defaults.set(true, forKey: "pickedAllowed")
        }
    }
    static var pickedAllowed: Bool { defaults.bool(forKey: "pickedAllowed") }

    /// Shield every app and website except the ones the person chose. iOS never shields the Phone app or emergency calls.
    static func applyShield() {
        let store = ManagedSettingsStore(named: storeName)
        let keep = allowed
        store.shield.applications = nil
        store.shield.applicationCategories = .all(except: keep.applicationTokens)
        store.shield.webDomainCategories = .all(except: keep.webDomainTokens)
    }

    static func clearShield() {
        ManagedSettingsStore(named: storeName).clearAllSettings()
        endsAt = 0
    }
}
