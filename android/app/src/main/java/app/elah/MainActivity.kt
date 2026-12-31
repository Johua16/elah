package app.elah

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader

/**
 * Elah's Android shell. The whole experience is the bundled Elah web app (assets/www),
 * served offline from a private https origin. Native features reach it through [ElahBridge].
 */
class MainActivity : ComponentActivity() {

    lateinit var web: WebView
        private set
    private lateinit var bridge: ElahBridge

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Keep journal content out of the Recents thumbnail and screenshots.
        window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }

        val root = FrameLayout(this).apply { setBackgroundColor(0xFF090A0A.toInt()) }
        web = WebView(this).apply {
            setBackgroundColor(0xFF090A0A.toInt())
            layoutParams = FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        root.addView(web)
        setContentView(root)

        // Respect status bar, navigation bar, notches and the keyboard.
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime.bottom))
            WindowInsetsCompat.CONSUMED
        }

        val loader = WebViewAssetLoader.Builder()
            .setDomain(ORIGIN_HOST)
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = false        // nothing sensitive in web storage; the bridge stores it encrypted
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = true
            cacheMode = WebSettings.LOAD_NO_CACHE
            textZoom = 100
            setSupportZoom(false)
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                if (request.url.host == ORIGIN_HOST) loader.shouldInterceptRequest(request.url)
                else WebResourceResponse("text/plain", "utf-8", 403, "Blocked", emptyMap(), null) // offline by design

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
                request.url.host != ORIGIN_HOST

            override fun onPageFinished(view: WebView, url: String) { pageReady = true; deliverCheckin() }
        }
        pendingCheckin = intent?.getStringExtra("checkin")

        bridge = ElahBridge(this)
        web.addJavascriptInterface(bridge, "ElahNative")
        if (savedInstanceState != null) web.restoreState(savedInstanceState) else web.loadUrl("https://$ORIGIN_HOST/www/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("(window.elahBack && window.elahBack()) ? 1 : 0") { handled ->
                    if (handled != "1") moveTaskToBack(true)
                }
            }
        })
    }

    private var pageReady = false
    private var pendingCheckin: String? = null

    /** A check-in notification was tapped: open Ner's invitation once the page is ready. */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        intent.getStringExtra("checkin")?.let { pendingCheckin = it; deliverCheckin() }
    }

    private fun deliverCheckin() {
        val k = pendingCheckin ?: return
        if (!pageReady) return
        pendingCheckin = null
        web.evaluateJavascript("window.elahCheckin && window.elahCheckin(${org.json.JSONObject.quote(k)})", null)
    }

    @Deprecated("Deprecated in Java")
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, grantResults: IntArray) {
        @Suppress("DEPRECATION") super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == ElahBridge.MIC_REQUEST) bridge.micAnswered(grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onDestroy() {
        bridge.shutdown()
        web.destroy()
        super.onDestroy()
    }

    fun isPinned(): Boolean {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        return am.lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
    }

    companion object {
        const val ORIGIN_HOST = "appassets.androidplatform.net"
    }
}
