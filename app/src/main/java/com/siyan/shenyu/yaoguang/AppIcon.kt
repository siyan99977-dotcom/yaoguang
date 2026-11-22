package com.siyan.shenyu.yaoguang

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import java.util.Calendar

/**
 * 白天 / 夜晚两套启动图标：
 * - 06:00–17:59：白底 + 深蓝四芒星 + 金色小星星
 * - 18:00–05:59：黑底 + 金色四芒星
 * 通过 activity-alias 切换，并在两个时间点用闹钟自动刷新。
 */
object AppIcon {

    private const val DAY_ALIAS = "com.siyan.shenyu.yaoguang.DayIcon"
    private const val NIGHT_ALIAS = "com.siyan.shenyu.yaoguang.NightIcon"
    private const val CALC_ALIAS = "com.siyan.shenyu.yaoguang.DisguiseCalculator"
    private const val BROWSER_ALIAS = "com.siyan.shenyu.yaoguang.DisguiseBrowser"
    private const val VIDEO_ALIAS = "com.siyan.shenyu.yaoguang.DisguiseVideo"
    const val PREFS = "yaoguang_chrome"
    const val KEY_DISGUISE = "disguise_mode"
    private const val ALARM_REQUEST = 1001
    private const val DAY_START = 6
    private const val DAY_END = 18

    fun isDayNow(): Boolean {
        val hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY)
        return hour in DAY_START until DAY_END
    }

    fun apply(context: Context) {
        val pm = context.packageManager
        val disguise = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            .getString(KEY_DISGUISE, "normal") ?: "normal"

        val calc = ComponentName(context.packageName, CALC_ALIAS)
        val browser = ComponentName(context.packageName, BROWSER_ALIAS)
        val video = ComponentName(context.packageName, VIDEO_ALIAS)

        if (disguise != "normal") {
            setEnabled(pm, ComponentName(context.packageName, DAY_ALIAS), false)
            setEnabled(pm, ComponentName(context.packageName, NIGHT_ALIAS), false)
            setEnabled(pm, calc, disguise == "calculator")
            setEnabled(pm, browser, disguise == "browser")
            setEnabled(pm, video, disguise == "video")
            return
        }

        setEnabled(pm, calc, false)
        setEnabled(pm, browser, false)
        setEnabled(pm, video, false)
        val wantDay = isDayNow()
        setEnabled(pm, ComponentName(context.packageName, DAY_ALIAS), wantDay)
        setEnabled(pm, ComponentName(context.packageName, NIGHT_ALIAS), !wantDay)
    }

    private fun setEnabled(pm: PackageManager, name: ComponentName, enabled: Boolean) {
        val state = if (enabled) PackageManager.COMPONENT_ENABLED_STATE_ENABLED
        else PackageManager.COMPONENT_ENABLED_STATE_DISABLED
        if (pm.getComponentEnabledSetting(name) != state) {
            pm.setComponentEnabledSetting(name, state, PackageManager.DONT_KILL_APP)
        }
    }

    /** 在下一个 06:00 / 18:00 自动切换 */
    fun scheduleNext(context: Context) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, IconSwitchReceiver::class.java)
        val pending = PendingIntent.getBroadcast(
            context,
            ALARM_REQUEST,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

        val now = Calendar.getInstance()
        val hour = now.get(Calendar.HOUR_OF_DAY)
        val targetHour = when {
            hour < DAY_START -> DAY_START
            hour < DAY_END -> DAY_END
            else -> DAY_START + 24
        }

        val target = Calendar.getInstance()
        target.set(Calendar.HOUR_OF_DAY, targetHour % 24)
        target.set(Calendar.MINUTE, 0)
        target.set(Calendar.SECOND, 0)
        target.set(Calendar.MILLISECOND, 0)
        if (targetHour >= 24) target.add(Calendar.DAY_OF_YEAR, 1)
        if (target.timeInMillis <= System.currentTimeMillis()) target.add(Calendar.DAY_OF_YEAR, 1)

        am.set(AlarmManager.RTC, target.timeInMillis, pending)
    }
}

class IconSwitchReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        AppIcon.apply(context)
        AppIcon.scheduleNext(context)
    }
}
