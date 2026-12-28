# Keep the JavaScript bridge methods the web app calls.
-keepclassmembers class app.elah.ElahBridge {
    @android.webkit.JavascriptInterface <methods>;
}
