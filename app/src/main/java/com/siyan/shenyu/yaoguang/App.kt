package com.siyan.shenyu.yaoguang

import android.app.Application
import android.os.Environment
import rikka.shizuku.ShizukuProvider
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class App : Application() {

    override fun onCreate() {
        super.onCreate()

        // 不使用 Sui，必须关闭它的自动初始化，否则 ContentProvider 启动时会因缺少 Sui 类而闪退
        runCatching { ShizukuProvider.disableAutomaticSuiInitialization() }

        installCrashLogger()
    }

    /** 崩溃时把堆栈写到 /sdcard/神羽瑶光/crash.log，方便排查 */
    private fun installCrashLogger() {
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            runCatching {
                val time = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date())
                val stack = throwable.stackTraceToString()
                val text = "==== $time ====\n${throwable.javaClass.name}: ${throwable.message}\n$stack\n\n"
                var dir = File(Environment.getExternalStorageDirectory(), "神羽瑶光")
                if (!dir.exists()) dir.mkdirs()
                val target = File(dir, "crash.log")
                target.appendText(text)
            }
            previous?.uncaughtException(thread, throwable)
        }
    }
}
