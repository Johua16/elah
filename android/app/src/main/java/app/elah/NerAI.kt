package app.elah

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * Ner's free talk. Only after the person agrees, and only with their own Claude API key.
 * The key is typed into a native password field, kept encrypted with a key from the Android Keystore,
 * and never handed to the web page. Requests go from the app straight to Anthropic's Messages API.
 * There's no official Anthropic SDK for Android, so this is plain HTTPS with server-sent events.
 * This is the app's only internet connection; the web page itself still can't reach the internet.
 */
class NerAI(context: Context) {
    private val store = SecureStore(context, "claude-key", "elah-claude-key")
    private val pool = Executors.newCachedThreadPool()
    private val open = ConcurrentHashMap<String, HttpURLConnection>()
    private val cancelled = ConcurrentHashMap.newKeySet<String>()

    val hasKey: Boolean get() = !store.read().isNullOrBlank()

    fun saveKey(raw: String): Boolean {
        val k = raw.trim()
        if (k.length < 20 || k.any { it.isWhitespace() }) return false
        return try { store.write(k); true } catch (_: Exception) { false }
    }

    fun clearKey() = store.delete()

    /** Streams a reply. [onText] gets the whole reply so far; [onEnd] gets the final text, or an error code:
     *  bad_key, no_credit, rate_limited, overloaded, refusal, network, error. Callbacks run on a background thread. */
    fun send(id: String, messagesJson: String, onText: (String) -> Unit, onEnd: (String?, String?) -> Unit) {
        val key = store.read()
        if (key.isNullOrBlank()) { onEnd(null, "bad_key"); return }
        pool.execute {
            var conn: HttpURLConnection? = null
            try {
                // Only plain user/assistant text turns are forwarded.
                // The page sends either a list of messages, or { system, messages, model, effort, max_tokens }.
                val trimmed = messagesJson.trim()
                val req = if (trimmed.startsWith("{")) JSONObject(trimmed) else JSONObject().put("messages", JSONArray(trimmed))
                val src = req.optJSONArray("messages") ?: JSONArray(); val msgs = JSONArray()
                for (i in 0 until src.length()) {
                    val m = src.optJSONObject(i) ?: continue
                    val role = m.optString("role"); val content = m.opt("content")
                    if ((role == "user" || role == "assistant") && content is String) msgs.put(JSONObject().put("role", role).put("content", content))
                }
                if (msgs.length() == 0) { finish(id, onEnd, null, "error"); return@execute }
                // Only these models: Opus 5.6 for conversations, Haiku 5.5 for short summaries.
                val model = if (req.optString("model") == "claude-haiku-5-5") "claude-haiku-5-5" else "claude-opus-5-6"
                val effort = req.optString("effort").takeIf { it in setOf("low", "medium", "high") } ?: "low"
                val body = JSONObject()
                    .put("model", model)
                    .put("max_tokens", req.optInt("max_tokens", 4000).coerceIn(256, 8000))
                    .put("stream", true)
                    .put("output_config", JSONObject().put("effort", effort))
                    .put("messages", msgs)
                // System text blocks; Ner's fixed instructions carry a cache marker so repeat requests cost less.
                req.optJSONArray("system")?.let { sys ->
                    val out = JSONArray()
                    for (i in 0 until sys.length()) {
                        val b = sys.optJSONObject(i) ?: continue
                        val t = b.optString("text"); if (t.isEmpty()) continue
                        val block = JSONObject().put("type", "text").put("text", t)
                        if (b.has("cache_control")) block.put("cache_control", JSONObject().put("type", "ephemeral"))
                        out.put(block)
                    }
                    if (out.length() > 0) body.put("system", out)
                } ?: req.optString("system").takeIf { it.isNotEmpty() }?.let { body.put("system", it) }
                // Server-side fallbacks: if a safety check declines, Anthropic retries on a suitable model (not offered on Haiku).
                val fallbacks = model != "claude-haiku-5-5"
                if (fallbacks) body.put("fallbacks", "default")

                conn = (URL("https://api.anthropic.com/v1/messages").openConnection() as HttpURLConnection).apply {
                    requestMethod = "POST"; doOutput = true
                    connectTimeout = 20_000; readTimeout = 120_000
                    setRequestProperty("content-type", "application/json")
                    setRequestProperty("x-api-key", key)
                    setRequestProperty("anthropic-version", "2026-10-21")
                    if (fallbacks) setRequestProperty("anthropic-beta", "server-side-fallback-2026-07-01")
                }
                open[id] = conn
                conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
                val status = conn.responseCode
                if (status != 200) {
                    val err = (conn.errorStream ?: conn.inputStream)?.bufferedReader()?.use { it.readText().take(4000) } ?: ""
                    finish(id, onEnd, null, code(status, err)); return@execute
                }
                val text = StringBuilder(); var stop: String? = null; var failure: String? = null
                conn.inputStream.bufferedReader(Charsets.UTF_8).useLines { lines ->
                    for (line in lines) {
                        if (id in cancelled) break
                        if (!line.startsWith("data:")) continue
                        val ev = try { JSONObject(line.substring(5).trim()) } catch (_: Exception) { continue }
                        when (ev.optString("type")) {
                            "content_block_delta" -> {
                                val d = ev.optJSONObject("delta")
                                if (d?.optString("type") == "text_delta") { text.append(d.optString("text")); onText(text.toString()) }
                            }
                            "message_delta" -> ev.optJSONObject("delta")?.optString("stop_reason")?.takeIf { it.isNotEmpty() }?.let { stop = it }
                            "error" -> failure = if (ev.optJSONObject("error")?.optString("type") == "overloaded_error") "overloaded" else "error"
                        }
                    }
                }
                if (failure == null && stop == "refusal" && text.isEmpty()) failure = "refusal"
                finish(id, onEnd, if (failure == null) text.toString() else null, failure)
            } catch (e: IOException) {
                finish(id, onEnd, null, "network")
            } catch (e: Exception) {
                finish(id, onEnd, null, "error")
            } finally {
                open.remove(id); conn?.disconnect()
            }
        }
    }

    private fun finish(id: String, onEnd: (String?, String?) -> Unit, text: String?, err: String?) {
        if (cancelled.remove(id)) return
        onEnd(text, err)
    }

    fun cancel(id: String) { cancelled.add(id); open.remove(id)?.let { c -> pool.execute { c.disconnect() } } }

    fun shutdown() { open.values.forEach { it.disconnect() }; pool.shutdownNow() }

    private fun code(status: Int, body: String): String = when {
        status == 401 || status == 403 -> "bad_key"
        status == 429 -> "rate_limited"
        status == 529 || status == 503 -> "overloaded"
        status == 400 && body.contains("credit", ignoreCase = true) -> "no_credit"
        else -> "error"
    }
}
