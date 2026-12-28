package app.elah

import android.app.AppOpsManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Process
import android.provider.Settings
import android.provider.Telephony
import android.telecom.TelecomManager
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * Safe Mode: for the time the person chose, every app except Phone, Messages and Elah is covered by a
 * full-screen Safe Mode screen. It runs only with the person's consent (Usage access + Display over
 * other apps), never blocks emergency calls, and never touches the phone's security settings.
 */
object SafeMode {
    private const val PREFS = "safe_mode"
    const val CHANNEL = "safe_mode"

    fun endsAt(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong("end", 0L)
    fun active(ctx: Context) = endsAt(ctx) > System.currentTimeMillis()

    fun hasUsageAccess(ctx: Context): Boolean {
        val ops = ctx.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= 29) ops.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
                   else @Suppress("DEPRECATION") ops.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), ctx.packageName)
        return mode == AppOpsManager.MODE_ALLOWED
    }
    fun hasOverlay(ctx: Context) = Settings.canDrawOverlays(ctx)

    fun start(ctx: Context, minutes: Int): Boolean {
        if (!hasUsageAccess(ctx) || !hasOverlay(ctx)) return false
        val end = System.currentTimeMillis() + minutes.coerceIn(1, 120) * 60_000L
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong("end", end).apply()
        startService(ctx)
        return true
    }
    fun startService(ctx: Context) {
        val i = Intent(ctx, SafeModeService::class.java)
        if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
    }
    fun end(ctx: Context) {
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong("end", 0L).apply()
        ctx.stopService(Intent(ctx, SafeModeService::class.java))
    }

    /** Apps that stay open: Elah, the phone and messages apps, the call screen, contacts and the system UI. */
    fun allowed(ctx: Context): Set<String> {
        val s = mutableSetOf(ctx.packageName, "com.android.systemui", "android", "com.android.phone", "com.android.server.telecom",
            "com.android.incallui", "com.google.android.dialer", "com.android.dialer", "com.samsung.android.dialer", "com.samsung.android.incallui",
            "com.google.android.apps.messaging", "com.android.mms", "com.samsung.android.messaging", "com.android.messaging",
            "com.android.contacts", "com.google.android.contacts", "com.samsung.android.app.contacts",
            "com.android.emergency", "com.google.android.apps.safetyhub", "com.android.permissioncontroller", "com.google.android.permissioncontroller")
        (ctx.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager)?.defaultDialerPackage?.let { s += it }
        Telephony.Sms.getDefaultSmsPackage(ctx)?.let { s += it }
        return s
    }

    fun dialIntent(number: String) = Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(number))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    fun textIntent(ctx: Context, number: String): Intent =
        if (number.isNotBlank()) Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + Uri.encode(number))).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        else (Telephony.Sms.getDefaultSmsPackage(ctx)?.let { ctx.packageManager.getLaunchIntentForPackage(it) }
            ?: Intent.makeMainSelectorActivity(Intent.ACTION_MAIN, Intent.CATEGORY_APP_MESSAGING)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
}

