# Elah

**Where Giants Fall.**

Elah is a private, faith-centred companion for people who want to step away from unwanted sexual habits.
When an urge comes, you tap the orb and get 30 minutes of space: breathing, Scripture, prayer and your own
plan, one moment at a time. There's no shame, no scorekeeping and no paywall on the moment you need it most.

The name comes from the Valley of Elah, where David stood his ground (1 Samuel 17:2).

![Onboarding](docs/screenshots/1-onboarding.png)
![Pause and check-in](docs/screenshots/2-pause-and-checkin.png)
![Journal and Freedom Map](docs/screenshots/3-journal-and-map.png)
![Scripture, Ner and profile](docs/screenshots/4-scripture-ner-profile.png)

## What's inside

| Folder | What it is |
| --- | --- |
| [`web/`](web) | The Elah app itself: plain ES modules, no build step. It runs as a Claude artifact or in any modern browser. |
| [`ios/`](ios) | The native iPhone app. Same web app inside, plus Safe Mode with Apple's Screen Time (every app except Phone, Messages and the ones you choose shows the Elah shield). Build it on a Mac with `ios/setup.sh`. |
| [`android/`](android) | The native Android app. It wraps `web/` offline and adds Safe Mode (only calls and texts), real screen pinning during a pause, encrypted on-phone storage, Night Guard reminders, read-aloud and the share sheet. See [android/README.md](android/README.md). |
| [`tests/ner-eval/`](tests/ner-eval) | 22 test conversations for Ner (urges, setbacks, crisis, minors, Pidgin, memory, Scripture accuracy and more), a scoring rubric and a runner. The runner makes paid API calls, so it only runs when you choose. |
| [`docs/`](docs) | Screenshots. |

## Features

- **The Living Orb.** The central pause button. It changes state for urges, prayer, reflection, completion and milestones.
- **30-minute pause.** Six gentle phases (Settle, Remember, Reflect, Change the environment, Reconnect, Check in). You can switch between Breathe, Word, Pray, Plan and Quiet, extend the time, or end early without judgement. There's also a 60-second reset.
- **Safe Mode.** When you're in the moment, one tap locks your phone for about 20 minutes. Only calls and texts work (Android and iPhone apps); emergency calls always do. Ending early takes a deliberate 10-second hold.
- **Emotional check-in.** Swipe through 13 feelings, each with an original character, then set the intensity and name an optional trigger. Suggestions follow.
- **Journal.** Eight kinds of entry, search and filters, plus a timeline and calendar of everything you've recorded.
- **Freedom Map.** Progress, a 24-hour view of difficult moments, patterns and what helps. Insights appear only when there's enough data, and none of them claim cause and effect.
- **Scripture and prayer.** 37 KJV verses (public domain) grouped by theme, a reader, read-aloud, phrase-by-phrase meditation and guided prayers. Prayers are labelled as written for Elah, not Scripture.
- **Learns what helps you, on your phone.** From your own pauses and check-ins, Elah notices your harder hours and days, the feelings that tend to come before an urge, and what has actually helped (a mode, an activity, a verse, reaching out). It warns you before a hard stretch, suggests what helped first in a pause, can let Night Guard follow your patterns, and writes a private weekly summary. None of it leaves the device, and it only shows a pattern once there's enough data.
- **NER, "a light for your journey."** An AI companion you can message or call by voice. Replies are written by Claude (Anthropic); in the phone apps Ner uses your own Claude API key, sent only to Anthropic. Six support modes (listen, coach, faith, urge now, patterns, reflect), Nigerian English and Pidgin welcome, and Scripture that is always looked up word for word from the bundled KJV (Ner never quotes from memory). Ner can start a Valley session, Safe Mode, breathing or a journal draft only when you tap. Long-term memory is off until you turn it on; Ner asks before saving anything, and "What Ner knows about me" lets you see, edit and delete it all. Optional, discreet check-ins. Voice calls use the phone's own speech recognition (on-device where supported) and voices; no audio is recorded or kept. Without a connection, Ner's guided conversation still works.
- **The Five Stones.** Stillness, Truth, Strength, Action and Connection (1 Samuel 17:40), in Ner's home and in the Valley.
- **The Valley.** The 30-minute pause, now with the Five Stones and Ner able to stay with you by voice or text.
- **Setbacks.** "Your journey is still yours." A short, optional reflection that is never shared.
- **Real stories.** People share their stories with explicit consent. The owner reviews each one before it appears.
- **Privacy.** Session-only by default. Account storage on Claude is opt-in, and the Android app stores data encrypted on the phone. Notifications are discreet. Data is never shared automatically.

## Run the web app locally

```bash
cd web
python3 -m http.server 8000
# open http://localhost:8000
```

Outside Claude, the Claude-only features (account storage, the Claude voice, "talk freely" with Ner,
shared stories) hide themselves, and everything else works. To fill the app with sample data, open
Profile → Developer tools → Load sample journey.

## Build the Android app

```bash
cd android
./sync-web.sh            # copies ../web into the app's assets
./gradlew assembleDebug  # app/build/outputs/apk/debug/app-debug.apk
```

## Honest limits

- On the web, app and website blocking is a clearly labelled simulation. On Android, Elah uses the phone's
  own screen pinning, which the person confirms and can always undo. Elah never bypasses the phone's security,
  and emergency calls stay available.
- Elah is not a medical or therapy service, and Ner is not a therapist or a voice for God.
- The sample stories are labelled as samples. Elah never invents statistics or testimonials.

If you're in danger, call your local emergency number (911, 999 or 112). In the US, call or text 988.
