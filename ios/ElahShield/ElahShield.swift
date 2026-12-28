import ManagedSettings
import ManagedSettingsUI
import UIKit

/// The screen iOS shows over a paused app or website during Safe Mode.
final class ElahShield: ShieldConfigurationDataSource {
    override func configuration(shielding application: Application) -> ShieldConfiguration { shield() }
    override func configuration(shielding application: Application, in category: ActivityCategory) -> ShieldConfiguration { shield() }
    override func configuration(shielding webDomain: WebDomain) -> ShieldConfiguration { shield() }
    override func configuration(shielding webDomain: WebDomain, in category: ActivityCategory) -> ShieldConfiguration { shield() }

    private func shield() -> ShieldConfiguration {
        let left = max(0, SafeShared.endsAt - SafeShared.nowMs)
        let minutes = max(1, Int((left / 60_000).rounded(.up)))
        let lavender = UIColor(red: 0.79, green: 0.62, blue: 0.99, alpha: 1)
        return ShieldConfiguration(
            backgroundBlurStyle: .systemUltraThinMaterialDark,
            backgroundColor: UIColor(red: 0.035, green: 0.04, blue: 0.04, alpha: 0.92),
            icon: UIImage(systemName: "shield.fill")?.withTintColor(lavender, renderingMode: .alwaysOriginal),
            title: ShieldConfiguration.Label(text: "Safe Mode", color: .white),
            subtitle: ShieldConfiguration.Label(
                text: left > 0 ? "This is paused for about \(minutes) more min.\nCalls and texts are still open. You chose this, and you can wait it out."
                               : "Safe Mode is ending.",
                color: UIColor(white: 0.72, alpha: 1)),
            primaryButtonLabel: ShieldConfiguration.Label(text: "Close", color: UIColor(red: 0.09, green: 0.06, blue: 0.14, alpha: 1)),
            primaryButtonBackgroundColor: lavender)
    }
}
