import Foundation
import UserNotifications

/// Gentle reminders 15 minutes before each guarded stretch of hours. The wording can be discreet,
/// and the lock screen only ever shows a quiet line.
enum NightGuard {
    static let prefix = "elah.nightguard."

    static func set(on: Bool, hoursCSV: String, discreet: Bool) {
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { reqs in
            center.removePendingNotificationRequests(withIdentifiers: reqs.map(\.identifier).filter { $0.hasPrefix(prefix) })
            guard on else { return }
            let hours = Set(hoursCSV.split(separator: ",").compactMap { Int($0.trimmingCharacters(in: .whitespaces)) }.filter { (0..<24).contains($0) })
            guard !hours.isEmpty else { return }
            center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
                guard granted else { return }
                let starts = hours.count == 24 ? [0] : hours.filter { !hours.contains(($0 + 23) % 24) }.sorted()
                for h in starts {
                    let content = UNMutableNotificationContent()
                    content.title = discreet ? "A moment for you" : "Night Guard begins soon"
                    content.body = discreet ? "Take a breath before tonight." : "Elah is here if you need a pause."
                    content.sound = .default
                    var when = DateComponents()
                    when.hour = (h + 23) % 24; when.minute = 45
                    let req = UNNotificationRequest(identifier: prefix + String(h), content: content,
                                                    trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: true))
                    center.add(req)
                }
            }
        }
    }
}
