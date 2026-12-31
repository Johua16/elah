# NER: build report

*Elah: Where Giants Fall. NER: A light for your journey.*

## 1. What was built

| Area | What it does | Where |
| --- | --- | --- |
| Ner home | The NER orb with the Five Stones circling it, Call Ner, Message, six support modes, recent conversations, and links to memory, check-ins, insights, a private conversation, all conversations and the offline guided conversation | `web/js/ner/screens.js` |
| Meet Ner | Introduction (AI, not a therapist or a voice for God), an 18+ confirmation, then: name, faith/practical/both, language (match me, standard, Nigerian English, Pidgin welcome), tone, reply length, voice with preview, memory and history switches with a plain account of what is sent, and check-ins | `screens.js` |
| Text conversation | Streaming replies, verse cards, one-tap actions, memory proposals (Remember / Edit / No thanks), journal drafts, inline progress and pattern cards, suggested replies, dictation, a crisis card, private conversations, deletion | `web/js/ner/talk.js` |
| Voice call | States: connecting, listening, thinking, speaking, muted, reconnecting, mic denied, offline. Replies are spoken sentence by sentence as they stream. You can interrupt by voice on iPhone (echo cancellation) or by tapping on Android and the web. Also live captions, a breathing guide on the orb, and a More sheet (Valley, pray, Scripture, breathing, message to self, trusted person, voice, captions). Mute, speaker, switch to text, end. After the call there is an optional summary (Claude Haiku 5.5, only on request), which you can save to the journal or remember as a next step. Nothing is kept by default | `web/js/ner/call.js` |
| Ner's mind | Personality and safety prompt, the six modes, Five Stones, faith rules, Nigerian/Pidgin guidance, memory honesty, and a marker protocol (`[[verse:]]`, `[[do:]]`, `[[stone:]]`, `[[remember:]]`, `[[draft:]]`, `[[replies:]]`) so the app, not the model, quotes Scripture and runs actions | `web/js/ner/brain.js` |
| Exact Scripture | The full KJV (public domain, 31,102 verses) is bundled. Every verse Ner cites is looked up word for word, and a reference that doesn't exist shows nothing. Ner is told never to quote from memory | `web/js/ner/bible.js`, `web/kjv.json` |
| What Ner knows about me | Memory is off by default. With it on, Ner proposes and you approve. You can view by kind, edit, delete, clear all, or add your own. The screen also lists what else is used (your plan, patterns) and what is never sent (journal, setbacks, audio) | `screens.js`, `state.js` |
| Check-ins | Opt-in times (morning, afternoon, evening, before bed, or one before your harder time), a daily limit, and quiet hours. The text is discreet ("A moment for yourself?"). Tapping one opens an in-app invitation (voice, message, quick pause, not now), which is not made to look like a phone call | `screens.js`, native `Checkins` |
| Five Stones | Stillness, Truth, Strength, Action, Connection (1 Samuel 17:40). Each has its own stone, verse and actions | `web/js/ner/stones.js` |
| The Valley | The 30-minute Rescue Mode, renamed, with the stones as its modes. The new Connection stone offers a trusted person, Ner by voice or text, or help. Ner offers to stay with you, and you can add 10 more minutes | `web/js/rescue.js` |
| In-app actions | Valley, extend, Safe Mode, breathing, prayer, Scripture, message to self, trusted person (the share sheet; you choose), journal draft, check-in, progress, patterns, check-ins, plan, memory, protection, Night Guard, week, call, help. Each runs only when you tap it, and the reply never claims an action happened | `web/js/ner/tools.js` |
| iPhone | `NerVoice.swift` (Apple Speech, on-device where supported, AVAudioEngine with voice processing, Apple voices with word events), check-in notifications that open Ner's invitation, request objects with prompt caching, model allowlist, microphone and speech descriptions | `ios/` |
| Android | `NerVoice.kt` (SpeechRecognizer, on-device on Android 12+ where available; TextToSpeech with word ranges), check-in alarms, RECORD_AUDIO asked for at call time, microphone marked optional, request objects. Version 0.5.0 | `android/` |
| Evals | 22 scenarios (urges, setbacks, loneliness, boredom, shame, anxiety, anger, spiritual discouragement, progress, Pidgin, listen only, prayer, declining faith, memory deletion, sensitive memory, crisis, a minor, an explicit request, dependence, voice interruption, needs a person, verse accuracy), a rubric and an opt-in runner | `tests/ner-eval/` |
| Brand | The tagline is now "Where Giants Fall." in the app, splash, profile and README. There were no "Eli" references to replace | |

**Provider independence.** Every model call goes through `providers` in `brain.js`. Today there are two: the phone apps (your own key) and Claude inside claude.ai. Adding a backend means adding one provider with the same `send()`. Voice works the same way: `voice.js` is the one interface, and today the phone's own engines sit behind it.

## 2. Creative contributions

