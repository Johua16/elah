package app.elah

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * Ner's voice calls on Android: the phone's own speech recogniser (on-device when Android offers it) and
 * its text-to-speech voices. No audio is recorded or kept; only the recognised words go to the web page.
 * Android recognisers don't cancel the speaker's echo, so the page lets the person tap to interrupt instead.
 * All calls must run on the main thread.
 */
class NerVoice(private val ctx: Context, private val emit: (channel: String, kind: String, data: String) -> Unit) {
    private var rec: SpeechRecognizer? = null
    private var listening = false
    private var locale = "en-US"
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var queued: Triple<String, String, Float>? = null
    private var lastLevel = 0L
    private var speakerOn = true

    fun capsJSON(): String = JSONObject()
        .put("listen", SpeechRecognizer.isRecognitionAvailable(ctx))
        .put("speak", true)
        .put("bargeIn", false)
        .put("onDevice", Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx))
        .put("speaker", true)
        .toString()

    fun voicesJSON(): String {
        val out = JSONArray()
        val engine = tts ?: return out.toString().also { ensureTts() }
        try {
            engine.voices?.filter { it.locale.language == "en" && !it.isNetworkConnectionRequired && !it.features.contains("notInstalled") }
                ?.sortedBy { it.name }?.take(40)?.forEach { v ->
                    val q = when { v.quality >= 400 -> "Enhanced"; else -> "" }
                    out.put(JSONObject().put("id", v.name).put("name", prettyName(v)).put("lang", v.locale.toLanguageTag()).put("quality", q))
                }
        } catch (_: Exception) {}
        return out.toString()
    }

    private fun prettyName(v: android.speech.tts.Voice): String {
        val country = v.locale.getDisplayCountry(Locale.ENGLISH).ifBlank { "English" }
        val tag = v.name.substringAfterLast("-").takeIf { it.length in 2..8 && it != "local" && it != "network" } ?: ""
        return "$country voice" + if (tag.isNotEmpty()) " ($tag)" else ""
    }

    // ---- Hearing ----

    fun hasMic() = ctx.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED

    fun start(lang: String) {
        locale = lang.ifBlank { "en-US" }
        if (!SpeechRecognizer.isRecognitionAvailable(ctx)) { emit("hear", "error", "unavailable"); return }
        if (!hasMic()) { emit("hear", "denied", ""); return }
        listening = true
        if (rec == null) {
            rec = if (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx))
                SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx) else SpeechRecognizer.createSpeechRecognizer(ctx)
            rec?.setRecognitionListener(listener)
        }
        begin()
    }

    private fun begin() {
        if (!listening) return
        val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, locale)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
            putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1200L)
            putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, ctx.packageName)
        }
        try { rec?.startListening(i) } catch (_: Exception) { emit("hear", "error", "busy") }
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(p: Bundle?) {}
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(db: Float) {
            val now = System.currentTimeMillis()
            if (now - lastLevel < 60) return
            lastLevel = now
            emit("hear", "level", String.format(Locale.US, "%.3f", ((db + 2f) / 12f).coerceIn(0f, 1f)))
        }
        override fun onBufferReceived(b: ByteArray?) {}
        override fun onEndOfSpeech() {}
        override fun onPartialResults(b: Bundle?) {
            b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.takeIf { it.isNotBlank() }?.let { emit("hear", "partial", it) }
        }
        override fun onResults(b: Bundle?) {
            val t = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
            if (t.isNotEmpty()) emit("hear", "final", t) else emit("hear", "end", "")
        }
        override fun onError(code: Int) {
            when (code) {
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> { listening = false; emit("hear", "denied", "") }
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> emit("hear", "error", "network")
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> emit("hear", "error", "busy")
                else -> emit("hear", "end", "") // no match or silence: the page simply listens again
            }
        }
        override fun onEvent(t: Int, b: Bundle?) {}
    }

    fun stopListening() { listening = false; try { rec?.cancel() } catch (_: Exception) {} }

    /** The call ended: let go of the microphone. */
    fun end() {
        stopListening()
        try { rec?.destroy() } catch (_: Exception) {}
        rec = null
        tts?.stop()
        speaker(true)
    }

    fun speaker(on: Boolean) {
        speakerOn = on
        val am = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        @Suppress("DEPRECATION")
        try { am.isSpeakerphoneOn = on } catch (_: Exception) {}
    }

    // ---- Speaking ----

    private fun ensureTts() {
        if (tts != null) return
        tts = TextToSpeech(ctx) { status ->
            ttsReady = status == TextToSpeech.SUCCESS
            if (!ttsReady) { emit("speech", "end", ""); return@TextToSpeech }
            tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                override fun onStart(id: String?) { emit("speech", "start", "") }
                override fun onDone(id: String?) { emit("speech", "end", "") }
                @Deprecated("Deprecated in Java") override fun onError(id: String?) { emit("speech", "end", "") }
                override fun onRangeStart(id: String?, start: Int, end: Int, frame: Int) { emit("speech", "word", (end - start).toString()) }
            })
            queued?.let { (t, v, r) -> say(t, v, r) }
            queued = null
        }
    }

    fun speak(text: String, voiceId: String, rate: Double) {
        val r = rate.toFloat().coerceIn(0.7f, 1.3f)
        if (!ttsReady) { queued = Triple(text, voiceId, r); ensureTts(); return }
        say(text, voiceId, r)
    }

    private fun say(text: String, voiceId: String, rate: Float) {
        val engine = tts ?: return
        val v = if (voiceId.isNotBlank()) try { engine.voices?.firstOrNull { it.name == voiceId } } catch (_: Exception) { null } else null
        if (v != null) engine.voice = v else engine.language = Locale.getDefault()
        engine.setSpeechRate(rate)
        engine.speak(text, TextToSpeech.QUEUE_ADD, null, "ner-" + System.nanoTime())
    }

    fun hush() { tts?.stop() }

    fun warm() = ensureTts()

    fun shutdown() { end(); tts?.shutdown(); tts = null; ttsReady = false }
}
