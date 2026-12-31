package app.elah

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import java.util.Calendar

/**
 * Night Guard: a quiet reminder 15 minutes before each guarded stretch of hours begins.
 * Only the hours and the on/off switch are kept here (no journal content).
 */
object NightGuard {
    private const val PREFS = "night_guard"
    const val CHANNEL = "reminders"

    fun save(ctx: Context, on: Boolean, hours: Set<Int>, discreet: Boolean) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putBoolean("on", on).putString("hours", hours.joinToString(",")).putBoolean("discreet", discreet).apply()
        schedule(ctx)
    }

    fun clear(ctx: Context) { ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply(); schedule(ctx) }

    fun discreet(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean("discreet", true)

    /** Start hour of each guarded range, e.g. {22,23,0,1} -> [22]. */
    fun starts(hours: Set<Int>): List<Int> = if (hours.size == 24) listOf(0) else hours.filter { !hours.contains((it + 23) % 24) }.sorted()

    fun schedule(ctx: Context) {
        val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        for (h in 0..23) am.cancel(pending(ctx, h))
        if (!p.getBoolean("on", false)) return
        val hours = p.getString("hours", "")!!.split(",").mapNotNull { it.toIntOrNull() }.toSet()
        for (h in starts(hours)) {
            val at = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, h); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
                add(Calendar.MINUTE, -15)
                if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1)
            }
            // An inexact window is enough for a gentle reminder and needs no exact-alarm permission.
            am.setWindow(AlarmManager.RTC_WAKEUP, at.timeInMillis, 10 * 60 * 1000L, pending(ctx, h))
        }
    }

    private fun pending(ctx: Context, hour: Int): PendingIntent =
        PendingIntent.getBroadcast(ctx, 100 + hour, Intent(ctx, NightGuardReceiver::class.java).putExtra("hour", hour),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    fun ensureChannel(ctx: Context) {
        if (Build.VERSION.SDK_INT >= 26) {
            val nm = ctx.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Reminders", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Gentle reminders before the hours you chose"
                lockscreenVisibility = android.app.Notification.VISIBILITY_PRIVATE
            })
        }
    }
}

class NightGuardReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        NightGuard.ensureChannel(ctx)
        val discreet = NightGuard.discreet(ctx)
        val open = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE)
        val title = if (discreet) "A moment for you" else "Night Guard begins soon"
        val text = if (discreet) "Take a breath before tonight." else "Elah is here if you need a pause."
        val public = android.app.Notification.Builder(ctx, NightGuard.CHANNEL).setSmallIcon(R.drawable.ic_notify)
            .setContentTitle("A moment for you").build()
        val n = android.app.Notification.Builder(ctx, NightGuard.CHANNEL)
            .setSmallIcon(R.drawable.ic_notify).setContentTitle(title).setContentText(text)
            .setContentIntent(open).setAutoCancel(true).setColor(0xFFC99DFC.toInt())
            .setVisibility(android.app.Notification.VISIBILITY_PRIVATE).setPublicVersion(public).build()
        try { ctx.getSystemService(NotificationManager::class.java).notify(42, n) } catch (_: SecurityException) {}
        NightGuard.schedule(ctx) // set up tomorrow's reminder
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            NightGuard.schedule(ctx)
            Checkins.schedule(ctx)
            if (SafeMode.active(ctx)) SafeMode.startService(ctx) // a restart doesn't end Safe Mode early
        }
    }
}

/**
 * Ner's check-ins: discreet daily reminders the person chose. The notification only ever says something quiet,
 * like "A moment for yourself?". Tapping it opens Ner's gentle invitation in the app, never a fake phone call.
 */
object Checkins {
    private const val PREFS = "ner_checkins"

    fun save(ctx: Context, json: String) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("json", json).apply()
        schedule(ctx)
    }

    fun clear(ctx: Context) { ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply(); schedule(ctx) }

    private fun slots(ctx: Context): List<Triple<Int, String, String>> {
        val raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("json", null) ?: return emptyList()
        return try {
            val o = org.json.JSONObject(raw)
            if (!o.optBoolean("on")) return emptyList()
            val a = o.optJSONArray("slots") ?: return emptyList()
            (0 until minOf(a.length(), 6)).mapNotNull { i ->
                val s = a.optJSONObject(i) ?: return@mapNotNull null
                val h = s.optInt("h", -1).takeIf { it in 0..23 } ?: return@mapNotNull null
                Triple(h, s.optString("k", "custom"), s.optString("body", "A moment for yourself?").take(60))
            }
        } catch (_: Exception) { emptyList() }
    }

    fun schedule(ctx: Context) {
        val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        for (h in 0..23) am.cancel(pending(ctx, h, "", ""))
        for ((h, k, body) in slots(ctx)) {
            val at = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, h); set(Calendar.MINUTE, 0); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0)
                if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1)
            }
            am.setWindow(AlarmManager.RTC_WAKEUP, at.timeInMillis, 10 * 60 * 1000L, pending(ctx, h, k, body))
        }
    }

    private fun pending(ctx: Context, hour: Int, k: String, body: String): PendingIntent =
        PendingIntent.getBroadcast(ctx, 200 + hour, Intent(ctx, CheckinReceiver::class.java).putExtra("k", k).putExtra("body", body),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
}

class CheckinReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        NightGuard.ensureChannel(ctx)
        val k = intent.getStringExtra("k").orEmpty().ifBlank { "custom" }
        val body = intent.getStringExtra("body").orEmpty().ifBlank { "A moment for yourself?" }
        val open = PendingIntent.getActivity(ctx, 300, Intent(ctx, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("checkin", k),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = android.app.Notification.Builder(ctx, NightGuard.CHANNEL)
            .setSmallIcon(R.drawable.ic_notify).setContentTitle("Elah").setContentText(body)
            .setContentIntent(open).setAutoCancel(true).setColor(0xFFC99DFC.toInt())
            .setVisibility(android.app.Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(android.app.Notification.Builder(ctx, NightGuard.CHANNEL).setSmallIcon(R.drawable.ic_notify).setContentTitle("Elah").build())
            .build()
        try { ctx.getSystemService(NotificationManager::class.java).notify(43, n) } catch (_: SecurityException) {}
        Checkins.schedule(ctx) // tomorrow's
    }
}
