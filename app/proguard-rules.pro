# Keep JavascriptInterface methods
-keepclassmembers class com.malish.purchases.MainActivity$AndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
