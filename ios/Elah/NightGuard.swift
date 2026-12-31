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

/// Ner's check-ins: discreet daily reminders the person chose. Tapping one opens a gentle in-app invitation,
/// never a fake phone call. The lock screen only ever shows a quiet line like "A moment for yourself?".
enum Checkins {
    static let prefix = "elah.checkin."
    /// The check-in a notification tap is waiting to open, until the page is ready.
    static var pending: String?

    static func set(json: String) {
        let center = UNUserNotificationCenter.current()
        center.getPendingNotificationRequests { reqs in
            center.removePendingNotificationRequests(withIdentifiers: reqs.map(\.identifier).filter { $0.hasPrefix(prefix) })
            guard let data = json.data(using: .utf8),
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  obj["on"] as? Bool == true, let slots = obj["slots"] as? [[String: Any]], !slots.isEmpty else { return }
            center.requestAuthorization(options: [.alert, .sound]) { granted, _ in
                guard granted else { return }
                for s in slots.prefix(6) {
                    guard let h = s["h"] as? Int, (0..<24).contains(h) else { continue }
                    let k = (s["k"] as? String) ?? "custom"
                    let content = UNMutableNotificationContent()
                    content.title = "Elah"
                    content.body = String(((s["body"] as? String) ?? "A moment for yourself?").prefix(60))
                    content.sound = .default
                    content.userInfo = ["checkin": k]
                    var when = DateComponents(); when.hour = h; when.minute = (s["m"] as? Int) ?? 0
                    center.add(UNNotificationRequest(identifier: prefix + k + "." + String(h), content: content,
                                                     trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: true)))
                }
            }
        }
    }
}
