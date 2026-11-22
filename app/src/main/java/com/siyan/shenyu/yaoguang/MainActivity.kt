package com.siyan.shenyu.yaoguang

import android.annotation.SuppressLint
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.webkit.JavascriptInterface
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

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

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        val dark = getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_DARK, false)
        setTheme(
            if (dark) R.style.Theme_Yaoguang_Splash_Dark else R.style.Theme_Yaoguang_Splash
        )

        super.onCreate(savedInstanceState)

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
            webViewClient = object : WebViewClient() {
                override fun onPageFinished(view: WebView, url: String?) {
                    super.onPageFinished(view, url)
                    // 等这一帧真正画完再收启动画面
                    view.post { pageReady = true }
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
            view.setPadding(0, bars.top, 0, maxOf(bars.bottom, ime.bottom))
            insets
        }

        setContentView(root)
    }

    override fun onDestroy() {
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
        window.statusBarColor = color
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

    private companion object {
        const val PREFS = "yaoguang_chrome"
        const val KEY_DARK = "dark"
    }
}
