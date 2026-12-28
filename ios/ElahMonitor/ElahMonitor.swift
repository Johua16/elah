import DeviceActivity
import Foundation

/// iOS runs this even when Elah is closed. It ends Safe Mode on time, also after a restart.
final class ElahMonitor: DeviceActivityMonitor {
    override func intervalDidStart(for activity: DeviceActivityName) {
        super.intervalDidStart(for: activity)
        if SafeShared.active { SafeShared.applyShield() }
    }

    override func intervalDidEnd(for activity: DeviceActivityName) {
        super.intervalDidEnd(for: activity)
        SafeShared.clearShield()
    }
}