class SafeModeService : Service() {
    private val h = Handler(Looper.getMainLooper())
    private var overlay: View? = null
    private var clock: TextView? = null
    private var fg: String? = null
    private var lastQuery = 0L
    private lateinit var allowed: Set<String>

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        allowed = SafeMode.allowed(this)
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java).createNotificationChannel(
            NotificationChannel(SafeMode.CHANNEL, "Safe Mode", NotificationManager.IMPORTANCE_LOW).apply {
                description = "Shows while Safe Mode is on"; lockscreenVisibility = Notification.VISIBILITY_PRIVATE })
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (!SafeMode.active(this)) { stopSelf(); return START_NOT_STICKY }
        val n = notification()
        if (Build.VERSION.SDK_INT >= 34) startForeground(9, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE) else startForeground(9, n)
        lastQuery = System.currentTimeMillis() - 10_000
        h.removeCallbacks(loop); h.post(loop)
        return START_STICKY
    }

    private fun notification(): Notification {
        val open = PendingIntent.getActivity(this, 1, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE)
        val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, SafeMode.CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(this)
        return b.setSmallIcon(R.drawable.ic_notify).setContentTitle("Elah").setContentText("Safe Mode is on")
            .setOngoing(true).setContentIntent(open).setColor(0xFFC99DFC.toInt())
            .setUsesChronometer(true).setChronometerCountDown(true).setWhen(SafeMode.endsAt(this)).setShowWhen(true).build()
    }

    private val loop = object : Runnable {
        override fun run() {
            val left = SafeMode.endsAt(this@SafeModeService) - System.currentTimeMillis()
            if (left <= 0) { finish(); return }
            updateForeground()
            val p = fg
            if (p != null && p !in allowed) showOverlay(left) else hideOverlay()
            clock?.text = fmt(left)
            h.postDelayed(this, 500)
        }
    }

    private fun updateForeground() {
        val usm = getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val now = System.currentTimeMillis()
        val events = usm.queryEvents(lastQuery, now)
        val e = UsageEvents.Event()
        while (events.hasNextEvent()) {
            events.getNextEvent(e)
            @Suppress("DEPRECATION")
            if (e.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND) fg = e.packageName
        }
        lastQuery = now - 1000
    }

    private fun dp(v: Int) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

    private fun showOverlay(left: Long) {
        if (overlay != null) return
        val wm = getSystemService(Context.WINDOW_SERVICE) as WindowManager
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER; setBackgroundColor(0xFF090A0A.toInt()); setPadding(dp(28), dp(40), dp(28), dp(40))
            isClickable = true; isFocusable = true
        }
        fun text(t: String, size: Float, color: Int, serif: Boolean = false) = TextView(this).apply {
            text = t; textSize = size; setTextColor(color); gravity = Gravity.CENTER
            if (serif) typeface = Typeface.SERIF
        }
        root.addView(text("Safe Mode", 15f, 0xFFC99DFC.toInt()))
        clock = text(fmt(left), 64f, 0xFFFFFFFF.toInt(), true).also { root.addView(it) }
        root.addView(text("This app is paused for now.\nCalls and texts are still open.", 17f, 0xFFB1B1BA.toInt()).apply { setPadding(0, dp(8), 0, dp(28)) })
        fun button(label: String, primary: Boolean, onTap: () -> Unit) = Button(this).apply {
            text = label; isAllCaps = false; textSize = 16f
            setTextColor(if (primary) 0xFF170F24.toInt() else 0xFFFFFFFF.toInt())
            background = GradientDrawable().apply { cornerRadius = dp(28).toFloat(); setColor(if (primary) 0xFFC99DFC.toInt() else 0xFF19191D.toInt()) }
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(56)).apply { topMargin = dp(10) }
            setOnClickListener { onTap() }
        }
        root.addView(button("Back to Elah", true) { launch(Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)) })
        root.addView(button("Phone", false) { launch(SafeMode.dialIntent("")) })
        root.addView(button("Messages", false) { launch(SafeMode.textIntent(this, "")) })
        root.addView(text("Emergency calls always work.", 13f, 0xFF94949F.toInt()).apply { setPadding(0, dp(18), 0, 0) })
        val type = if (Build.VERSION.SDK_INT >= 26) WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY else @Suppress("DEPRECATION") WindowManager.LayoutParams.TYPE_PHONE
        val lp = WindowManager.LayoutParams(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT, type,
            WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or WindowManager.LayoutParams.FLAG_SECURE, PixelFormat.OPAQUE)
        try { wm.addView(root, lp); overlay = root } catch (_: Exception) { overlay = null }
    }

    private fun launch(i: Intent) {
        try { startActivity(i) } catch (_: Exception) { try { startActivity(SafeMode.dialIntent("")) } catch (_: Exception) {} }
        hideOverlay(); fg = null // give the chosen app a moment to come forward
    }

    private fun hideOverlay() {
        overlay?.let { try { (getSystemService(Context.WINDOW_SERVICE) as WindowManager).removeView(it) } catch (_: Exception) {} }
        overlay = null; clock = null
    }

    private fun finish() {
        hideOverlay()
        SafeMode.end(this)
        stopSelf()
    }

    override fun onDestroy() { h.removeCallbacks(loop); hideOverlay(); super.onDestroy() }

    private fun fmt(ms: Long): String { val s = (ms / 1000).coerceAtLeast(0); return "%d:%02d".format(s / 60, s % 60) }
}
