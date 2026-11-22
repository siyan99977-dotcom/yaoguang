package com.siyan.shenyu.yaoguang.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/** 神羽 · 瑶光 主题色：夜蓝底 + 星芒青 + 轨道金 */
val YaoguangCyan = Color(0xFF7FE7FF)
val YaoguangGold = Color(0xFFFFD27F)
val InkDeep = Color(0xFF05070D)
val InkMid = Color(0xFF0B1220)

private val YaoguangScheme = darkColorScheme(
    primary = YaoguangCyan,
    secondary = YaoguangGold,
    background = InkDeep,
    surface = InkMid,
    onPrimary = Color(0xFF001318),
    onBackground = Color(0xFFE8F2FF),
    onSurface = Color(0xFFE8F2FF),
)

@Composable
fun YaoguangTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = YaoguangScheme, content = content)
}
