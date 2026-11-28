package com.siyan.shenyu.yaoguang

import android.Manifest
import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.ContentUris
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.hardware.biometrics.BiometricManager
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.PowerManager
import android.os.SystemClock
import android.provider.MediaStore
import android.print.PrintManager
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.os.CancellationSignal
import android.os.Looper
import android.view.Gravity
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.webkit.PermissionRequest
import androidx.core.content.FileProvider
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import rikka.shizuku.Shizuku
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.result.ActivityResultLauncher
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okio.BufferedSink
import okio.source
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.net.Inet4Address
import java.net.NetworkInterface
import java.security.MessageDigest
import java.time.Instant
import java.util.concurrent.TimeUnit
import java.util.Locale
import java.util.zip.ZipFile
import java.io.ByteArrayOutputStream

/**
 * 神羽 · 瑶光 —— 极薄的 WebView 壳。
 *
 * 界面、动画、请求全部在 assets/web 里用 HTML/CSS/JS/SVG 实现；
 * Kotlin 这层只负责：启动画面、WebView 容器、系统栏配色、刘海/键盘避让。
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private lateinit var root: FrameLayout
    private var pageReady = false
    private var keepAliveCount = 0
    private var isForeground = false
    private var pendingShareJson: String? = null
    private var pendingWidgetAction: String? = null
    private var shareRequested = false

    @Synchronized
    private fun acquireKeepAlive() {
        keepAliveCount++
        if (keepAliveCount == 1) KeepAliveService.start(this)
    }

    @Synchronized
    private fun releaseKeepAlive() {
        if (keepAliveCount > 0) keepAliveCount--
        if (keepAliveCount == 0) KeepAliveService.stop(this)
    }
    private var insetTop = 0
    private var insetBottom = 0
    private var streamCall: Call? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var pendingSpeech: String? = null
    private var lastSpeechId: String? = null
    private var suPath: String? = null
    private var suChecked = false

    private val shizukuPermissionListener =
        Shizuku.OnRequestPermissionResultListener { requestCode, grantResult ->
            if (requestCode == SHIZUKU_REQUEST_CODE) {
                val granted = grantResult == PackageManager.PERMISSION_GRANTED
                callJs(
                    "window.__onShizukuResult && window.__onShizukuResult(" +
                        (if (granted) "true" else "false") + ")"
                )
                callJs(
                    "window.__onShellStatus && window.__onShellStatus(" +
                        JSONObject.quote(shellStatusJson()) + ")"
                )
            }
        }

    private val streamClient by lazy {
        OkHttpClient.Builder()
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(0, TimeUnit.SECONDS) // SSE 长连接，不设读超时
            .writeTimeout(30, TimeUnit.SECONDS)
            .build()
    }
    private var imageCallbackId: String? = null

    /** 选图：走系统文件选择器（SAF），不需要申请存储权限 */
    private val pickImageLauncher = registerForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        val callbackId = imageCallbackId
        imageCallbackId = null
        if (uri == null || callbackId == null) {
            callJs("window.__onImagePickCancelled && window.__onImagePickCancelled()")
            return@registerForActivityResult
        }
        Thread {
            try {
                val dataUrl = readImageAsDataUrl(uri)
                runOnUiThread {
                    val quoted = JSONObject.quote(dataUrl)
                    callJs("window.__onImagePicked && window.__onImagePicked($quoted)")
                }
            } catch (e: Exception) {
                runOnUiThread {
                    val msg = JSONObject.quote(e.message ?: "图片读取失败")
                    callJs("window.__onImagePickError && window.__onImagePickError($msg)")
                }
            }
        }.start()
    }

    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null

    private var pendingCameraFile: File? = null
    private var speechRecognizer: SpeechRecognizer? = null

    private val onboardingPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
            webView.post {
                callJs("window.__onPermissionStatus && window.__onPermissionStatus(" +
                    JSONObject.quote(permissionStatusJson()) + ")")
            }
        }

    private val batteryOptimizationLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
            callJs("window.__onKeepAliveStatus && window.__onKeepAliveStatus(" + JSONObject.quote(keepAliveStatusJson()) + ")")
        }

    private val audioPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            if (granted) startSpeechInternal()
            else callJs("window.__onSpeechError && window.__onSpeechError('未授权麦克风')")
        }

    private val cameraCaptureLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val file = pendingCameraFile
            pendingCameraFile = null
            if (result.resultCode != android.app.Activity.RESULT_OK || file == null || !file.exists()) {
                file?.delete()
                callJs("window.__onPhotoCancelled && window.__onPhotoCancelled()")
                return@registerForActivityResult
            }
            Thread {
                try {
                    val dataUrl = readImageAsDataUrl(Uri.fromFile(file))
                    file.delete()
                    runOnUiThread {
                        callJs("window.__onPhoto && window.__onPhoto(${JSONObject.quote(dataUrl)})")
                    }
                } catch (e: Exception) {
                    file.delete()
                    runOnUiThread {
                        callJs(
                            "window.__onPhotoError && window.__onPhotoError(" +
                                JSONObject.quote(e.message ?: "照片读取失败") + ")"
                        )
                    }
                }
            }.start()
        }

    private val photoPickerLauncher =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val data = result.data
            val uris = mutableListOf<Uri>()
            if (result.resultCode == android.app.Activity.RESULT_OK && data != null) {
                val clip = data.clipData
                if (clip != null) {
                    for (i in 0 until clip.itemCount) uris.add(clip.getItemAt(i).uri)
                }
                data.data?.let { uris.add(it) }
            }
            if (uris.isEmpty()) {
                callJs("window.__onPhotosPickCancelled && window.__onPhotosPickCancelled()")
                return@registerForActivityResult
            }
            Thread {
                try {
                    val arr = JSONArray()
                    uris.forEach { uri ->
                        val dataUrl = readImageAsDataUrl(uri)
                        arr.put(JSONObject().put("dataUrl", dataUrl).put("name", "相册照片"))
                    }
                    runOnUiThread {
                        callJs(
                            "window.__onPhotosPicked && window.__onPhotosPicked(" +
                                JSONObject.quote(arr.toString()) + ")"
                        )
                    }
                } catch (e: Exception) {
                    runOnUiThread {
                        callJs(
                            "window.__onPhotosError && window.__onPhotosError(" +
                                JSONObject.quote(e.message ?: "读取照片失败") + ")"
                        )
                    }
                }
            }.start()
        }

    private val cameraPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            callJs("window.__onCameraPermission && window.__onCameraPermission($granted)")
        }

    private val locationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { grants ->
            if (grants.values.any { it }) {
                fetchLocationNow()
            } else {
                callJs("window.__onLocationError && window.__onLocationError('未授权定位')")
            }
        }

    private val mediaPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
            callJs("window.__onPermissionResult && window.__onPermissionResult($granted)")
        }

    /** 网页 <input type=file> 的选择结果回填 */
    private val fileChooserLauncher: ActivityResultLauncher<Intent> =
        registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
            val callback = pendingFileCallback
            pendingFileCallback = null
            if (callback == null) return@registerForActivityResult
            val data = result.data
            if (result.resultCode == RESULT_OK && data != null) {
                val clip = data.clipData
                val uris = if (clip != null && clip.itemCount > 0) {
                    (0 until clip.itemCount).map { clip.getItemAt(it).uri }
                } else {
                    listOfNotNull(data.data)
                }
                callback.onReceiveValue(uris.toTypedArray())
            } else {
                callback.onReceiveValue(null)
            }
        }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        val dark = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_DARK, false)
        setTheme(
            if (dark) R.style.Theme_Yaoguang_Splash_Dark else R.style.Theme_Yaoguang_Splash
        )

        super.onCreate(savedInstanceState)

        AppIcon.apply(this)
        AppIcon.scheduleNext(this)
        handleShareIntent(intent)
        handleWidgetIntent(intent)
        Thread { runKeepAlive() }.start()
        runCatching { Shizuku.addRequestPermissionResultListener(shizukuPermissionListener) }

        // 启动画面一直留到网页首帧就绪，避免中间出现空白
        val splash = installSplashScreen()
        splash.setKeepOnScreenCondition { !pageReady }
        Handler(Looper.getMainLooper()).postDelayed({ pageReady = true }, 1500)

        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT),
        )
        applyWindowChrome(dark)

        webView = WebView(this).apply {
            setBackgroundColor(chromeColor(dark))
            overScrollMode = WebView.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = true
                allowContentAccess = true
                setAllowUniversalAccessFromFileURLs(true)
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
                // 首帧更快：允许离屏预光栅化
                @Suppress("DEPRECATION")
                offscreenPreRaster = true
            }
            webChromeClient = object : WebChromeClient() {
                override fun onPermissionRequest(request: PermissionRequest?) {
                    runOnUiThread { request?.grant(request.resources) }
                }

                override fun onShowFileChooser(
                    view: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?,
                ): Boolean {
                    pendingFileCallback?.onReceiveValue(null)
                    pendingFileCallback = filePathCallback
                    return try {
                        val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                            addCategory(Intent.CATEGORY_OPENABLE)
                            type = "*/*"
                        }
                        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        fileChooserLauncher.launch(intent)
                        true
                    } catch (e: Exception) {
                        pendingFileCallback = null
                        false
                    }
                }
            }

            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String?) {
                    super.onPageFinished(view, url)
                    // 等这一帧真正画完再收启动画面
                    view.post {
                        pageReady = true
                        callJs("window.__onInsets && window.__onInsets($insetTop, $insetBottom)")
                        pendingShareJson?.let { json ->
                            pendingShareJson = null
                            callJs("window.__onSharedContent && window.__onSharedContent(" + JSONObject.quote(json) + ")")
                        }
                        pendingWidgetAction?.let { action ->
                            pendingWidgetAction = null
                            callJs("window.__onWidgetAction && window.__onWidgetAction(" + JSONObject.quote(action) + ")")
                        }
                    }
                }
            }
            addJavascriptInterface(ThemeBridge(), "Android")
            loadUrl("file:///android_asset/web/index.html")
        }

        // 用一个容器接收系统栏/键盘 inset，避免 WebView 自身吞掉 inset 导致顶栏压住状态栏
        root = FrameLayout(this).apply {
            setBackgroundColor(chromeColor(dark))
            addView(
                webView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    Gravity.CENTER,
                ),
            )
        }

        ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            insetTop = bars.top
            insetBottom = maxOf(bars.bottom, ime.bottom)
            // 顶部不再垫 Padding：让网页背景延伸到状态栏，避免出现一条白色分隔条
            view.setPadding(0, 0, 0, insetBottom)
            if (::webView.isInitialized) {
                webView.post {
                    callJs("window.__onInsets && window.__onInsets($insetTop, $insetBottom)")
                }
            }
            insets
        }

        setContentView(root)

        // 返回键交给网页：设置页等由 history.popstate 处理
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (::webView.isInitialized && webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleShareIntent(intent)
        handleWidgetIntent(intent)
        Thread { runKeepAlive() }.start()
    }

    override fun onResume() {
        super.onResume()
        isForeground = true
        ReplyNotifier.cancel(this)
        if (::webView.isInitialized) {
            runCatching { webView.resumeTimers() }
        }
        callJs("window.__onAppResume && window.__onAppResume()")
    }

    override fun onPause() {
        isForeground = false
        super.onPause()
    }

    override fun onDestroy() {
        ReplyNotifier.cancel(this)
        streamCall?.cancel()
        runCatching { Shizuku.removeRequestPermissionResultListener(shizukuPermissionListener) }
        runCatching { speechRecognizer?.destroy() }
        speechRecognizer = null
        keepAliveCount = 0
        KeepAliveService.stop(this)
        tts?.stop()
        tts?.shutdown()
        tts = null
        if (::webView.isInitialized) {
            webView.destroy()
        }
        super.onDestroy()
    }

    @Suppress("DEPRECATION")
    private fun applyWindowChrome(dark: Boolean) {
        val color = chromeColor(dark)
        window.setBackgroundDrawable(ColorDrawable(color))
        // 直接给系统栏上色：不依赖窗口背景透出，浅色系统主题下也不会露出白条
        // 状态栏保持透明，由网页背景透上来；导航栏垫在 root 的 padding 上
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = color
        window.decorView.setBackgroundColor(color)
        if (::root.isInitialized) {
            root.setBackgroundColor(color)
        }
        ViewCompat.getWindowInsetsController(window.decorView)?.apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    private fun chromeColor(dark: Boolean): Int =
        Color.parseColor(if (dark) "#151517" else "#FFFFFF")

    /** 网页需要的能力都从这里走：主题、外链、剪贴板 */
    inner class ThemeBridge {
        /** 原生 SSE：JS 传 { url, auth, body }，逐块回推 data: 行 */
        @JavascriptInterface
        fun streamChat(payload: String) {
            streamCall?.cancel()
            acquireKeepAlive()
            val json = JSONObject(payload)
            val url = json.getString("url")
            val auth = json.optString("auth")
            val privateMode = json.optBoolean("private", false)
            val bodyText = injectCorePrompt(json.getString("body"), privateMode)

            val request = Request.Builder()
                .url(url)
                .header("Authorization", auth)
                .header("Accept", "text/event-stream")
                .header("Content-Type", "application/json")
                .post(bodyText.toRequestBody("application/json; charset=utf-8".toMediaType()))
                .build()

            val call = streamClient.newCall(request)
            streamCall = call

            Thread {
                var pending = StringBuilder()
                var preview = StringBuilder()
                var lastFlush = SystemClock.elapsedRealtime()

                fun flush(force: Boolean) {
                    val now = SystemClock.elapsedRealtime()
                    if (pending.isEmpty()) return
                    if (!force && now - lastFlush < 60 && pending.length < 8192) return
                    val text = pending.toString()
                    pending = StringBuilder()
                    lastFlush = now
                    webView.post {
                        callJs("window.__onStreamChunk && window.__onStreamChunk(${JSONObject.quote(text)})")
                    }
                }

                try {
                    call.execute().use { response ->
                        val rb = response.body
                        if (!response.isSuccessful || rb == null) {
                            val detail = rb?.string().orEmpty().take(400)
                            postStreamError("HTTP ${response.code} ${response.message} $detail".trim())
                            return@use
                        }
                        val source = rb.source()
                        while (true) {
                            val line = source.readUtf8Line() ?: break
                            if (!line.startsWith("data:")) continue
                            val data = line.removePrefix("data:").trim()
                            pending.append(data).append('\n')
                            if (preview.length < 60 && data != "[DONE]") {
                                runCatching {
                                    val obj = JSONObject(data)
                                    val delta = obj.optJSONArray("choices")
                                        ?.optJSONObject(0)
                                        ?.optJSONObject("delta")
                                    val chunk = delta?.optString("content").orEmpty()
                                    if (chunk.isNotEmpty()) preview.append(chunk)
                                }
                            }
                            flush(false)
                        }
                        flush(true)
                        webView.post { callJs("window.__onStreamDone && window.__onStreamDone()") }
                    }
                } catch (e: Exception) {
                    postStreamError(if (call.isCanceled()) "aborted" else (e.message ?: "网络错误"))
                } finally {
                    if (streamCall === call) streamCall = null
                    releaseKeepAlive()
                    if (!isForeground) {
                        ReplyNotifier.show(this@MainActivity, preview.toString())
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun stopStream() {
            streamCall?.cancel()
            streamCall = null
        }

        @JavascriptInterface
        fun hasAllFilesAccess(): Boolean = checkAllFilesAccess()

        @JavascriptInterface
        fun requestAllFilesAccess() {
            runOnUiThread {
                if (Build.VERSION.SDK_INT >= 30) {
                    try {
                        startActivity(
                            Intent(
                                Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                                Uri.parse("package:$packageName"),
                            )
                        )
                    } catch (e: Exception) {
                        runCatching { startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION)) }
                    }
                } else {
                    mediaPermissionLauncher.launch(Manifest.permission.READ_EXTERNAL_STORAGE)
                }
            }
        }

        @JavascriptInterface
        fun workspacePath(): String = workspaceDir().absolutePath

        /** 图库分页：offset / limit */
        @JavascriptInterface
        fun listImages(offset: Int, limit: Int) {
            Thread {
                try {
                    val items = queryImages(offset, limit)
                    val result = JSONObject()
                        .put("items", items)
                        .put("hasMore", items.length() >= limit)
                    webView.post {
                        callJs(
                            "window.__onImagesPage && window.__onImagesPage($offset," +
                                JSONObject.quote(result.toString()) + ")"
                        )
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onImagesPage && window.__onImagesPage($offset," +
                                JSONObject.quote("{\"items\":[],\"hasMore\":false}") + ")"
                        )
                    }
                }
            }.start()
        }

        /** 浏览目录（空路径 = 工作区） */
        @JavascriptInterface
        fun listDir(path: String) {
            Thread {
                try {
                    val dir = if (path.isBlank()) workspaceDir() else File(path)
                    val result = JSONObject()
                        .put("path", dir.absolutePath)
                        .put("parent", dir.parent ?: "")
                        .put("workspace", workspaceDir().absolutePath)
                        .put("hasAccess", checkAllFilesAccess())
                    val items = JSONArray()
                    runCatching {
                        dir.listFiles()
                            ?.sortedWith(compareBy({ !it.isDirectory }, { it.name.lowercase() }))
                            ?.take(400)
                            ?.forEach { items.put(fileEntry(it)) }
                    }
                    result.put("items", items)
                    webView.post {
                        callJs(
                            "window.__onDirList && window.__onDirList(" +
                                JSONObject.quote(result.toString()) + ")"
                        )
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onDirList && window.__onDirList(" +
                                JSONObject.quote("{\"path\":\"\",\"items\":[]}") + ")"
                        )
                    }
                }
            }.start()
        }

        /** 导入官方导出的聊天记录 ZIP（export_format_version = 3），分块回传 */
        @JavascriptInterface
        fun importHistory(path: String) {
            Thread {
                try {
                    val rawPath = if (path.startsWith("file://")) Uri.parse(path).path ?: path else path
                    val file = File(rawPath)
                    if (!file.exists()) throw IllegalStateException("文件不存在：$rawPath")

                    val sessions = JSONArray()
                    ZipFile(file).use { zip ->
                        val manifestEntry = zip.entries().asSequence()
                            .firstOrNull { it.name == "manifest.json" || it.name.endsWith("/manifest.json") }
                            ?: throw IllegalStateException("不是官方导出包：缺少 manifest.json")
                        val manifest = JSONObject(
                            zip.getInputStream(manifestEntry).bufferedReader().readText()
                        )
                        val version = manifest.optInt("export_format_version", 0)
                        if (version != 3) {
                            throw IllegalStateException("不支持的导出格式版本：$version（需要 3）")
                        }

                        val entries = zip.entries().asSequence()
                            .filter {
                                it.name.startsWith("chat_sessions/") &&
                                    it.name.endsWith(".json") &&
                                    !it.name.contains("_files/")
                            }
                            .toList()

                        entries.forEach { entry ->
                            runCatching {
                                val text = zip.getInputStream(entry).bufferedReader().readText()
                                convertArchiveSession(JSONObject(text))?.let { sessions.put(it) }
                            }
                        }
                    }

                    if (sessions.length() == 0) throw IllegalStateException("没有可导入的会话")
                    sendImportPayload(sessions)
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onImportError && window.__onImportError(" +
                                JSONObject.quote(e.message ?: "导入失败") + ")"
                        )
                    }
                }
            }.start()
        }

        /** 从公开分享链接导入单个对话 */
        @JavascriptInterface
        fun importShare(input: String) {
            Thread {
                try {
                    val shareId = parseShareId(input)
                    val url = "https://chat.deepseek.com/api/v0/share/content?share_id=" +
                        java.net.URLEncoder.encode(shareId, "UTF-8")
                    val request = Request.Builder()
                        .url(url)
                        .header("Accept", "application/json")
                        .header(
                            "User-Agent",
                            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
                                "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
                        )
                        .get()
                        .build()

                    streamClient.newCall(request).execute().use { response ->
                        val body = response.body?.string().orEmpty()
                        if (!response.isSuccessful) {
                            throw IllegalStateException(
                                if (response.code == 429) "请求过于频繁（429），稍后再试"
                                else "分享接口返回 HTTP ${response.code}"
                            )
                        }
                        val session = convertSharePayload(JSONObject(body))
                        val sessions = JSONArray().put(session)
                        sendImportPayload(sessions)
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onImportError && window.__onImportError(" +
                                JSONObject.quote(e.message ?: "导入失败") + ")"
                        )
                    }
                }
            }.start()
        }

        /** 读取工作区/存储里的文本文件（导入提示词用） */
        @JavascriptInterface
        fun requestCameraPermission() {
            runOnUiThread {
                if (ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.CAMERA
                    ) == PackageManager.PERMISSION_GRANTED
                ) {
                    callJs("window.__onCameraPermission && window.__onCameraPermission(true)")
                } else {
                    cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
                }
            }
        }

        @JavascriptInterface
        fun setTextZoom(percent: Int) {
            runOnUiThread {
                webView.settings.textZoom = percent.coerceIn(60, 200)
            }
        }

        @JavascriptInterface
        fun startSpeech() {
            runOnUiThread {
                if (ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                ) {
                    startSpeechInternal()
                } else {
                    audioPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                }
            }
        }

        @JavascriptInterface
        fun stopSpeech() {
            runOnUiThread {
                runCatching { speechRecognizer?.stopListening() }
                callJs("window.__onSpeechEnd && window.__onSpeechEnd()")
            }
        }

        /** 系统相册选择器：支持多选，不再使用内置图片网格 */
        @JavascriptInterface
        fun pickPhotosSystem() {
            runOnUiThread {
                try {
                    val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        Intent(MediaStore.ACTION_PICK_IMAGES).apply {
                            type = "image/*"
                            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                            putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, 100)
                        }
                    } else {
                        Intent(Intent.ACTION_GET_CONTENT).apply {
                            type = "image/*"
                            addCategory(Intent.CATEGORY_OPENABLE)
                            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        }
                    }
                    photoPickerLauncher.launch(intent)
                } catch (e: Exception) {
                    callJs(
                        "window.__onPhotosError && window.__onPhotosError(" +
                            JSONObject.quote(e.message ?: "无法打开系统相册") + ")"
                    )
                }
            }
        }

        @JavascriptInterface
        fun pickPhotoSystem() {
            runOnUiThread {
                try {
                    pickImageLauncher.launch("image/*")
                } catch (e: Exception) {
                    callJs(
                        "window.__onImagePickError && window.__onImagePickError(" +
                            JSONObject.quote(e.message ?: "无法打开系统相册") + ")"
                    )
                }
            }
        }

        @JavascriptInterface
        fun takePhoto() {
            runOnUiThread {
                try {
                    val dir = File(cacheDir, "camera").apply { mkdirs() }
                    val file = File(dir, "photo_${System.currentTimeMillis()}.jpg")
                    pendingCameraFile = file
                    val authority = packageName + ".fileprovider"
                    val uri = FileProvider.getUriForFile(this@MainActivity, authority, file)
                    val intent = Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                        putExtra(MediaStore.EXTRA_OUTPUT, uri)
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                    }
                    cameraCaptureLauncher.launch(intent)
                } catch (e: Exception) {
                    callJs(
                        "window.__onPhotoError && window.__onPhotoError(" +
                            JSONObject.quote(e.message ?: "无法打开相机") + ")"
                    )
                }
            }
        }

        @JavascriptInterface
        fun getLocation() {
            runOnUiThread {
                val fine = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_FINE_LOCATION
                ) == PackageManager.PERMISSION_GRANTED
                val coarse = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                ) == PackageManager.PERMISSION_GRANTED
                if (fine || coarse) {
                    fetchLocationNow()
                } else {
                    locationPermissionLauncher.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        )
                    )
                }
            }
        }

        @JavascriptInterface
        fun speak(text: String) {
            runOnUiThread {
                if (text.isBlank()) return@runOnUiThread
                if (!ensureTts()) {
                    pendingSpeech = text
                } else {
                    speakText(text)
                }
            }
        }

        @JavascriptInterface
        fun stopSpeak() {
            runOnUiThread {
                pendingSpeech = null
                tts?.stop()
                callJs("window.__onSpeakDone && window.__onSpeakDone()")
            }
        }

        @JavascriptInterface
        fun networkInfo(): String {
            return try {
                val manager = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
                val network = manager.activeNetwork
                val caps = if (network != null) manager.getNetworkCapabilities(network) else null

                val type = when {
                    caps == null -> "离线"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "移动网络"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "以太网"
                    caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
                    else -> "其它"
                }
                val validated = caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
                val metered = manager.isActiveNetworkMetered

                var ip = ""
                runCatching {
                    NetworkInterface.getNetworkInterfaces().toList().forEach { nic ->
                        if (ip.isNotEmpty() || nic.isLoopback || !nic.isUp) return@forEach
                        nic.inetAddresses.toList().forEach { address ->
                            if (ip.isEmpty() && address is Inet4Address && !address.isLoopbackAddress) {
                                ip = address.hostAddress ?: ""
                            }
                        }
                    }
                }

                JSONObject()
                    .put("type", type)
                    .put("connected", caps != null)
                    .put("validated", validated)
                    .put("metered", metered)
                    .put("ip", ip)
                    .toString()
            } catch (e: Exception) {
                JSONObject().put("type", "未知").put("connected", false).put("ip", "").toString()
            }
        }

        @JavascriptInterface
        fun readTextFile(path: String) {
            Thread {
                try {
                    val raw = if (path.startsWith("file://")) Uri.parse(path).path ?: path else path
                    val file = File(raw)
                    if (!file.exists()) throw IllegalStateException("文件不存在")
                    if (file.length() > 512 * 1024) throw IllegalStateException("文件超过 512 KB")
                    val text = file.readText()
                    webView.post {
                        callJs("window.__onTextFile && window.__onTextFile(${JSONObject.quote(text)}, ${JSONObject.quote(path)})")
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onTextFileError && window.__onTextFileError(" +
                                JSONObject.quote(e.message ?: "读取失败") + ")"
                        )
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun isOnboarded(): Boolean = lockPrefs().getBoolean("onboarded", false)

        @JavascriptInterface
        fun setOnboarded() {
            lockPrefs().edit().putBoolean("onboarded", true).apply()
        }

        @JavascriptInterface
        fun finishApp() {
            runOnUiThread { finish() }
        }

        @JavascriptInterface
        fun permissionStatus(): String {
            fun granted(permission: String): Boolean = ContextCompat.checkSelfPermission(
                this@MainActivity,
                permission
            ) == PackageManager.PERMISSION_GRANTED

            val files = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Environment.isExternalStorageManager()
            } else {
                granted(Manifest.permission.WRITE_EXTERNAL_STORAGE)
            }

            val photos = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                granted(Manifest.permission.READ_MEDIA_IMAGES)
            } else {
                granted(Manifest.permission.READ_EXTERNAL_STORAGE)
            }

            val payload = JSONObject()
                .put("network", true)
                .put("camera", granted(Manifest.permission.CAMERA))
                .put("microphone", granted(Manifest.permission.RECORD_AUDIO))
                .put("location", granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION))
                .put("photos", photos)
                .put("files", files)
                .put(
                    "notifications",
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
                        granted(Manifest.permission.POST_NOTIFICATIONS)
                    else true
                )
            return payload.toString()
        }

        @JavascriptInterface
        fun requestPermission(name: String) {
            runOnUiThread {
                when (name) {
                    "files", "storage" -> requestAllFilesAccess()
                    "photos" -> {
                        val permission = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            Manifest.permission.READ_MEDIA_IMAGES
                        } else {
                            Manifest.permission.READ_EXTERNAL_STORAGE
                        }
                        onboardingPermissionLauncher.launch(arrayOf(permission))
                    }
                    "camera" -> onboardingPermissionLauncher.launch(arrayOf(Manifest.permission.CAMERA))
                    "microphone" -> onboardingPermissionLauncher.launch(arrayOf(Manifest.permission.RECORD_AUDIO))
                    "location" -> onboardingPermissionLauncher.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        )
                    )
                    "notifications" -> {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            onboardingPermissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
                        }
                    }
                }
            }
        }

        @JavascriptInterface
        fun hasAppLockPin(): Boolean = lockPrefs().contains("lock_pin")

        @JavascriptInterface
        fun setAppLockPin(pin: String): Boolean {
            if (!Regex("^\\d{4,8}$").matches(pin)) return false
            lockPrefs().edit().putString("lock_pin", pinHash(pin)).apply()
            return true
        }

        @JavascriptInterface
        fun clearAppLockPin() {
            lockPrefs().edit().remove("lock_pin").apply()
        }

        @JavascriptInterface
        fun verifyAppLockPin(pin: String): Boolean {
            val saved = lockPrefs().getString("lock_pin", null) ?: return false
            return saved == pinHash(pin)
        }

        @JavascriptInterface
        fun exportBackup(json: String) {
            Thread {
                try {
                    val name = "yaoguang-backup-" + System.currentTimeMillis() + ".json"
                    var dir = File(
                        Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS),
                        "神羽瑶光"
                    )
                    if (!dir.exists()) dir.mkdirs()
                    if (!dir.canWrite()) {
                        dir = File(getExternalFilesDir(null), "backup")
                        if (!dir.exists()) dir.mkdirs()
                    }
                    val target = File(dir, name)
                    target.writeText(json)
                    webView.post {
                        callJs(
                            "window.__onBackupExported && window.__onBackupExported(" +
                                JSONObject.quote(target.absolutePath) + ")"
                        )
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onBackupError && window.__onBackupError(" +
                                JSONObject.quote(e.message ?: "导出失败") + ")"
                        )
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun readBackupFile(path: String) {
            Thread {
                try {
                    val raw = if (path.startsWith("file://")) Uri.parse(path).path ?: path else path
                    val file = File(raw)
                    if (!file.exists()) throw IllegalStateException("备份文件不存在")
                    if (file.length() > 50L * 1024 * 1024) throw IllegalStateException("备份文件超过 50MB")
                    val text = file.readText()
                    webView.post {
                        callJs(
                            "window.__onBackupText && window.__onBackupText(" +
                                JSONObject.quote(text) + ")"
                        )
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onBackupError && window.__onBackupError(" +
                                JSONObject.quote(e.message ?: "读取备份失败") + ")"
                        )
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun setDisguise(mode: String) {
            val safe = when (mode) {
                "calculator", "browser", "video" -> mode
                else -> "normal"
            }
            getSharedPreferences(AppIcon.PREFS, MODE_PRIVATE)
                .edit()
                .putString(AppIcon.KEY_DISGUISE, safe)
                .apply()
            runOnUiThread {
                AppIcon.apply(this@MainActivity)
                callJs("window.__onDisguiseApplied && window.__onDisguiseApplied(" + JSONObject.quote(safe) + ")")
            }
        }

        @JavascriptInterface
        fun shellStatus(): String = shellStatusJson()

        @JavascriptInterface
        fun requestShizuku() {
            runOnUiThread {
                try {
                    if (!Shizuku.pingBinder()) {
                        callJs("window.__onShizukuError && window.__onShizukuError('Shizuku 没有运行，请先启动 Shizuku')")
                        return@runOnUiThread
                    }
                    if (Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED) {
                        callJs("window.__onShizukuResult && window.__onShizukuResult(true)")
                    } else {
                        Shizuku.requestPermission(SHIZUKU_REQUEST_CODE)
                    }
                } catch (e: Exception) {
                    callJs(
                        "window.__onShizukuError && window.__onShizukuError(" +
                            JSONObject.quote(e.message ?: "申请 Shizuku 权限失败") + ")"
                    )
                }
            }
        }

        @JavascriptInterface
        fun runShell(requestId: String, command: String, mode: String) {
            Thread {
                val payload = JSONObject()
                    .put("id", requestId)
                    .put("command", command)
                try {
                    if (command.isBlank()) throw IllegalStateException("命令为空")
                    if (command.length > 4000) throw IllegalStateException("命令过长")

                    val rootAvailable = detectSu() != null
                    val useRoot = mode == "root" || (mode != "shizuku" && rootAvailable)
                    val process: Process
                    val merged: Boolean

                    if (useRoot) {
                        val su = detectSu() ?: throw IllegalStateException("没有可用的 su")
                        process = ProcessBuilder(su, "-c", command)
                            .redirectErrorStream(true)
                            .start()
                        merged = true
                    } else {
                        if (!Shizuku.pingBinder()) throw IllegalStateException("Shizuku 没有运行")
                        if (Shizuku.checkSelfPermission() != PackageManager.PERMISSION_GRANTED) {
                            throw IllegalStateException("还没有授予 Shizuku 权限")
                        }
                        process = Shizuku.newProcess(arrayOf("sh", "-c", command), null, null)
                        merged = false
                    }

                    val builder = StringBuilder()
                    val readerThread = if (!merged) {
                        Thread {
                            runCatching {
                                process.errorStream.bufferedReader().use { reader ->
                                    builder.append(reader.readText())
                                }
                            }
                        }.apply { start() }
                    } else null

                    process.inputStream.bufferedReader().use { reader ->
                        builder.append(reader.readText())
                    }
                    readerThread?.join(2000)

                    val finished = process.waitFor(30, TimeUnit.SECONDS)
                    if (!finished) {
                        process.destroyForcibly()
                        throw IllegalStateException("命令超时（30 秒），已强制结束")
                    }

                    val output = builder.toString()
                    payload.put("ok", process.exitValue() == 0)
                        .put("exitCode", process.exitValue())
                        .put("mode", if (useRoot) "root" else "shizuku")
                        .put("output", if (output.length > 20000) output.take(20000) + "\n…（输出已截断）" else output)
                } catch (e: Exception) {
                    payload.put("ok", false)
                        .put("exitCode", -1)
                        .put("mode", "none")
                        .put("error", e.message ?: "执行失败")
                        .put("output", "")
                }
                webView.post {
                    callJs(
                        "window.__onShellResult && window.__onShellResult(" +
                            JSONObject.quote(requestId) + "," + JSONObject.quote(payload.toString()) + ")"
                    )
                }
            }.start()
        }

        @JavascriptInterface
        fun saveFontFile(path: String) {
            Thread {
                try {
                    val raw = if (path.startsWith("file://")) Uri.parse(path).path ?: path else path
                    val source = File(raw)
                    if (!source.exists()) throw IllegalStateException("字体文件不存在")
                    if (source.length() > 30L * 1024 * 1024) throw IllegalStateException("字体超过 30 MB")
                    val dir = File(filesDir, "fonts")
                    if (!dir.exists()) dir.mkdirs()
                    val extension = source.extension.lowercase().ifBlank { "ttf" }
                    val dest = File(dir, "custom.$extension")
                    source.copyTo(dest, overwrite = true)
                    val payload = JSONObject()
                        .put("url", "file://" + dest.absolutePath)
                        .put("name", source.name)
                    webView.post {
                        callJs(
                            "window.__onFontImported && window.__onFontImported(" +
                                JSONObject.quote(payload.toString()) + ")"
                        )
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onFontError && window.__onFontError(" +
                                JSONObject.quote(e.message ?: "字体导入失败") + ")"
                        )
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun clearFontFile() {
            Thread {
                runCatching { File(filesDir, "fonts").deleteRecursively() }
                webView.post { callJs("window.__onFontCleared && window.__onFontCleared()") }
            }.start()
        }

        /** 读取角色卡：.json 直接读，.png 读内嵌 chara 文本块 */
        @JavascriptInterface
        fun readCardFile(path: String) {
            Thread {
                try {
                    val raw = if (path.startsWith("file://")) Uri.parse(path).path ?: path else path
                    val file = File(raw)
                    if (!file.exists()) throw IllegalStateException("文件不存在")
                    if (file.length() > 20L * 1024 * 1024) throw IllegalStateException("角色卡文件超过 20 MB")
                    val json = if (file.extension.lowercase() == "png") {
                        extractPngCardJson(file.readBytes())
                    } else {
                        file.readText()
                    }
                    if (json.isBlank()) throw IllegalStateException("没有找到角色卡数据")
                    webView.post {
                        callJs(
                            "window.__onCardFile && window.__onCardFile(" +
                                JSONObject.quote(file.name) + "," + JSONObject.quote(json) + ")"
                        )
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onCardError && window.__onCardError(" +
                                JSONObject.quote(e.message ?: "读取角色卡失败") + ")"
                        )
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun hasMediaPermission(): Boolean {
            return ContextCompat.checkSelfPermission(
                this@MainActivity,
                requiredMediaPermission(),
            ) == PackageManager.PERMISSION_GRANTED
        }

        @JavascriptInterface
        fun requestMediaPermission() {
            runOnUiThread { mediaPermissionLauncher.launch(requiredMediaPermission()) }
        }

        /** 列出本机图片 / 文档（内置选择器用，不走 SAF） */
        @JavascriptInterface
        fun listMedia(kind: String) {
            Thread {
                try {
                    val items = if (kind == "image") queryImages(0, 60) else queryDocuments(60)
                    webView.post {
                        callJs(
                            "window.__onMediaList && window.__onMediaList(" +
                                JSONObject.quote(kind) + "," + JSONObject.quote(items.toString()) + ")"
                        )
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onMediaList && window.__onMediaList(" +
                                JSONObject.quote(kind) + "," + JSONObject.quote("[]") + ")"
                        )
                    }
                }
            }.start()
        }

        /** 把选中的图片压缩成 dataURL 回传 */
        @JavascriptInterface
        fun pickImages(payload: String) {
            Thread {
                try {
                    val input = JSONArray(payload)
                    val result = JSONArray()
                    for (i in 0 until input.length()) {
                        val item = input.optJSONObject(i) ?: continue
                        val uri = Uri.parse(item.optString("uri"))
                        val name = item.optString("name", "image")
                        val dataUrl = readImageAsDataUrl(uri)
                        result.put(JSONObject().put("name", name).put("dataUrl", dataUrl))
                    }
                    webView.post {
                        callJs(
                            "window.__onImagesPicked && window.__onImagesPicked(" +
                                JSONObject.quote(result.toString()) + ")"
                        )
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onPickerError && window.__onPickerError(" +
                                JSONObject.quote(e.message ?: "读取图片失败") + ")"
                        )
                    }
                }
            }.start()
        }

        /** 直接以流式 multipart 上传本机 Uri（文档不经过 base64，避免大字符串） */
        @JavascriptInterface
        fun uploadFileUri(payload: String) {
            acquireKeepAlive()
            val json = JSONObject(payload)
            val callbackId = json.getString("callbackId")
            val url = json.getString("url")
            val auth = json.optString("auth")
            val filename = json.optString("filename", "file")
            val mime = json.optString("mime", "application/octet-stream")
            val purpose = json.optString("purpose", "user_data")
            val uriString = json.getString("uri")
            val size = json.optLong("size", -1L)

            Thread {
                try {
                    val fileBody = object : RequestBody() {
                        override fun contentType() = mime.toMediaTypeOrNull()
                        override fun contentLength(): Long = if (size > 0) size else -1L
                        override fun writeTo(sink: BufferedSink) {
                            val input = openStream(uriString)
                                ?: throw IllegalStateException("无法读取文件")
                            input.use { sink.writeAll(it.source()) }
                        }
                    }
                    val body = MultipartBody.Builder()
                        .setType(MultipartBody.FORM)
                        .addFormDataPart("purpose", purpose)
                        .addFormDataPart("file", filename, fileBody)
                        .build()
                    val request = Request.Builder()
                        .url(url)
                        .header("Authorization", auth)
                        .post(body)
                        .build()
                    streamClient.newCall(request).execute().use { response ->
                        val text = response.body?.string().orEmpty()
                        if (!response.isSuccessful) {
                            postFileError(callbackId, "HTTP ${response.code} ${text.take(300)}".trim())
                        } else {
                            val id = JSONObject(text).optString("id")
                            if (id.isBlank()) postFileError(callbackId, "上传响应缺少 file id")
                            else postFileUploaded(callbackId, id)
                        }
                    }
                } catch (e: Exception) {
                    postFileError(callbackId, e.message ?: "上传失败")
                } finally {
                    releaseKeepAlive()
                }
            }.start()
        }

        /** 上传文件到 DeepSeek Files API，返回 file_id */
        @JavascriptInterface
        fun uploadFile(payload: String) {
            acquireKeepAlive()
            val json = JSONObject(payload)
            val callbackId = json.getString("callbackId")
            val url = json.getString("url")
            val auth = json.optString("auth")
            val filename = json.optString("filename", "file")
            val mime = json.optString("mime", "application/octet-stream")
            val purpose = json.optString("purpose", "user_data")
            val base64 = json.getString("data")

            Thread {
                try {
                    val bytes = Base64.decode(base64, Base64.DEFAULT)
                    val body = MultipartBody.Builder()
                        .setType(MultipartBody.FORM)
                        .addFormDataPart("purpose", purpose)
                        .addFormDataPart("file", filename, bytes.toRequestBody(mime.toMediaType()))
                        .build()
                    val request = Request.Builder()
                        .url(url)
                        .header("Authorization", auth)
                        .post(body)
                        .build()

                    streamClient.newCall(request).execute().use { response ->
                        val text = response.body?.string().orEmpty()
                        if (!response.isSuccessful) {
                            postFileError(callbackId, "HTTP ${response.code} ${text.take(300)}".trim())
                        } else {
                            val id = JSONObject(text).optString("id")
                            if (id.isBlank()) postFileError(callbackId, "上传响应缺少 file id")
                            else postFileUploaded(callbackId, id)
                        }
                    }
                } catch (e: Exception) {
                    postFileError(callbackId, e.message ?: "上传失败")
                } finally {
                    releaseKeepAlive()
                }
            }.start()
        }

        @JavascriptInterface
        fun pickImage() {
            runOnUiThread {
                try {
                    pickImageLauncher.launch("image/*")
                } catch (e: Exception) {
                    callJs("window.__onImagePickError && window.__onImagePickError('无法打开相册')")
                }
            }
        }

        @JavascriptInterface
        fun openUrl(url: String) {
            runOnUiThread {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                } catch (_: Exception) {
                    // 没有可处理该链接的应用，忽略
                }
            }
        }

        @JavascriptInterface
        fun copyText(text: String) {
            runOnUiThread {
                val manager = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                manager.setPrimaryClip(ClipData.newPlainText("神羽·瑶光", text))
            }
        }

        @JavascriptInterface
        fun keepAliveStatus(): String = keepAliveStatusJson()

        @JavascriptInterface
        fun tryKeepAlive(): String = runKeepAlive().toString()

        private fun apiKeyCipher(): SecretKey {
            val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
            (keyStore.getKey("yaoguang_api_key", null) as? SecretKey)?.let { return it }
            val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
            generator.init(
                KeyGenParameterSpec.Builder(
                    "yaoguang_api_key",
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
                )
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setUserAuthenticationRequired(false)
                    .build()
            )
            return generator.generateKey()
        }

        @JavascriptInterface
        fun saveApiKey(key: String) {
            try {
                val prefs = getSharedPreferences("yaoguang_chrome", Context.MODE_PRIVATE)
                val trimmed = key.trim()
                if (trimmed.isEmpty()) {
                    prefs.edit().remove("api_key_enc").apply()
                    return
                }
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.ENCRYPT_MODE, apiKeyCipher())
                val encrypted = cipher.doFinal(trimmed.toByteArray(Charsets.UTF_8))
                val packed = ByteArray(cipher.iv.size + encrypted.size)
                System.arraycopy(cipher.iv, 0, packed, 0, cipher.iv.size)
                System.arraycopy(encrypted, 0, packed, cipher.iv.size, encrypted.size)
                prefs.edit()
                    .putString("api_key_enc", Base64.encodeToString(packed, Base64.NO_WRAP))
                    .apply()
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun loadApiKey(): String {
            return try {
                val prefs = getSharedPreferences("yaoguang_chrome", Context.MODE_PRIVATE)
                val packed = prefs.getString("api_key_enc", "").orEmpty()
                if (packed.isEmpty()) return ""
                val bytes = Base64.decode(packed, Base64.NO_WRAP)
                if (bytes.size < 13) return ""
                val iv = bytes.copyOfRange(0, 12)
                val encrypted = bytes.copyOfRange(12, bytes.size)
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.DECRYPT_MODE, apiKeyCipher(), GCMParameterSpec(128, iv))
                String(cipher.doFinal(encrypted), Charsets.UTF_8)
            } catch (e: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun saveImageData(dataUrl: String): String {
            return try {
                val comma = dataUrl.indexOf(',')
                if (comma < 0) return ""
                val header = dataUrl.substring(0, comma)
                val bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT)
                val ext = when {
                    header.contains("image/png") -> "png"
                    header.contains("image/webp") -> "webp"
                    else -> "jpg"
                }
                val dir = File(filesDir, "images").apply { mkdirs() }
                val file = File(dir, "img_" + System.currentTimeMillis() + "_" + (bytes.size % 100000) + "." + ext)
                file.writeBytes(bytes)
                file.absolutePath
            } catch (e: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun readImageData(path: String): String {
            return try {
                val clean = path.removePrefix("file://")
                val file = File(clean)
                if (!file.exists()) return ""
                val mime = when (file.extension.lowercase()) {
                    "png" -> "image/png"
                    "webp" -> "image/webp"
                    else -> "image/jpeg"
                }
                "data:" + mime + ";base64," + Base64.encodeToString(file.readBytes(), Base64.NO_WRAP)
            } catch (e: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun deleteImageData(path: String) {
            try { File(path.removePrefix("file://")).delete() } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun saveLocalBackup(json: String) {
            try {
                getSharedPreferences("yaoguang_chrome", Context.MODE_PRIVATE)
                    .edit()
                    .putString("local_backup", json)
                    .apply()
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun loadLocalBackup(): String {
            return try {
                getSharedPreferences("yaoguang_chrome", Context.MODE_PRIVATE)
                    .getString("local_backup", "").orEmpty()
            } catch (e: Exception) {
                ""
            }
        }

        @JavascriptInterface
        fun hasBiometric(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
            return try {
                val manager = getSystemService(BiometricManager::class.java)
                manager != null &&
                    manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) ==
                    BiometricManager.BIOMETRIC_SUCCESS
            } catch (e: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun authenticateBiometric() {
            runOnUiThread {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                    callJs("window.__onBiometricResult && window.__onBiometricResult(false)")
                    return@runOnUiThread
                }
                try {
                    val executor = ContextCompat.getMainExecutor(this@MainActivity)
                    val prompt = BiometricPrompt.Builder(this@MainActivity)
                        .setTitle("解锁星月命途")
                        .setSubtitle("使用指纹或面容解锁")
                        .setNegativeButton("使用密码", executor) { _, _ ->
                            callJs("window.__onBiometricResult && window.__onBiometricResult(false)")
                        }
                        .build()
                    prompt.authenticate(
                        CancellationSignal(),
                        executor,
                        object : BiometricPrompt.AuthenticationCallback() {
                            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult?) {
                                callJs("window.__onBiometricResult && window.__onBiometricResult(true)")
                            }

                            override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) {
                                callJs("window.__onBiometricResult && window.__onBiometricResult(false)")
                            }
                        }
                    )
                } catch (e: Exception) {
                    callJs("window.__onBiometricResult && window.__onBiometricResult(false)")
                }
            }
        }

        @JavascriptInterface
        fun requestBatteryExemption() {
            runOnUiThread {
                try {
                    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                    if (pm.isIgnoringBatteryOptimizations(packageName)) {
                        callJs("window.__onKeepAliveStatus && window.__onKeepAliveStatus(" + JSONObject.quote(keepAliveStatusJson()) + ")")
                        return@runOnUiThread
                    }
                    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                        data = Uri.parse("package:" + packageName)
                    }
                    batteryOptimizationLauncher.launch(intent)
                } catch (e: Exception) {
                    try {
                        startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                    } catch (_: Exception) {
                        callJs("window.__onKeepAliveError && window.__onKeepAliveError('无法打开电池优化设置')")
                    }
                }
            }
        }

        @JavascriptInterface
        fun checkUpdate(currentVersion: String) {
            Thread {
                try {
                    val request = Request.Builder()
                        .url("https://api.github.com/repos/siyan99977-dotcom/yaoguang/releases/latest")
                        .header("User-Agent", "yaoguang-updater")
                        .header("Accept", "application/vnd.github+json")
                        .get()
                        .build()
                    val client = streamClient.newBuilder()
                        .connectTimeout(15, TimeUnit.SECONDS)
                        .readTimeout(20, TimeUnit.SECONDS)
                        .build()
                    client.newCall(request).execute().use { response ->
                        val text = response.body?.string().orEmpty()
                        if (response.isSuccessful) {
                            webView.post {
                                callJs("window.__onUpdateInfo && window.__onUpdateInfo(" + JSONObject.quote(text) + ")")
                            }
                        } else {
                            webView.post {
                                callJs(
                                    "window.__onUpdateError && window.__onUpdateError(" +
                                        JSONObject.quote("HTTP " + response.code) + ")"
                                )
                            }
                        }
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onUpdateError && window.__onUpdateError(" +
                                JSONObject.quote(e.message ?: "检查更新失败") + ")"
                        )
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun fetchBalance(baseUrl: String, apiKey: String) {
            Thread {
                try {
                    val url = baseUrl.trim().trimEnd('/') + "/user/balance"
                    val request = Request.Builder()
                        .url(url)
                        .header("Authorization", "Bearer " + apiKey.trim())
                        .get()
                        .build()
                    val client = streamClient.newBuilder()
                        .connectTimeout(15, TimeUnit.SECONDS)
                        .readTimeout(20, TimeUnit.SECONDS)
                        .build()
                    client.newCall(request).execute().use { response ->
                        val text = response.body?.string().orEmpty()
                        if (!response.isSuccessful) {
                            webView.post {
                                callJs(
                                    "window.__onBalanceError && window.__onBalanceError(" +
                                        JSONObject.quote("HTTP " + response.code + " " + text.take(200)) + ")"
                                )
                            }
                        } else {
                            webView.post {
                                callJs("window.__onBalance && window.__onBalance(" + JSONObject.quote(text) + ")")
                            }
                        }
                    }
                } catch (e: Exception) {
                    webView.post {
                        callJs(
                            "window.__onBalanceError && window.__onBalanceError(" +
                                JSONObject.quote(e.message ?: "余额查询失败") + ")"
                        )
                    }
                }
            }.start()
        }

        @JavascriptInterface
        fun exportPdf() {
            runOnUiThread {
                try {
                    val manager = getSystemService(Context.PRINT_SERVICE) as PrintManager
                    manager.print(
                        "神羽·瑶光对话",
                        webView.createPrintDocumentAdapter("神羽·瑶光对话"),
                        null
                    )
                    callJs("window.__onPdfStarted && window.__onPdfStarted()")
                } catch (e: Exception) {
                    callJs(
                        "window.__onPdfError && window.__onPdfError(" +
                            JSONObject.quote(e.message ?: "导出 PDF 失败") + ")"
                    )
                }
            }
        }

        @JavascriptInterface
        fun setDark(dark: Boolean) {
            runOnUiThread {
                applyWindowChrome(dark)
                webView.setBackgroundColor(chromeColor(dark))
                root.setBackgroundColor(chromeColor(dark))
                getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_DARK, dark)
                    .apply()
            }
        }
    }

    private fun postFileUploaded(callbackId: String, fileId: String) {
        webView.post {
            callJs(
                "window.__onFileUploaded && window.__onFileUploaded(" +
                    JSONObject.quote(callbackId) + "," + JSONObject.quote(fileId) + ")"
            )
        }
    }

    private fun postFileError(callbackId: String, message: String) {
        webView.post {
            callJs(
                "window.__onFileUploadError && window.__onFileUploadError(" +
                    JSONObject.quote(callbackId) + "," + JSONObject.quote(message) + ")"
            )
        }
    }

    private fun postStreamError(message: String) {
        webView.post {
            callJs("window.__onStreamError && window.__onStreamError(${JSONObject.quote(message)})")
        }
    }

    private fun callJs(script: String) {
        if (::webView.isInitialized) {
            webView.evaluateJavascript(script, null)
        }
    }

    private fun requiredMediaPermission(): String =
        if (Build.VERSION.SDK_INT >= 33) Manifest.permission.READ_MEDIA_IMAGES
        else Manifest.permission.READ_EXTERNAL_STORAGE

    private val speechListener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) {
            callJs("window.__onSpeechStart && window.__onSpeechStart()")
        }

        override fun onBeginningOfSpeech() = Unit
        override fun onRmsChanged(rmsdB: Float) = Unit
        override fun onBufferReceived(buffer: ByteArray?) = Unit
        override fun onEndOfSpeech() = Unit

        override fun onError(error: Int) {
            callJs(
                "window.__onSpeechError && window.__onSpeechError(" +
                    JSONObject.quote(speechErrorMessage(error)) + ")"
            )
        }

        override fun onResults(results: Bundle?) {
            val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
            callJs(
                "window.__onSpeechResult && window.__onSpeechResult(" +
                    JSONObject.quote(text ?: "") + ")"
            )
        }

        override fun onPartialResults(partialResults: Bundle?) {
            val text = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
            if (!text.isNullOrBlank()) {
                callJs(
                    "window.__onSpeechPartial && window.__onSpeechPartial(" +
                        JSONObject.quote(text) + ")"
                )
            }
        }

        override fun onEvent(eventType: Int, params: Bundle?) = Unit
    }

    private fun startSpeechInternal() {
        try {
            if (!SpeechRecognizer.isRecognitionAvailable(this)) {
                callJs("window.__onSpeechError && window.__onSpeechError('系统没有可用的语音识别服务')")
                return
            }
            if (speechRecognizer == null) {
                speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this).apply {
                    setRecognitionListener(speechListener)
                }
            }
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
            }
            speechRecognizer?.cancel()
            speechRecognizer?.startListening(intent)
            callJs("window.__onSpeechStart && window.__onSpeechStart()")
        } catch (e: Exception) {
            callJs(
                "window.__onSpeechError && window.__onSpeechError(" +
                    JSONObject.quote(e.message ?: "语音识别启动失败") + ")"
            )
        }
    }

    private fun speechErrorMessage(error: Int): String = when (error) {
        SpeechRecognizer.ERROR_AUDIO -> "录音出错"
        SpeechRecognizer.ERROR_CLIENT -> "识别客户端出错"
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "没有麦克风权限"
        SpeechRecognizer.ERROR_NETWORK -> "网络错误"
        SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "网络超时"
        SpeechRecognizer.ERROR_NO_MATCH -> "没有听清，请再说一次"
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "识别服务忙，稍后再试"
        SpeechRecognizer.ERROR_SERVER -> "识别服务器错误"
        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "没有检测到说话"
        else -> "语音识别失败"
    }

    private fun fetchLocationNow() {
        try {
            val manager = getSystemService(Context.LOCATION_SERVICE) as LocationManager
            val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER)
                .filter { runCatching { manager.isProviderEnabled(it) }.getOrDefault(false) }
            val last = providers
                .mapNotNull { runCatching { manager.getLastKnownLocation(it) }.getOrNull() }
                .maxByOrNull { it.time }

            if (last != null && System.currentTimeMillis() - last.time < 3 * 60 * 1000) {
                sendLocationResult(last)
                return
            }

            val handler = Handler(Looper.getMainLooper())
            var finished = false

            val listener = object : LocationListener {
                override fun onLocationChanged(location: Location) {
                    if (finished) return
                    finished = true
                    handler.removeCallbacksAndMessages(null)
                    runCatching { manager.removeUpdates(this) }
                    sendLocationResult(location)
                }

                override fun onProviderEnabled(provider: String) = Unit
                override fun onProviderDisabled(provider: String) = Unit

                @Deprecated("Deprecated in Java")
                override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
            }

            val provider = providers.firstOrNull() ?: LocationManager.NETWORK_PROVIDER
            manager.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
            handler.postDelayed({
                if (finished) return@postDelayed
                finished = true
                runCatching { manager.removeUpdates(listener) }
                if (last != null) sendLocationResult(last)
                else callJs("window.__onLocationError && window.__onLocationError('定位超时，请到室外或打开定位服务')")
            }, 15000)
        } catch (e: Exception) {
            callJs(
                "window.__onLocationError && window.__onLocationError(" +
                    JSONObject.quote(e.message ?: "定位失败") + ")"
            )
        }
    }

    private fun sendLocationResult(location: Location) {
        val payload = JSONObject()
            .put("latitude", location.latitude)
            .put("longitude", location.longitude)
            .put("accuracy", location.accuracy.toDouble())
            .put("provider", location.provider ?: "")
            .put("time", location.time)
        callJs("window.__onLocation && window.__onLocation(${JSONObject.quote(payload.toString())})")
    }

    private fun lockPrefs() = getSharedPreferences(PREFS, MODE_PRIVATE)

    private fun pinHash(pin: String): String {
        val digest = MessageDigest.getInstance("SHA-256")
        return digest.digest(("yaoguang-lock|$pin").toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }
    }

    private fun handleWidgetIntent(intent: Intent?) {
        val action = intent?.getStringExtra(WidgetProvider.EXTRA_ACTION) ?: return
        intent.removeExtra(WidgetProvider.EXTRA_ACTION)
        if (action != WidgetProvider.ACTION_NEW_CHAT && action != WidgetProvider.ACTION_LAST_CHAT) return
        if (::webView.isInitialized && pageReady) {
            callJs("window.__onWidgetAction && window.__onWidgetAction(" + JSONObject.quote(action) + ")")
        } else {
            pendingWidgetAction = action
        }
    }

    private fun handleShareIntent(intent: Intent?) {
        if (intent == null) return
        val action = intent.action ?: return
        if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return
        shareRequested = true
        Thread {
            try {
                val text = intent.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
                val uris = mutableListOf<Uri>()
                if (action == Intent.ACTION_SEND) {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris.add(it) }
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.forEach { uris.add(it) }
                }
                val images = JSONArray()
                uris.forEach { uri ->
                    runCatching { readImageAsDataUrl(uri) }.getOrNull()?.let { images.put(it) }
                }
                val payload = JSONObject().put("text", text).put("images", images)
                runOnUiThread {
                    if (::webView.isInitialized && pageReady) {
                        callJs("window.__onSharedContent && window.__onSharedContent(" + JSONObject.quote(payload.toString()) + ")")
                    } else {
                        pendingShareJson = payload.toString()
                    }
                }
            } catch (_: Exception) {
                // 分享内容解析失败时静默忽略
            }
        }.start()
    }

    private fun isIgnoringBatteryOptimizations(): Boolean {
        return try {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            pm.isIgnoringBatteryOptimizations(packageName)
        } catch (e: Exception) {
            false
        }
    }

    private fun shellExec(command: String, useRoot: Boolean): Boolean {
        return try {
            val process = if (useRoot) {
                val su = detectSu() ?: return false
                ProcessBuilder(su, "-c", command).redirectErrorStream(true).start()
            } else {
                if (!Shizuku.pingBinder()) return false
                if (Shizuku.checkSelfPermission() != PackageManager.PERMISSION_GRANTED) return false
                Shizuku.newProcess(arrayOf("sh", "-c", command), null, null)
            }
            process.inputStream.bufferedReader().use { it.readText() }
            process.waitFor()
            true
        } catch (e: Exception) {
            false
        }
    }

    private fun runKeepAlive(): JSONObject {
        val useRoot = detectSu() != null
        var useShizuku = false
        runCatching {
            useShizuku = !useRoot && Shizuku.pingBinder() &&
                Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
        }

        val attempts = mutableListOf<String>()
        var anySuccess = false

        if (useRoot || useShizuku) {
            val commands = listOf(
                "dumpsys deviceidle whitelist +$packageName",
                "appops set $packageName RUN_ANY_IN_BACKGROUND allow",
                "appops set $packageName RUN_IN_BACKGROUND allow",
                "am set-standby-bucket $packageName active"
            )
            commands.forEach { command ->
                val ok = shellExec(command, useRoot)
                attempts.add((if (ok) "ok: " else "fail: ") + command)
                if (ok) anySuccess = true
            }
        }

        // 首次启动静默尝试；失败也不打扰用户，只在设置页显示状态
        return JSONObject()
            .put("root", useRoot)
            .put("shizuku", useShizuku)
            .put("attempted", useRoot || useShizuku)
            .put("success", anySuccess)
            .put("batteryIgnored", isIgnoringBatteryOptimizations())
            .put("attempts", JSONArray(attempts))
    }

    private fun keepAliveStatusJson(): String {
        val root = detectSu() != null
        var shizuku = false
        runCatching {
            shizuku = Shizuku.pingBinder() &&
                Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
        }
        return JSONObject()
            .put("root", root)
            .put("shizuku", shizuku)
            .put("batteryIgnored", isIgnoringBatteryOptimizations())
            .toString()
    }

    private fun detectSu(): String? {
        if (suChecked) return suPath
        suChecked = true
        val candidates = listOf(
            "/system/bin/su",
            "/system/xbin/su",
            "/debug_ramdisk/su",
            "/sbin/su",
            "/data/adb/ksu/bin/su",
            "/data/adb/magisk/su"
        )
        for (path in candidates) {
            if (File(path).canExecute()) {
                suPath = path
                return path
            }
        }
        suPath = null
        return null
    }

    private fun permissionStatusJson(): String {
        fun granted(permission: String): Boolean = ContextCompat.checkSelfPermission(
            this,
            permission
        ) == PackageManager.PERMISSION_GRANTED

        val files = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Environment.isExternalStorageManager()
        } else {
            granted(Manifest.permission.WRITE_EXTERNAL_STORAGE)
        }
        val photos = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            granted(Manifest.permission.READ_MEDIA_IMAGES)
        } else {
            granted(Manifest.permission.READ_EXTERNAL_STORAGE)
        }

        return JSONObject()
            .put("network", true)
            .put("camera", granted(Manifest.permission.CAMERA))
            .put("microphone", granted(Manifest.permission.RECORD_AUDIO))
            .put("location", granted(Manifest.permission.ACCESS_FINE_LOCATION) || granted(Manifest.permission.ACCESS_COARSE_LOCATION))
            .put("photos", photos)
            .put("files", files)
            .put(
                "notifications",
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
                    granted(Manifest.permission.POST_NOTIFICATIONS)
                else true
            )
            .toString()
    }

    private fun shellStatusJson(): String {
        val root = detectSu()
        var shizukuRunning = false
        var shizukuGranted = false
        runCatching {
            shizukuRunning = Shizuku.pingBinder()
            if (shizukuRunning) {
                shizukuGranted = Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED
            }
        }
        return JSONObject()
            .put("root", root != null)
            .put("suPath", root ?: "")
            .put("shizukuRunning", shizukuRunning)
            .put("shizukuGranted", shizukuGranted)
            .toString()
    }

    private fun ensureTts(): Boolean {
        if (ttsReady) return true
        if (tts == null) {
            tts = TextToSpeech(this) { status ->
                if (status == TextToSpeech.SUCCESS) {
                    tts?.language = Locale.SIMPLIFIED_CHINESE
                    tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                        override fun onStart(utteranceId: String?) = Unit

                        override fun onDone(utteranceId: String?) {
                            if (utteranceId != null && utteranceId == lastSpeechId) {
                                callJs("window.__onSpeakDone && window.__onSpeakDone()")
                            }
                        }

                        override fun onError(utteranceId: String?) {
                            callJs("window.__onSpeakError && window.__onSpeakError('朗读失败')")
                        }
                    })
                    ttsReady = true
                    pendingSpeech?.let { text ->
                        pendingSpeech = null
                        speakText(text)
                    }
                } else {
                    callJs("window.__onSpeakError && window.__onSpeakError('系统没有可用的语音引擎')")
                }
            }
        }
        return ttsReady
    }

    private fun speakText(text: String) {
        val engine = tts ?: return
        engine.stop()
        val chunkSize = 3500
        var index = 0
        var first = true
        while (index < text.length) {
            val end = minOf(index + chunkSize, text.length)
            val id = "ygs-$index"
            lastSpeechId = id
            engine.speak(
                text.substring(index, end),
                if (first) TextToSpeech.QUEUE_FLUSH else TextToSpeech.QUEUE_ADD,
                null,
                id,
            )
            first = false
            index = end
        }
        callJs("window.__onSpeakStart && window.__onSpeakStart()")
    }

    /** 把内置系统指令注入到请求体的 system 消息里（前端看不到明文） */
    private fun injectCorePrompt(bodyText: String, privateMode: Boolean = false): String {
        val core = if (privateMode) SystemPrompt.privateCore() else SystemPrompt.core()
        if (core.isBlank()) return bodyText
        return try {
            val body = JSONObject(bodyText)
            val messages = body.optJSONArray("messages") ?: JSONArray()
            var systemIndex = -1
            for (i in 0 until messages.length()) {
                if (messages.optJSONObject(i)?.optString("role") == "system") {
                    systemIndex = i
                    break
                }
            }
            if (systemIndex >= 0) {
                val system = messages.optJSONObject(systemIndex) ?: JSONObject()
                val existing = system.optString("content")
                system.put("content", if (existing.isBlank()) core else core + "\n\n" + existing)
            } else {
                val merged = JSONArray()
                merged.put(JSONObject().put("role", "system").put("content", core))
                for (i in 0 until messages.length()) merged.put(messages.get(i))
                body.put("messages", merged)
            }
            body.toString()
        } catch (e: Exception) {
            bodyText
        }
    }

    private fun sendImportPayload(sessions: JSONArray) {
        val payload = sessions.toString()
        val chunkSize = 180_000
        var index = 0
        var chunkIndex = 0
        while (index < payload.length) {
            val end = minOf(index + chunkSize, payload.length)
            val chunk = payload.substring(index, end)
            val i = chunkIndex
            webView.post {
                callJs(
                    "window.__onImportChunk && window.__onImportChunk(" +
                        "$i," + JSONObject.quote(chunk) + ")"
                )
            }
            index = end
            chunkIndex++
        }
        webView.post { callJs("window.__onImportDone && window.__onImportDone()") }
    }

    private fun parseShareId(input: String): String {
        val text = input.trim()
        if (Regex("^[A-Za-z0-9_-]{6,64}$").matches(text)) return text

        val withScheme = if (text.startsWith("http://", true) || text.startsWith("https://", true)) {
            text
        } else {
            "https://$text"
        }
        val uri = runCatching { Uri.parse(withScheme) }.getOrNull()
            ?: throw IllegalStateException("链接格式不正确")
        if (uri.host != "chat.deepseek.com") {
            throw IllegalStateException("只支持 chat.deepseek.com/share/<id> 链接")
        }
        val segments = uri.pathSegments ?: emptyList()
        val shareIndex = segments.indexOf("share")
        val id = when {
            shareIndex >= 0 && shareIndex + 1 < segments.size -> segments[shareIndex + 1]
            else -> segments.firstOrNull()
        }
        if (id.isNullOrBlank() || !Regex("^[A-Za-z0-9_-]{6,64}$").matches(id)) {
            throw IllegalStateException("链接里找不到分享 ID")
        }
        return id
    }

    private fun convertSharePayload(payload: JSONObject): JSONObject {
        if (payload.optInt("code", -1) != 0) {
            throw IllegalStateException("分享接口返回错误：${payload.optString("msg", payload.optString("message"))}")
        }
        val biz = payload.optJSONObject("data")?.optJSONObject("biz_data")
            ?: throw IllegalStateException("分享内容为空（可能已过期或未公开）")
        val messagesArray = biz.optJSONArray("messages")
            ?: throw IllegalStateException("分享里没有消息")

        val nodes = LinkedHashMap<String, JSONObject>()
        for (i in 0 until messagesArray.length()) {
            val node = messagesArray.optJSONObject(i) ?: continue
            val id = node.optString("message_id")
            if (id.isNotEmpty()) nodes[id] = node
        }
        if (nodes.isEmpty()) throw IllegalStateException("分享里没有可读消息")

        // 选择 root → 最深叶子 的那条分支
        var bestChain: List<String> = emptyList()
        for (startId in nodes.keys) {
            val chain = ArrayList<String>()
            var current: String? = startId
            var guard = 0
            while (!current.isNullOrBlank() && nodes.containsKey(current) && guard++ < 20000) {
                chain.add(current!!)
                val parent = nodes[current]!!.optString("parent_id", "")
                if (parent.isBlank() || parent == current) break
                current = parent
            }
            chain.reverse()
            if (chain.size > bestChain.size) bestChain = chain
        }

        val outMessages = JSONArray()
        var firstTs = 0L
        var lastTs = 0L

        bestChain.forEach { id ->
            val node = nodes[id]!!
            val role = node.optString("role")
            val status = node.optString("status")
            val fragments = node.optJSONArray("fragments")
            val content = StringBuilder()
            val think = StringBuilder()
            var seconds: Int? = null

            if (fragments != null) {
                for (i in 0 until fragments.length()) {
                    val fragment = fragments.optJSONObject(i) ?: continue
                    when (fragment.optString("type")) {
                        "REQUEST", "RESPONSE" -> content.append(fragment.optString("content"))
                        "THINK" -> {
                            think.append(fragment.optString("content"))
                            val elapsed = fragment.optDouble("elapsed_secs", 0.0)
                            if (elapsed > 0 && seconds == null) seconds = elapsed.toInt()
                        }
                    }
                }
            }

            val ts = (node.optDouble("inserted_at", 0.0) * 1000).toLong()
            if (firstTs == 0L && ts > 0) firstTs = ts
            if (ts > 0) lastTs = ts

            if (role == "ASSISTANT" && status == "CONTENT_FILTER") return@forEach
            if (content.isEmpty() && think.isEmpty()) return@forEach

            val message = JSONObject()
                .put("role", if (role == "USER") "user" else "assistant")
                .put("content", content.toString())
            if (think.isNotEmpty()) message.put("reasoning", think.toString())
            if (seconds != null) message.put("seconds", seconds)
            outMessages.put(message)
        }

        if (outMessages.length() == 0) throw IllegalStateException("分享里没有可导入的消息")
        val title = biz.optString("title").ifBlank { "分享的对话" }
        return JSONObject()
            .put("title", title)
            .put("inserted_at", if (firstTs > 0) firstTs else System.currentTimeMillis())
            .put("updated_at", if (lastTs > 0) lastTs else System.currentTimeMillis())
            .put("messages", outMessages)
    }

    private fun convertArchiveSession(json: JSONObject): JSONObject? {
        val messagesArray = json.optJSONArray("messages") ?: return null
        val nodes = HashMap<Int, JSONObject>()
        for (i in 0 until messagesArray.length()) {
            val node = messagesArray.optJSONObject(i) ?: continue
            nodes[node.optInt("id")] = node
        }
        if (nodes.isEmpty()) return null

        var current = json.optInt("current_message_id", -1)
        if (!nodes.containsKey(current)) current = nodes.keys.maxOrNull() ?: return null

        val chain = ArrayList<JSONObject>()
        var guard = 0
        while (nodes.containsKey(current) && guard++ < 10000) {
            val node = nodes[current]!!
            chain.add(node)
            val parent = node.optInt("parent_id", -1)
            if (parent < 0 || parent == current) break
            current = parent
        }
        chain.reverse()

        val outMessages = JSONArray()
        chain.forEach { node ->
            val role = node.optString("role")
            val fragments = node.optJSONArray("fragments")
            val content = StringBuilder()
            val think = StringBuilder()
            var seconds: Int? = null

            if (fragments != null) {
                for (i in 0 until fragments.length()) {
                    val fragment = fragments.optJSONObject(i) ?: continue
                    when (fragment.optString("type")) {
                        "REQUEST", "RESPONSE" -> content.append(fragment.optString("content"))
                        "THINK" -> {
                            think.append(fragment.optString("content"))
                            if (seconds == null) {
                                val elapsed = fragment.optInt("elapsed_secs", 0)
                                if (elapsed > 0) seconds = elapsed
                            }
                        }
                    }
                }
            }

            if (content.isEmpty() && think.isEmpty()) return@forEach
            val message = JSONObject()
                .put("role", if (role == "USER") "user" else "assistant")
                .put("content", content.toString())
            if (think.isNotEmpty()) message.put("reasoning", think.toString())
            if (seconds != null) message.put("seconds", seconds)
            outMessages.put(message)
        }

        if (outMessages.length() == 0) return null

        val title = json.optString("title").ifBlank { "导入的对话" }
        return JSONObject()
            .put("title", title)
            .put("inserted_at", parseIsoMillis(json.optString("inserted_at")))
            .put("updated_at", parseIsoMillis(json.optString("updated_at")))
            .put("messages", outMessages)
    }

    private fun parseIsoMillis(value: String): Long {
        if (value.isBlank()) return System.currentTimeMillis()
        return runCatching { Instant.parse(value).toEpochMilli() }
            .getOrElse { System.currentTimeMillis() }
    }

    private fun ByteArray.indexOfByte(value: Byte, from: Int = 0): Int {
        for (index in from until size) {
            if (this[index] == value) return index
        }
        return -1
    }

    private fun extractPngCardJson(bytes: ByteArray): String {
        if (bytes.size < 8 || bytes[0] != 0x89.toByte() || bytes[1] != 0x50.toByte()) {
            throw IllegalStateException("不是有效的 PNG 文件")
        }
        var offset = 8
        while (offset + 12 <= bytes.size) {
            val length = ((bytes[offset].toInt() and 0xFF) shl 24) or
                ((bytes[offset + 1].toInt() and 0xFF) shl 16) or
                ((bytes[offset + 2].toInt() and 0xFF) shl 8) or
                (bytes[offset + 3].toInt() and 0xFF)
            if (length < 0 || offset + 12 + length > bytes.size) break

            val type = String(bytes, offset + 4, 4, Charsets.US_ASCII)
            val data = bytes.copyOfRange(offset + 8, offset + 8 + length)
            var text: String? = null

            if (type == "tEXt") {
                val zero = data.indexOfByte(0)
                if (zero > 0) {
                    val keyword = String(data, 0, zero, Charsets.ISO_8859_1)
                    if (keyword == "chara") {
                        text = String(data, zero + 1, data.size - zero - 1, Charsets.ISO_8859_1)
                    }
                }
            } else if (type == "iTXt") {
                val zero = data.indexOfByte(0)
                if (zero > 0) {
                    val keyword = String(data, 0, zero, Charsets.ISO_8859_1)
                    if (keyword == "chara") {
                        var cursor = zero + 3 // 跳过 NUL + compression flag + method
                        val langEnd = data.indexOfByte(0, cursor)
                        cursor = if (langEnd >= 0) langEnd + 1 else cursor
                        val transEnd = data.indexOfByte(0, cursor)
                        cursor = if (transEnd >= 0) transEnd + 1 else cursor
                        text = String(data, cursor, data.size - cursor, Charsets.UTF_8)
                    }
                }
            }

            if (text != null) {
                return runCatching {
                    String(Base64.decode(text.trim(), Base64.DEFAULT), Charsets.UTF_8)
                }.getOrElse { text }
            }
            offset += 12 + length
        }
        throw IllegalStateException("PNG 里没有内嵌角色卡（chara）数据")
    }

    private fun workspaceDir(): File {
        // 有「所有文件访问」权限时用公开目录 /sdcard/神羽瑶光；
        // 没有权限时退回 App 专属目录（同样可读写，但文件管理器里较难找）
        val public = File(Environment.getExternalStorageDirectory(), "神羽瑶光")
        if (public.exists() || runCatching { public.mkdirs() }.getOrDefault(false)) return public
        val fallback = File(getExternalFilesDir(null), "workspace")
        if (!fallback.exists()) fallback.mkdirs()
        return fallback
    }

    private fun checkAllFilesAccess(): Boolean =
        if (Build.VERSION.SDK_INT >= 30) {
            Environment.isExternalStorageManager()
        } else {
            ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.READ_EXTERNAL_STORAGE,
            ) == PackageManager.PERMISSION_GRANTED
        }

    private fun openStream(value: String): InputStream? {
        return if (value.startsWith("content://")) {
            contentResolver.openInputStream(Uri.parse(value))
        } else {
            val path = if (value.startsWith("file://")) Uri.parse(value).path else value
            if (path.isNullOrBlank()) null else FileInputStream(File(path))
        }
    }

    private val imageExts = setOf("jpg", "jpeg", "png", "gif", "webp", "bmp", "heic")
    private val docExts = setOf(
        "pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx",
        "txt", "md", "csv", "json", "epub", "log", "xml", "yaml", "yml",
    )

    private fun fileEntry(file: File): JSONObject {
        val name = file.name
        val ext = name.substringAfterLast('.', "").lowercase()
        return JSONObject()
            .put("name", name)
            .put("path", file.absolutePath)
            .put("dir", file.isDirectory)
            .put("size", if (file.isFile) file.length() else 0)
            .put("ext", ext)
            .put("isImage", imageExts.contains(ext))
            .put("isDoc", docExts.contains(ext))
    }

    private fun queryImages(offset: Int, limit: Int): JSONArray {
        val result = JSONArray()
        val collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        val projection = arrayOf(
            MediaStore.Images.Media._ID,
            MediaStore.Images.Media.DISPLAY_NAME,
            MediaStore.Images.Media.SIZE,
            MediaStore.Images.Media.MIME_TYPE,
            MediaStore.Images.Media.DATE_ADDED,
        )
        contentResolver.query(
            collection,
            projection,
            null,
            null,
            "${MediaStore.Images.Media.DATE_ADDED} DESC LIMIT $offset,$limit",
        )?.use { cursor ->
            while (cursor.moveToNext()) {
                val id = cursor.getLong(0)
                val uri = ContentUris.withAppendedId(collection, id)
                val thumb = runCatching { thumbnailBase64(uri) }.getOrNull()
                result.put(
                    JSONObject()
                        .put("uri", uri.toString())
                        .put("name", cursor.getString(1) ?: "图片")
                        .put("size", cursor.getLong(2))
                        .put("mime", cursor.getString(3) ?: "image/jpeg")
                        .put("kind", "image")
                        .put("thumb", thumb ?: "")
                )
            }
        }
        return result
    }

    private fun queryDocuments(limit: Int): JSONArray {
        val result = JSONArray()
        val mimes = arrayOf(
            "application/pdf",
            "application/msword",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "application/vnd.ms-powerpoint",
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            "application/vnd.ms-excel",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "text/plain",
            "text/markdown",
            "text/csv",
            "application/json",
            "application/epub+zip",
        )
        val collection = if (Build.VERSION.SDK_INT >= 29) {
            MediaStore.Downloads.EXTERNAL_CONTENT_URI
        } else {
            MediaStore.Files.getContentUri("external")
        }
        val projection = arrayOf(
            MediaStore.MediaColumns._ID,
            MediaStore.MediaColumns.DISPLAY_NAME,
            MediaStore.MediaColumns.SIZE,
            MediaStore.MediaColumns.MIME_TYPE,
        )
        val placeholders = mimes.joinToString(",") { "?" }
        val selection = "${MediaStore.MediaColumns.MIME_TYPE} IN ($placeholders)"

        runCatching {
            contentResolver.query(
                collection,
                projection,
                selection,
                mimes,
                "${MediaStore.MediaColumns.DATE_ADDED} DESC",
            )?.use { cursor ->
                while (cursor.moveToNext() && result.length() < limit) {
                    val id = cursor.getLong(0)
                    val uri = ContentUris.withAppendedId(collection, id)
                    result.put(
                        JSONObject()
                            .put("uri", uri.toString())
                            .put("name", cursor.getString(1) ?: "文件")
                            .put("size", cursor.getLong(2))
                            .put("mime", cursor.getString(3) ?: "application/octet-stream")
                            .put("kind", "doc")
                            .put("thumb", "")
                    )
                }
            }
        }
        return result
    }

    private fun thumbnailBase64(uri: Uri): String {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        var sample = 1
        val shortest = minOf(bounds.outWidth, bounds.outHeight).coerceAtLeast(1)
        while (shortest / sample > 240) sample *= 2

        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        val bitmap = contentResolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, opts)
        } ?: return ""

        val maxSide = 96f
        val scale = maxSide / maxOf(bitmap.width, bitmap.height)
        val scaled = if (scale < 1f) {
            Bitmap.createScaledBitmap(
                bitmap,
                (bitmap.width * scale).toInt().coerceAtLeast(1),
                (bitmap.height * scale).toInt().coerceAtLeast(1),
                true,
            )
        } else bitmap
        val out = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, 55, out)
        if (scaled !== bitmap) bitmap.recycle()
        scaled.recycle()
        return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    }

    /** 解码 + 等比缩小到最长边 1280，JPEG 82，避免 base64 过大 */
    private fun readImageAsDataUrl(uri: Uri): String {
        val source = uri.toString()
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        openStream(source)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        val longest = maxOf(bounds.outWidth, bounds.outHeight)
        var sample = 1
        while (longest / sample > 2560) sample *= 2

        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        var bitmap = openStream(source)?.use { BitmapFactory.decodeStream(it, null, opts) }
            ?: throw IllegalStateException("无法解码图片")

        val maxSide = maxOf(bitmap.width, bitmap.height)
        if (maxSide > 1280) {
            val scale = 1280f / maxSide
            val target = Bitmap.createScaledBitmap(
                bitmap,
                (bitmap.width * scale).toInt().coerceAtLeast(1),
                (bitmap.height * scale).toInt().coerceAtLeast(1),
                true,
            )
            if (target !== bitmap) bitmap.recycle()
            bitmap = target
        }

        var quality = 82
        var bytes: ByteArray
        while (true) {
            val out = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, quality, out)
            bytes = out.toByteArray()
            if (bytes.size <= 700 * 1024 || quality <= 45) break
            quality -= 8
        }
        bitmap.recycle()
        return "data:image/jpeg;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)
    }

    private companion object {
        const val PREFS = "yaoguang_chrome"
        const val KEY_DARK = "dark"
        const val SHIZUKU_REQUEST_CODE = 0x5A1
    }
}
