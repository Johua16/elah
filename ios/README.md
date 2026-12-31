# Elah for iPhone

The same Elah as the web and Android apps, wrapped in a native iPhone app, with **Safe Mode** built on
Apple's Screen Time API.

## Safe Mode on iPhone

- You choose 15, 20 or 30 minutes. Screen Time timers can't be shorter than 15 minutes.
- Every app and website except the ones you picked shows the Elah shield until the time is up.
- **The Phone app and emergency calls always work.** iOS never lets an app block them.
- Pick **Messages** (for texts) and **Elah** (so you can come back to it) as the apps that stay open.
- iOS ends Safe Mode on time by itself (the `ElahMonitor` extension), even if Elah is closed or the phone restarts.
- Ending early takes a 10-second hold inside Elah.
- To make it harder to undo, go to Settings → Screen Time → *Lock Screen Time Settings* and let a trusted friend set the passcode.

## Build it on your Mac

You need Xcode 15 or later, Homebrew, and an Apple Developer account. Screen Time apps need the paid program.

```bash
git clone https://github.com/Johua16/elah.git
cd elah/ios
./setup.sh          # installs XcodeGen if needed, asks for a bundle ID, makes Elah.xcodeproj
open Elah.xcodeproj
```

In Xcode:
1. Sign in under **Xcode → Settings → Accounts** if you haven't.
2. Plug in your iPhone and pick it at the top of the window.
3. Press **Run** (⌘R). The first time, on the iPhone, go to **Settings → General → VPN & Device Management** and trust
   your developer certificate. On iOS 16+, also turn on **Settings → Privacy & Security → Developer Mode**.
4. If Xcode shows a signing error for one of the three targets, select that target → **Signing & Capabilities** and pick
   your team. Xcode turns on *Family Controls* and the *App Group* by itself.

### Installing from Xcode vs TestFlight / App Store

Installing straight from Xcode onto your own iPhone works with Screen Time right away. To share Elah through
TestFlight or the App Store, Apple must first approve the **Family Controls (Distribution)** entitlement:
request it at developer.apple.com/contact/request/family-controls-distribution.

## How it's built

| Part | What it does |
|---|---|
| `Elah/WebViewController.swift` | Shows the web app from inside the app bundle (`elah://app/`). Every internet request from the page is blocked. Bridges `window.ElahNative` for storage, Safe Mode, calls, texts, sharing, read-aloud, Night Guard and Ner's free talk. Hides the screen in the app switcher. |
| `Elah/NerAI.swift` | Ner's free talk. Only after the person agrees, and only with their own Claude API key (typed into a secure iOS field, kept in the Keychain for this device only). Sends the conversation from the app straight to `api.anthropic.com` (model `claude-opus-5-6`, streaming, server-side fallbacks on). This is the app's only internet connection. |
| `Elah/SecureStore.swift` | Your journey, sealed with AES-GCM. The key is in the Keychain, on this device only, and not in backups. |
| `Elah/SafeModeController.swift` | Screen Time permission, Apple's app picker, starting and ending Safe Mode. |
| `Shared/SafeModeShared.swift` | The shield settings and timer, shared with the extensions through the App Group. |
| `ElahMonitor/` | Device Activity extension: iOS runs it to end Safe Mode on time. |
| `ElahShield/` | Shield extension: the Elah "Safe Mode" screen iOS shows over paused apps. |
| `Elah/NightGuard.swift` | Local reminders 15 minutes before the hours you guard, and Ner's check-ins (discreet text; tapping one opens Ner's in-app invitation, never a fake call). |
| `Elah/NerVoice.swift` | Ner's voice calls: Apple Speech turns speech into text (on the iPhone itself when it supports that), and Apple voices speak Ner's replies. Echo cancellation lets you talk over Ner to interrupt. The microphone is used only during a call; no audio is recorded or kept. iOS asks for microphone and speech-recognition permission the first time. |

After changing anything in `../web`, run `./sync-web.sh` again before building.

`.github/workflows/ios.yml` builds the app for the simulator on every push, so a compile error shows up on GitHub.
