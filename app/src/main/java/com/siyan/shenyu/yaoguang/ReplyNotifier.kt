package com.siyan.shenyu.yaoguang

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** 后台生成完成后的提醒 */
object ReplyNotifier {

    private const val CHANNEL_ID = "yaoguang_done"
    private const val NOTIFICATION_ID = 0x5A12

    fun show(context: Context, preview: String) {
        try {
            if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
            createChannel(context)

            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pending = PendingIntent.getActivity(
                context,
                1,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )

            val text = preview.trim().ifBlank { "回复已生成，点击查看" }
            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_yaoguang)
                .setContentTitle("回复已生成")
                .setContentText(text.take(80))
                .setStyle(NotificationCompat.BigTextStyle().bigText(text.take(200)))
                .setContentIntent(pending)
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .build()

            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
        } catch (_: Exception) {
            // 没有通知权限或渠道被关闭时静默失败
        }
    }

    fun cancel(context: Context) {
        try {
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
        } catch (_: Exception) {
            // ignore
        }
    }

    private fun createChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (manager.getNotificationChannel(CHANNEL_ID) == null) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "回复完成提醒",
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = "后台生成完成时提醒你"
                enableVibration(true)
            }
            manager.createNotificationChannel(channel)
        }
    }
}
