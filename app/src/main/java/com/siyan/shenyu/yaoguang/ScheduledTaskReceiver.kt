package com.siyan.shenyu.yaoguang

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import java.util.Calendar

/**
 * 每日提醒（纯 AlarmManager 实现，不依赖 WorkManager / 不需要额外依赖）。
 *
 * 用法：
 * ```
 * ScheduledTaskReceiver.setDailyReminder(context, 9, 30)   // 每天 09:30
 * ScheduledTaskReceiver.cancelDailyReminder(context)       // 取消
 * ```
 * 触发后发一条低优先级通知，并自动安排第二天的闹钟；
 * 开机 / 应用更新后会自动重新排程（见 Manifest 的 intent-filter）。
 */
class ScheduledTaskReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        when (intent?.action) {
            ACTION_DAILY_REMINDER -> {
                showReminder(context)
                scheduleNext(context)
            }

            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            -> scheduleNext(context)
        }
    }

    companion object {
        /** 每日提醒闹钟的 action */
        const val ACTION_DAILY_REMINDER = "com.siyan.shenyu.yaoguang.action.DAILY_REMINDER"

        private const val PREFS = "yg_daily_reminder"
        private const val KEY_ENABLED = "enabled"
        private const val KEY_HOUR = "hour"
        private const val KEY_MINUTE = "minute"

        private const val REQ_ALARM = 0x5A20
        private const val REQ_NOTIFICATION = 0x5A21
        private const val NOTIFICATION_ID = 0x5A22
        private const val CHANNEL_ID = "yaoguang_daily_reminder"

        /** 设置每天 [hour]:[minute] 的提醒；重复调用会覆盖旧时间。 */
        fun setDailyReminder(context: Context, hour: Int, minute: Int) {
            val h = hour.coerceIn(0, 23)
            val m = minute.coerceIn(0, 59)
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_ENABLED, true)
                .putInt(KEY_HOUR, h)
                .putInt(KEY_MINUTE, m)
                .apply()
            scheduleNext(context)
        }

        /** 取消每日提醒。 */
        fun cancelDailyReminder(context: Context) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_ENABLED, false)
                .apply()
            runCatching {
                val manager = context.getSystemService(AlarmManager::class.java) ?: return
                manager.cancel(alarmPendingIntent(context))
            }
        }

        /** 当前是否开启了每日提醒。 */
        fun isDailyReminderEnabled(context: Context): Boolean =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
                .getBoolean(KEY_ENABLED, false)

        /** 读取已保存的提醒时间，未设置时返回 (9, 0)。 */
        fun getDailyReminderTime(context: Context): Pair<Int, Int> {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            return prefs.getInt(KEY_HOUR, 9) to prefs.getInt(KEY_MINUTE, 0)
        }

        /** 计算下一次触发的时间戳（毫秒）；今天的时间点已过就排到明天。 */
        fun nextTriggerAt(hour: Int, minute: Int, now: Long = System.currentTimeMillis()): Long {
            val calendar = Calendar.getInstance().apply {
                timeInMillis = now
                set(Calendar.HOUR_OF_DAY, hour.coerceIn(0, 23))
                set(Calendar.MINUTE, minute.coerceIn(0, 59))
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            if (calendar.timeInMillis <= now) {
                calendar.add(Calendar.DAY_OF_YEAR, 1)
            }
            return calendar.timeInMillis
        }

        /** 按保存的配置安排下一次闹钟；未开启则什么都不做。 */
        private fun scheduleNext(context: Context) {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            if (!prefs.getBoolean(KEY_ENABLED, false)) return
            val hour = prefs.getInt(KEY_HOUR, 9)
            val minute = prefs.getInt(KEY_MINUTE, 0)
            val triggerAt = nextTriggerAt(hour, minute)
            val manager = context.getSystemService(AlarmManager::class.java) ?: return
            val pending = alarmPendingIntent(context)

            runCatching {
                val needInexact = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                    !manager.canScheduleExactAlarms()
                if (needInexact) {
                    // Android 12+ 未授予「闹钟和提醒」权限时退化为非精确闹钟，仍会每天触发
                    manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending)
                } else {
                    manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending)
                }
            }.onFailure {
                // 精确闹钟被系统拒绝时兜底
                runCatching {
                    manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pending)
                }
            }
        }

        private fun alarmPendingIntent(context: Context): PendingIntent {
            val intent = Intent(context, ScheduledTaskReceiver::class.java).apply {
                action = ACTION_DAILY_REMINDER
            }
            return PendingIntent.getBroadcast(
                context,
                REQ_ALARM,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        private fun showReminder(context: Context) {
            runCatching {
                if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
                createChannel(context)

                val open = PendingIntent.getActivity(
                    context,
                    REQ_NOTIFICATION,
                    Intent(context, MainActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_CLEAR_TOP or
                            Intent.FLAG_ACTIVITY_SINGLE_TOP
                        putExtra(WidgetProvider.EXTRA_ACTION, WidgetProvider.ACTION_LAST_CHAT)
                    },
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                )
                val newChat = PendingIntent.getActivity(
                    context,
                    REQ_NOTIFICATION + 1,
                    Intent(context, MainActivity::class.java).apply {
                        flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_CLEAR_TOP or
                            Intent.FLAG_ACTIVITY_SINGLE_TOP
                        putExtra(WidgetProvider.EXTRA_ACTION, WidgetProvider.ACTION_NEW_CHAT)
                    },
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                )

                val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                    .setSmallIcon(R.drawable.ic_stat_yaoguang)
                    .setContentTitle("神羽·瑶光")
                    .setContentText("星图已就绪，来继续今天的对话吧")
                    .setStyle(
                        NotificationCompat.BigTextStyle()
                            .bigText("星图已就绪，来继续今天的对话吧。点击打开上次的对话。")
                    )
                    .setContentIntent(open)
                    .addAction(0, "新对话", newChat)
                    .setPriority(NotificationCompat.PRIORITY_LOW)
                    .setCategory(NotificationCompat.CATEGORY_REMINDER)
                    .setAutoCancel(true)
                    .build()

                NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
            }
        }

        private fun createChannel(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            if (manager.getNotificationChannel(CHANNEL_ID) != null) return
            val channel = NotificationChannel(
                CHANNEL_ID,
                "每日提醒",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "每天固定时间提醒你打开神羽·瑶光"
                setShowBadge(false)
                enableVibration(false)
            }
            manager.createNotificationChannel(channel)
        }
    }
}
