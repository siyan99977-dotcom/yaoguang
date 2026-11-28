package com.siyan.shenyu.yaoguang

import android.app.Activity
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Intent
import android.graphics.drawable.Icon
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.util.Log
import android.app.StatusBarManager

/**
 * 快捷设置磁贴：下拉通知栏 → 编辑磁贴 → 添加「神羽·瑶光」，点击直接打开 App。
 *
 * Android 13+ 也可以在 App 内调用 [requestAddTile] 直接弹系统添加对话框
 * （需要 Activity；MainActivity 的接入片段见 docs/原生小组件说明.md）。
 */
class QuickTileService : TileService() {

    override fun onTileAdded() {
        super.onTileAdded()
        updateTile()
    }

    override fun onStartListening() {
        super.onStartListening()
        updateTile()
    }

    override fun onClick() {
        super.onClick()
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        if (isLocked) {
            // 锁屏下需要先解锁再打开，避免点击无反应
            unlockAndRun { launchApp(intent) }
        } else {
            launchApp(intent)
        }
    }

    private fun launchApp(intent: Intent) {
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val pending = PendingIntent.getActivity(
                    this,
                    0x5A11,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                )
                @Suppress("DEPRECATION")
                startActivityAndCollapse(pending)
            } else {
                @Suppress("DEPRECATION")
                startActivityAndCollapse(intent)
            }
        }.onFailure { Log.w(TAG, "startActivityAndCollapse failed", it) }
    }

    private fun updateTile() {
        runCatching {
            qsTile?.apply {
                label = "神羽·瑶光"
                state = Tile.STATE_INACTIVE
                updateTile()
            }
        }
    }

    companion object {
        private const val TAG = "QuickTileService"

        /**
         * Android 13+：请求系统把磁贴加入快捷设置面板（会弹确认对话框，用户可拒绝）。
         * Android 12 及以下没有官方 API，只能提示用户手动从「编辑磁贴」里拖入。
         */
        fun requestAddTile(activity: Activity) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return
            runCatching {
                val manager = activity.getSystemService(StatusBarManager::class.java) ?: return
                val component = ComponentName(activity, QuickTileService::class.java)
                val icon = Icon.createWithResource(activity, R.drawable.ic_stat_yaoguang)
                manager.requestAddTileService(
                    component,
                    "神羽·瑶光",
                    icon,
                    activity.mainExecutor,
                ) { _ ->
                    // 结果：已添加 / 已存在 / 用户拒绝，无需处理
                }
            }.onFailure { Log.w(TAG, "requestAddTile failed", it) }
        }
    }
}
