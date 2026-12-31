package app.elah

import android.Manifest
import android.app.AlertDialog
import android.text.InputType
import android.widget.EditText
import android.widget.FrameLayout
import org.json.JSONObject
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.view.WindowManager
import android.webkit.JavascriptInterface
import java.util.Locale

/** What the Elah web app can ask of the phone. Every method is called from JavaScript as ElahNative.x(). */
class ElahBridge(private val activity: MainActivity) {
    private val store = SecureStore(activity)
    private val ai = NerAI(activity)
    private val voice = NerVoice(activity) { ch, kind, data ->
        val fn = if (ch == "hear") "__elahHear" else "__elahSpeech"
        js("window.$fn && window.$fn(${JSONObject.quote(kind)}, ${JSONObject.quote(data)})")
    }
    private var pendingHear: String? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var pending: Pair<String, Float>? = null

    private fun ui(block: () -> Unit) = activity.runOnUiThread(block)

    // ---- Encrypted, on-device storage ----
    @JavascriptInterface fun storeGet(): String? = store.read()
    @JavascriptInterface fun storeSet(json: String): Boolean = try { store.write(json); true } catch (e: Exception) { false }
    @JavascriptInterface fun storeDelete(): Boolean { store.delete(); ai.clearKey(); NightGuard.clear(activity); Checkins.clear(activity); SafeMode.end(activity); return true }

