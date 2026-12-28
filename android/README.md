# Elah for Android

A native Android shell around the Elah web app. The full experience (orb, pauses, check-ins, journal,
Freedom Map, Scripture, Ner) is bundled offline in `app/src/main/assets/www` and runs in a WebView.
Native features are reached through the `ElahNative` JavaScript bridge.

## What the native app adds

| Feature | How it works |
| --- | --- |
| **Safe Mode** | You choose 10, 20 or 30 minutes. Until the time is up, every app except Phone, Messages and Elah is covered by a full-screen Safe Mode screen, including the home screen and Settings. Calls, texts and emergency calls always work. Ending early takes a 10-second hold inside Elah, and restarting the phone doesn't end it. It needs two permissions the person grants once in Settings: **Usage access** (to see which app is open) and **Display over other apps** (to cover it). It runs as a foreground service with an ongoing "Safe Mode is on" notification. |
| **Screen pinning during a pause** | `Activity.startLockTask()`: Android's own screen pinning. The phone asks the person to confirm. Unpinning is always possible (hold Back + Overview); turning on "Ask for PIN before unpinning" makes it harder. Pinning ends when the pause ends. |
| **Encrypted journey on the phone** | `SecureStore`: AES-256-GCM, key held in the Android Keystore. App-private file, excluded from cloud backup and device transfer. |
| **No internet at all** | The manifest has no `INTERNET` permission. Fonts are bundled. Every non-local request is refused. |
| **Private screen** | `FLAG_SECURE` hides Elah from the Recents thumbnail and blocks screenshots. |
| **Night Guard reminders** | A gentle notification 15 minutes before each guarded stretch of hours. With discreet mode on, it only says "A moment for you". Private on the lock screen. Rescheduled after reboot. |
| **Read aloud** | Android's `TextToSpeech` reads Scripture and prayers. |
| **Share sheet** | Messages to an accountability partner open Android's share sheet. The person picks the app and recipient; nothing is sent automatically. |
| **Back button** | Closes sheets and screens, then returns Home, then leaves the app. |

Not in the Android build: "Talk freely" with Ner and shared Real Stories. Both need the Claude platform,
and this build is offline by design. The guided Ner conversation and sample stories still work.

## Play Store notes for Safe Mode

- `PACKAGE_USAGE_STATS` and `SYSTEM_ALERT_WINDOW` are special-access permissions the person grants in Settings.
  Google Play allows them for digital-wellbeing and focus apps. Explain Safe Mode in the store listing.
- The foreground service uses the `specialUse` type with a description in the manifest. Google Play asks
  for a short justification and a demo video when you submit.

## What it does not do

- It does not block individual apps or websites while Elah is closed. On Android, that would need
  an Accessibility service or a VPN filter, which Google Play only allows under strict policies.
  Screen pinning is the honest, consent-based option every phone already supports.
- It does not use device-admin rights and never overrides the phone's security.
- Emergency calls stay available.

## Build

Requirements: JDK 17+, Android SDK (platform 35, build-tools 35).

```bash
./sync-web.sh          # copy ../web (the web app) into assets and bundle fonts
./gradlew assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

Install on a phone with `adb install app/build/outputs/apk/debug/app-debug.apk`, or copy the APK
to the phone and open it (allow "Install unknown apps" for your file manager).

For the Play Store, create your own upload key and set a release `signingConfig`.
The release build is currently signed with the debug key for testing only.

## Fonts

Instrument Serif and Manrope are bundled under the SIL Open Font License 1.1.
