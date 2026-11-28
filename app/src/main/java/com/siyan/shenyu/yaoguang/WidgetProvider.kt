package com.siyan.shenyu.yaoguang

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/**
 * 神羽·瑶光 桌面小组件。
 *
 * 只负责渲染 + 派发入口 Intent，不直接操作网页。
 * 「新对话」「继续上次对话」通过 MainActivity 的 extra `yg_action` 传递意图，
 * MainActivity 侧需要补的 intent 处理见 docs/原生小组件说明.md。
 */
class WidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        appWidgetIds.forEach { appWidgetId ->
            appWidgetManager.updateAppWidget(appWidgetId, buildRemoteViews(context))
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: android.os.Bundle,
    ) {
        // 尺寸变化时重绘一次，保证缩放后按钮仍居中
        appWidgetManager.updateAppWidget(appWidgetId, buildRemoteViews(context))
    }

    companion object {
        /** 传给 MainActivity 的意图 extra key */
        const val EXTRA_ACTION = "yg_action"

        /** 新对话 */
        const val ACTION_NEW_CHAT = "new_chat"

        /** 继续上次对话 */
        const val ACTION_LAST_CHAT = "last_chat"

        private const val REQ_NEW_CHAT = 0x5A01
        private const val REQ_LAST_CHAT = 0x5A02
        private const val REQ_OPEN = 0x5A03

        /** 构建小组件 RemoteViews（供 onUpdate / 外部刷新复用） */
        fun buildRemoteViews(context: Context): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.yaoguang_widget)

            // 标题区域：普通打开 App
            views.setOnClickPendingIntent(
                R.id.widget_title,
                activityPendingIntent(context, null, REQ_OPEN),
            )
            views.setOnClickPendingIntent(
                R.id.widget_root,
                activityPendingIntent(context, null, REQ_OPEN),
            )
            // 两个按钮：带 yg_action extra
            views.setOnClickPendingIntent(
                R.id.widget_btn_new_chat,
                activityPendingIntent(context, ACTION_NEW_CHAT, REQ_NEW_CHAT),
            )
            views.setOnClickPendingIntent(
                R.id.widget_btn_last_chat,
                activityPendingIntent(context, ACTION_LAST_CHAT, REQ_LAST_CHAT),
            )
            return views
        }

        private fun activityPendingIntent(
            context: Context,
            action: String?,
            requestCode: Int,
        ): PendingIntent {
            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
                if (action != null) putExtra(EXTRA_ACTION, action)
            }
            return PendingIntent.getActivity(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
        }

        /** 主动刷新所有桌面小组件（例如主题切换 / 聊天状态变化后调用） */
        fun refreshAll(context: Context) {
            runCatching {
                val manager = AppWidgetManager.getInstance(context)
                val ids = manager.getAppWidgetIds(
                    ComponentName(context, WidgetProvider::class.java)
                )
                if (ids.isEmpty()) return
                val views = buildRemoteViews(context)
                ids.forEach { manager.updateAppWidget(it, views) }
            }
        }
    }
}
