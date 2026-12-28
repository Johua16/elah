import DeviceActivity
import FamilyControls
import Foundation
import ManagedSettings
import SwiftUI

/// Safe Mode on iPhone, built on Apple's Screen Time API. The person approves it once with Face ID or their
/// passcode and picks the apps that stay open. While it's on, every other app and website shows the Elah shield.
/// iOS lifts it on time through ElahMonitor, even if Elah is closed.
enum SafeModeController {
    static let activity = DeviceActivityName("elah.safe")

    /// False in the free-account build, which can't use Screen Time.
    static var available: Bool { Bundle.main.object(forInfoDictionaryKey: "ElahScreenTime") as? Bool ?? false }
    static var authorized: Bool { available && AuthorizationCenter.shared.authorizationStatus == .approved }

    static func statusJSON() -> String {
        let s: [String: Any] = ["active": SafeShared.active, "endsAt": SafeShared.active ? SafeShared.endsAt : 0,
                                "usage": authorized, "overlay": SafeShared.pickedAllowed, "unavailable": !available]
        let d = (try? JSONSerialization.data(withJSONObject: s)) ?? Data("{}".utf8)
        return String(data: d, encoding: .utf8) ?? "{}"
    }

    @MainActor static func requestAuthorization() async -> Bool {
        guard available else { return false }
        do { try await AuthorizationCenter.shared.requestAuthorization(for: .individual) } catch { return false }
        return authorized
    }

    /// Starts Safe Mode. iOS needs a timer of at least 15 minutes.
    static func start(minutes: Int) throws {
        guard authorized else { throw SafeError.notAllowed }
        let m = min(max(minutes, 15), 120)
        let now = Date(), end = now.addingTimeInterval(Double(m * 60))
        SafeShared.endsAt = end.timeIntervalSince1970 * 1000
        SafeShared.applyShield()
        let parts: Set<Calendar.Component> = [.year, .month, .day, .hour, .minute, .second]
        let cal = Calendar.current
        let schedule = DeviceActivitySchedule(intervalStart: cal.dateComponents(parts, from: now),
                                              intervalEnd: cal.dateComponents(parts, from: end.addingTimeInterval(1)),
                                              repeats: false)
        let center = DeviceActivityCenter()
        center.stopMonitoring([activity])
        do { try center.startMonitoring(activity, during: schedule) } catch {
            SafeShared.clearShield() // without the timer iOS couldn't end it, so don't leave the shield up
            throw error
        }
    }

    static func end() {
        DeviceActivityCenter().stopMonitoring([activity])
        SafeShared.clearShield()
    }

    /// A safety net for when Elah opens: if the time is up, make sure nothing stays shielded.
    static func tidy() {
        if SafeShared.endsAt > 0 && !SafeShared.active { end() }
    }

    enum SafeError: LocalizedError {
        case notAllowed
        var errorDescription: String? { "Allow Screen Time access first." }
    }
}

/// Apple's own app picker, where the person chooses what stays open during Safe Mode.
struct AllowedAppsPicker: View {
    @State var selection: FamilyActivitySelection
    let done: (FamilyActivitySelection?) -> Void

    var body: some View {
        NavigationStack {
            VStack(alignment: .leading, spacing: 0) {
                Text("Choose what stays open during Safe Mode. We suggest Messages and Elah, so you can end it early if you need to. The Phone app and emergency calls always work.")
                    .font(.subheadline).foregroundStyle(.secondary).padding(.horizontal).padding(.vertical, 12)
                FamilyActivityPicker(selection: $selection)
            }
            .navigationTitle("Apps that stay open")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { done(nil) } }
                ToolbarItem(placement: .confirmationAction) { Button("Done") { done(selection) }.bold() }
            }
        }
        .preferredColorScheme(.dark)
        .tint(Color(red: 0.79, green: 0.62, blue: 0.99))
    }
}
