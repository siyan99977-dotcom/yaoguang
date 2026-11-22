package com.siyan.shenyu.yaoguang

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

/**
 * 神羽 · 瑶光 —— 极薄的 WebView 壳。
 *
 * 界面、动画、请求全部在 assets/web 里用 HTML/CSS/JS/SVG 实现；
 * Kotlin 这层只负责：WebView 容器、系统栏配色、刘海/键盘避让。
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val dark = getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getBoolean(KEY_DARK, false)
        applyWindowChrome(dark)

        webView = WebView(this).apply {
            setBackgroundColor(chromeColor(dark))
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
            }
            webViewClient = WebViewClient()
            addJavascriptInterface(ThemeBridge(), "Android")
            loadUrl("file:///android_asset/web/index.html")
        }

        // 让网页拿到真实可视区域：顶部状态栏、底部导航栏/键盘都由原生 padding 让位
        ViewCompat.setOnApplyWindowInsetsListener(webView) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(0, bars.top, 0, maxOf(bars.bottom, ime.bottom))
            insets
        }

        setContentView(webView)
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            webView.destroy()
        }
        super.onDestroy()
    }

    private fun applyWindowChrome(dark: Boolean) {
        window.setBackgroundDrawable(ColorDrawable(chromeColor(dark)))
        ViewCompat.getWindowInsetsController(window.decorView)?.apply {
            isAppearanceLightStatusBars = !dark
            isAppearanceLightNavigationBars = !dark
        }
    }

    private fun chromeColor(dark: Boolean): Int =
        Color.parseColor(if (dark) "#151517" else "#FFFFFF")

    /** 网页切主题时回调，保证状态栏/窗口底色与页面一致 */
    inner class ThemeBridge {
        @JavascriptInterface
        fun setDark(dark: Boolean) {
            runOnUiThread {
                applyWindowChrome(dark)
                webView.setBackgroundColor(chromeColor(dark))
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