- **The Five Stones** as the shape of both Ner's home and the Valley: five ways through a hard moment, taken from David's five smooth stones.
- **Scripture that can't be invented.** The model only names a reference and the app prints the exact KJV text. On calls, Ner reads it aloud, introduced as "…, from the King James Version."
- **A quiet call.** Ner never asks "are you still there?". After 90 seconds of silence there is one caption, "Take your time. I'm here."
- **Ner offers to stay** during the Valley, by voice or by text, and steps back if you decline.
- **Check-ins that invite** without imitating a phone ringing.

## 3. What really works, and what is simulated

**Works now (tested in the browser with simulated phones; the Android app compiles; GitHub checks the iPhone build):**
- All the screens, flows, memory, history, deletion, check-in scheduling data, Five Stones, the Valley, KJV lookup, and the request format sent to the phone (Opus 5.6, effort low, 2 system blocks with a cache marker, trimmed history).
- Android 0.5.0: compiles and lints with only warnings already present before. The voice and check-in code is written against Android's documented APIs.

**Not yet tried on a real phone by me:**
- Live Claude replies. I have no API key, so every test used a simulated reply. It needs your key on your phone.
- Real speech recognition and voices on iPhone and Android. Browser tests simulated them, so real-device behaviour (Bluetooth, interruptions, accents, Pidgin recognition quality) is unverified.
- Notification taps opening Ner's invitation on real phones.

**Inside claude.ai** (the artifact), Ner uses Claude through claude.ai, and voice uses the browser's Web Speech API where the browser has it. Nothing there is presented as anything else.

## 4. What needs credentials

- **A Claude API key** (console.anthropic.com). Today each person adds their own on the phone. For a public launch, see section 7.
- Nothing else. The voice is on-device, so no speech service or key is needed.

## 5. What needs native work, or still has gaps

- **Barge-in on Android** (interrupting by voice) needs echo cancellation that Android's recogniser doesn't offer. Today you tap. A future option is AcousticEchoCanceler with a streaming speech engine.
- **Natural-sounding voices** depend on the voices installed on the phone. The voice screen says where to install better ones. Premium cloud voices would mean a paid service, which I did not set up (your brief requires your approval first).
- **iOS free Apple account:** builds still expire after 7 days.
- **Background calls:** a call stops if the app goes to the background (no CallKit, by design, so it never pretends to be a phone call).

## 6. Expected costs

**Prices** are from Anthropic's published list as cached on 2026-12-10, not fetched live today, so check them at anthropic.com/pricing before you budget:
- Claude Opus 5.6: $4 per million input tokens, $20 per million output tokens, $0.20 per million cached input tokens.
- Claude Haiku 5.5: $0.10 per million input tokens, $0.50 per million output tokens.

**Per message (an estimate, not measured).** Ner's fixed prompt is about 2,400 tokens, plus about 2,000 tokens of context and history, plus about 300 output tokens (the reply and brief thinking at low effort). That comes to about **$0.015 per message** with caching, and about **$0.025** if the prompt is too short to cache on this model. A summary on Haiku costs about $0.0005.

**Voice.** Speech-to-text and text-to-speech run on the phone, so they cost $0. A call costs only its text turns: a 10-minute call of about 20 turns is roughly **$0.30–0.50**.

**Monthly, assuming 100 messages per active user per month** (for example 3 text chats and 1 short call a week):

| Users | Text and voice (Claude) | Speech | Infrastructure today |
| --- | --- | --- | --- |
| 100 | about $150–250 | $0 | $0 (no server) |
| 1,000 | about $1,500–2,500 | $0 | $0 |
| 10,000 | about $15,000–25,000 | $0 | a backend would be needed (not priced) |

Costs grow directly with how much people talk, and Ner is deliberately not built to maximise conversation length. The biggest lever is measuring real usage, and then trying Claude Sonnet 5.6 ($2 / $10) for everyday chats against the eval set. That is your decision. I kept Opus 5.6.

**Data retention.** Opus 5.6 requires Anthropic's 30-day data retention. Elah's privacy text says messages are kept for up to 30 days and not used for training. Confirm that against Anthropic's current commercial terms before launch.

## 7. Before a public launch

1. **A small backend** so Elah holds the Claude key and people don't need their own. It needs rate limits, abuse protection, and billing or a subscription. No server-side logging of conversation text.
2. **Run the eval set** (`tests/ner-eval/run.mjs`, about $0.30–0.60 per full run) and have a person score it. Then have a pastor and a licensed counsellor review the prompt and the crisis behaviour.
3. **Verified crisis resources by country** (Nigeria, UK, US and others). Ner deliberately gives no phone numbers today.
4. **Real-device testing** of voice in noisy rooms, with Bluetooth, and with Nigerian English and Pidgin.
5. **App Store and Play review notes** covering the sensitive subject, the microphone purpose, age rating 17+/18+, and the AI disclosure.
6. **Privacy policy and terms** that match what the app actually does.