    // ---- Screen pinning during a pause (Android asks the person to confirm) ----
    @JavascriptInterface fun startPin() = ui { try { if (!activity.isPinned()) activity.startLockTask() } catch (_: Exception) {} }
    @JavascriptInterface fun stopPin() = ui { try { if (activity.isPinned()) activity.stopLockTask() } catch (_: Exception) {} }
    @JavascriptInterface fun isPinned(): Boolean = activity.isPinned()
    @JavascriptInterface fun openPinSettings() = ui {
        try { activity.startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS)) }
        catch (_: Exception) { activity.startActivity(Intent(Settings.ACTION_SETTINGS)) }
    }

    @JavascriptInterface fun keepAwake(on: Boolean) = ui {
        if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    // ---- Safe Mode: only calls and texts until the time is up ----
    @JavascriptInterface fun safeStatus(): String =
        """{"active":${SafeMode.active(activity)},"endsAt":${SafeMode.endsAt(activity)},"usage":${SafeMode.hasUsageAccess(activity)},"overlay":${SafeMode.hasOverlay(activity)}}"""
    @JavascriptInterface fun safeStart(minutes: Int): String {
        stopPin() // a pinned screen would block the phone and messages apps
        if (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            ui { activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 8) }
        return if (SafeMode.start(activity, minutes)) "ok" else "needs-permissions"
    }
    @JavascriptInterface fun safeEnd() { SafeMode.end(activity) }
    @JavascriptInterface fun openUsageSettings() = ui {
        try { activity.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, android.net.Uri.parse("package:" + activity.packageName))) }
        catch (_: Exception) { activity.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
    }
    @JavascriptInterface fun openOverlaySettings() = ui {
        activity.startActivity(Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + activity.packageName)))
    }
    @JavascriptInterface fun dial(number: String) = ui { try { activity.startActivity(SafeMode.dialIntent(number)) } catch (_: Exception) {} }
    @JavascriptInterface fun textTo(number: String) = ui { try { activity.startActivity(SafeMode.textIntent(activity, number)) } catch (_: Exception) {} }

    // ---- Night Guard reminders ----
    @JavascriptInterface fun setNightGuard(on: Boolean, hoursCsv: String, discreet: Boolean) {
        val hours = hoursCsv.split(",").mapNotNull { it.trim().toIntOrNull() }.filter { it in 0..23 }.toSet()
        NightGuard.save(activity, on, hours, discreet)
        if (on && Build.VERSION.SDK_INT >= 33 &&
            activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ui { activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 7) }
        }
    }

    // ---- Share sheet: the person picks the app and the recipient. Nothing is sent automatically. ----
    @JavascriptInterface fun shareText(text: String): Boolean {
        ui {
            val send = Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_TEXT, text) }
            activity.startActivity(Intent.createChooser(send, "Send with"))
        }
        return true
    }

    // ---- Read Scripture and prayers aloud with the phone's own voice ----
    @JavascriptInterface fun speak(text: String, rate: Double): Boolean {
        ui {
            val engine = tts
            if (engine == null) {
                pending = text to rate.toFloat()
                tts = TextToSpeech(activity) { status ->
                    ttsReady = status == TextToSpeech.SUCCESS
                    if (ttsReady) {
                        tts?.language = Locale.getDefault()
                        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                            override fun onStart(id: String?) {}
                            override fun onDone(id: String?) = done()
                            @Deprecated("Deprecated in Java") override fun onError(id: String?) = done()
                        })
                        pending?.let { (t, r) -> say(t, r) }
                    } else done()
                    pending = null
                }
            } else if (ttsReady) say(text, rate.toFloat())
        }
        return true
    }
    private fun say(text: String, rate: Float) {
        tts?.setSpeechRate(rate)
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "elah")
    }
    private fun done() = ui { activity.web.evaluateJavascript("window.elahSpoke && window.elahSpoke()", null) }
    @JavascriptInterface fun stopSpeaking() = ui { tts?.stop(); voice.hush() }

    // ---- Ner's voice calls: on-device recognition and the phone's voices. No audio is kept. ----
    @JavascriptInterface fun voiceCaps(): String = voice.capsJSON()
    @JavascriptInterface fun voices(): String { ui { voice.warm() }; return voice.voicesJSON() }
    @JavascriptInterface fun hearStart(lang: String): String {
        if (!voice.hasMic()) {
            pendingHear = lang
            ui { activity.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO), MIC_REQUEST) }
            return "ok" // the answer arrives as a hear event
        }
        ui { voice.start(lang) }
        return "ok"
    }
    /** Called by the activity when the person answers the microphone permission prompt. */
    fun micAnswered(granted: Boolean) {
        val lang = pendingHear ?: return
        pendingHear = null
        if (granted) ui { voice.start(lang) } else js("window.__elahHear && window.__elahHear('denied', '')")
    }
    @JavascriptInterface fun hearStop() = ui { voice.stopListening() }
    @JavascriptInterface fun voiceEnd() = ui { voice.end() }
    @JavascriptInterface fun voiceSpeaker(on: Boolean) = ui { voice.speaker(on) }
    @JavascriptInterface fun speakVoice(text: String, optsJson: String): Boolean {
        val o = try { JSONObject(optsJson) } catch (_: Exception) { JSONObject() }
        ui { voice.speak(text, o.optString("voice"), o.optDouble("rate", 1.0)) }
        return true
    }
    @JavascriptInterface fun openAppSettings() = ui {
        try { activity.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + activity.packageName))) } catch (_: Exception) {}
    }

    // ---- Ner's check-ins (discreet reminders the person chose) ----
    @JavascriptInterface fun setCheckins(json: String) {
        Checkins.save(activity, json)
        if (json.contains("\"on\":true") && Build.VERSION.SDK_INT >= 33 &&
            activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            ui { activity.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 9) }
        }
    }

    // ---- Ner's free talk, with the person's own Claude API key ----
    @JavascriptInterface fun aiReady(): Boolean = ai.hasKey
    @JavascriptInterface fun aiClearKey() { ai.clearKey() }
    @JavascriptInterface fun aiCancel(id: String) { ai.cancel(id) }
    @JavascriptInterface fun aiSend(id: String, messagesJson: String) {
        val q = JSONObject.quote(id)
        ai.send(id, messagesJson,
            onText = { t -> js("window.__elahAI && window.__elahAI($q, 'text', ${JSONObject.quote(t)})") },
            onEnd = { text, err ->
                if (err != null) js("window.__elahAI && window.__elahAI($q, 'error', ${JSONObject.quote(err)})")
                else js("window.__elahAI && window.__elahAI($q, 'done', ${JSONObject.quote(text ?: "")})")
            })
    }
    /** The key is typed into a native password field, so it never passes through the web page. */
    @JavascriptInterface fun aiAskKey() = ui {
        val pad = (20 * activity.resources.displayMetrics.density).toInt()
        val input = EditText(activity).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            hint = "sk-ant-…"; isSingleLine = true
        }
        val box = FrameLayout(activity).apply { setPadding(pad, pad / 2, pad, 0); addView(input) }
        AlertDialog.Builder(activity)
            .setTitle("Your Claude API key")
            .setMessage("From console.anthropic.com → API Keys. It's kept encrypted on this phone and only sent to Anthropic.")
            .setView(box)
            .setNegativeButton("Cancel", null)
            .setPositiveButton("Save") { _, _ ->
                if (!ai.saveKey(input.text.toString()))
                    AlertDialog.Builder(activity).setTitle("That doesn't look like a key")
                        .setMessage("Copy the whole key from console.anthropic.com and try again.")
                        .setPositiveButton("OK", null).show()
            }
            .show()
    }
    private fun js(code: String) = ui { activity.web.evaluateJavascript(code, null) }

    fun shutdown() { tts?.shutdown(); tts = null; ai.shutdown(); voice.shutdown() }

    companion object { const val MIC_REQUEST = 21 }
}
