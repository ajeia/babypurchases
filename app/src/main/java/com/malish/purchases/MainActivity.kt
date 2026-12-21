package com.malish.purchases

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.core.view.updatePadding
import androidx.webkit.ServiceWorkerClientCompat
import androidx.webkit.ServiceWorkerControllerCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewFeature
import java.io.ByteArrayInputStream
import java.io.File

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var pendingBackupContent: String? = null
    private var pendingLaunchTab: String? = null
    private var isPageLoaded = false

    companion object {
        const val EXTRA_OPEN_TAB = "open_tab"
    }

    private val fileChooserLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = filePathCallback ?: return@registerForActivityResult
            filePathCallback = null

            if (result.resultCode != Activity.RESULT_OK) {
                callback.onReceiveValue(null)
                return@registerForActivityResult
            }

            val data = result.data
            val uris = mutableListOf<Uri>()
            val clipData = data?.clipData
            if (clipData != null) {
                for (i in 0 until clipData.itemCount) {
                    clipData.getItemAt(i).uri?.let { uris.add(it) }
                }
            } else {
                data?.data?.let { uris.add(it) }
            }

            callback.onReceiveValue(if (uris.isNotEmpty()) uris.toTypedArray() else null)
        }

    private val createBackupLauncher =
        registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
            val content = pendingBackupContent
            pendingBackupContent = null
            if (uri != null && content != null) {
                try {
                    contentResolver.openOutputStream(uri)?.use { stream ->
                        stream.write(content.toByteArray(Charsets.UTF_8))
                    }
                } catch (_: Exception) {
                }
            }
        }

    private fun interceptAppAsset(
        assetLoader: WebViewAssetLoader,
        url: Uri
    ): WebResourceResponse? {
        if (url.host == "appassets.androidplatform.net" && url.path == "/registerSW.js") {
            return WebResourceResponse(
                "application/javascript",
                "UTF-8",
                200,
                "OK",
                mapOf("Cache-Control" to "no-store, no-cache, must-revalidate"),
                ByteArrayInputStream("/* ServiceWorker disabled in Android WebView */".toByteArray(Charsets.UTF_8))
            )
        }

        if (url.host == "appassets.androidplatform.net" && url.path == "/sw.js") {
            val unregisterSw = """
                self.addEventListener('install', () => self.skipWaiting());
                self.addEventListener('activate', (event) => {
                  event.waitUntil(
                    caches.keys()
                      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
                      .then(() => self.registration.unregister())
                      .then(() => self.clients.matchAll({ type: 'window' }))
                      .then((clients) => clients.forEach((client) => client.navigate(client.url)))
                  );
                });
            """.trimIndent()
            return WebResourceResponse(
                "application/javascript",
                "UTF-8",
                200,
                "OK",
                mapOf("Cache-Control" to "no-store, no-cache, must-revalidate"),
                ByteArrayInputStream(unregisterSw.toByteArray(Charsets.UTF_8))
            )
        }

        val response = assetLoader.shouldInterceptRequest(url) ?: return null
        val headers = (response.responseHeaders ?: emptyMap()).toMutableMap()
        headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
        response.responseHeaders = headers
        return response
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        pendingLaunchTab = intent?.getStringExtra(EXTRA_OPEN_TAB)

        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }

        val container = FrameLayout(this).apply {
            setBackgroundColor(0xFFFEFDF9.toInt())
        }

        webView = WebView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            overScrollMode = WebView.OVER_SCROLL_NEVER
        }

        container.addView(webView)
        setContentView(container)

        ViewCompat.setOnApplyWindowInsetsListener(container) { view, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
            )
            view.updatePadding(
                left = insets.left,
                top = insets.top,
                right = insets.right,
                bottom = insets.bottom
            )
            WindowInsetsCompat.CONSUMED
        }

        val assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        if (WebViewFeature.isFeatureSupported(WebViewFeature.SERVICE_WORKER_BASIC_USAGE)) {
            ServiceWorkerControllerCompat.getInstance().setServiceWorkerClient(
                object : ServiceWorkerClientCompat() {
                    override fun shouldInterceptRequest(request: WebResourceRequest): WebResourceResponse? {
                        return interceptAppAsset(assetLoader, request.url)
                    }
                }
            )
        }

        webView.clearCache(true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = true
            useWideViewPort = true
            loadWithOverviewMode = true
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
            cacheMode = WebSettings.LOAD_NO_CACHE
            mediaPlaybackRequiresUserGesture = false
        }

        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return interceptAppAsset(assetLoader, request.url)
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                isPageLoaded = true
            }

            override fun shouldOverrideUrlLoading(
                view: WebView,
                request: WebResourceRequest
            ): Boolean {
                val url = request.url
                if (url.host == "appassets.androidplatform.net") {
                    return false
                }
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, url))
                    true
                } catch (_: Exception) {
                    false
                }
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback

                val intent = try {
                    fileChooserParams?.createIntent()
                } catch (_: Exception) {
                    null
                } ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                }

                return try {
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    this@MainActivity.filePathCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(function(){return window.__handleAndroidBack ? window.__handleAndroidBack() === true : false;})()"
                ) { result ->
                    if (result == "true") {
                        return@evaluateJavascript
                    }
                    if (webView.canGoBack()) {
                        webView.goBack()
                    } else {
                        finish()
                    }
                }
            }
        })

        webView.loadUrl("https://appassets.androidplatform.net/index.html")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val target = intent.getStringExtra(EXTRA_OPEN_TAB)
        if (!target.isNullOrBlank()) {
            pendingLaunchTab = target
            if (isPageLoaded && ::webView.isInitialized) {
                val safeTarget = target.replace("'", "")
                pendingLaunchTab = null
                webView.evaluateJavascript(
                    "window.__onWidgetLaunchTarget && window.__onWidgetLaunchTarget('$safeTarget')",
                    null
                )
            }
        }
    }

    override fun onResume() {
        super.onResume()
        if (isPageLoaded && ::webView.isInitialized) {
            webView.evaluateJavascript(
                "window.__onWidgetSyncRequested && window.__onWidgetSyncRequested()",
                null
            )
        }
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun saveBackup(filename: String, jsonContent: String) {
            runOnUiThread {
                pendingBackupContent = jsonContent
                createBackupLauncher.launch(filename)
            }
        }

        @JavascriptInterface
        fun openFile(filename: String, mimeType: String, base64Content: String) {
            runOnUiThread {
                try {
                    val bytes = Base64.decode(base64Content, Base64.DEFAULT)
                    val dir = File(cacheDir, "attachments").apply { mkdirs() }
                    val safeName = filename.replace(Regex("[^a-zA-Z0-9._\\-а-яА-ЯёЁ ]"), "_")
                    val outFile = File(dir, safeName.ifBlank { "attachment" })
                    outFile.writeBytes(bytes)

                    val uri = FileProvider.getUriForFile(
                        this@MainActivity,
                        "${packageName}.fileprovider",
                        outFile
                    )
                    val resolvedMime = mimeType.ifBlank { "*/*" }
                    val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(uri, resolvedMime)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(viewIntent, filename))
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun shareFile(filename: String, mimeType: String, base64Content: String) {
            runOnUiThread {
                try {
                    val bytes = Base64.decode(base64Content, Base64.DEFAULT)
                    val dir = File(cacheDir, "attachments").apply { mkdirs() }
                    val safeName = filename.replace(Regex("[^a-zA-Z0-9._\\-а-яА-ЯёЁ ]"), "_")
                    val outFile = File(dir, safeName.ifBlank { "export" })
                    outFile.writeBytes(bytes)

                    val uri = FileProvider.getUriForFile(
                        this@MainActivity,
                        "${packageName}.fileprovider",
                        outFile
                    )
                    val resolvedMime = mimeType.ifBlank { "*/*" }
                    val shareIntent = Intent(Intent.ACTION_SEND).apply {
                        type = resolvedMime
                        putExtra(Intent.EXTRA_STREAM, uri)
                        putExtra(Intent.EXTRA_SUBJECT, filename)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    startActivity(Intent.createChooser(shareIntent, filename))
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun syncKicksWidget(
            todayIso: String,
            todayCount: Int,
            latestTodayTs: Long,
            activeCount: Int,
            moderateCount: Int,
            singleCount: Int
        ) {
            WidgetStore.syncKicksFromWeb(
                this@MainActivity,
                todayIso,
                todayCount,
                latestTodayTs,
                activeCount,
                moderateCount,
                singleCount
            )
            KicksWidgetProvider.updateAllWidgets(this@MainActivity)
        }

        @JavascriptInterface
        fun consumePendingWidgetKicks(): String {
            return WidgetStore.consumePendingKicks(this@MainActivity)
        }

        @JavascriptInterface
        fun syncCalendarWidget(agendaJson: String) {
            WidgetStore.syncCalendarAgenda(this@MainActivity, agendaJson)
            CalendarWidgetProvider.updateAllWidgets(this@MainActivity)
        }

        @JavascriptInterface
        fun consumeLaunchTarget(): String {
            val target = pendingLaunchTab ?: ""
            pendingLaunchTab = null
            return target
        }
    }
}
