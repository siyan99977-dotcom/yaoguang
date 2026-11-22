package com.siyan.shenyu.yaoguang.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat
import com.siyan.shenyu.yaoguang.data.ThemeMode

/**
 * 设计 token 移植自 DeepSeek 官方开源前端 https://github.com/deepseek-ai/chat-demo (MIT)。
 * 色值直接取自其 theme.css 中的 --dsw-* 变量，深浅两套。
 */
data class DsColors(
    val isDark: Boolean,
    val bgBase: Color,
    val bgLayer2: Color,
    val bubble: Color,
    val inputBg: Color,
    val borderL2: Color,
    val borderL3: Color,
    val labelPrimary: Color,
    val labelSecondary: Color,
    val labelTertiary: Color,
    val labelCaption: Color,
    val brandPrimary: Color,
    val brandText: Color,
    val brandHover: Color,
    val ghostActiveFill: Color,
    val ghostActiveBorder: Color,
    val ghostActiveHover: Color,
    val hover: Color,
    val error: Color,
)

private val Light = DsColors(
    isDark = false,
    bgBase = Color(0xFFFFFFFF),
    bgLayer2 = Color(0xFFFFFFFF),
    bubble = Color(0xFFEDF3FE),      // blue-50
    inputBg = Color(0xFFFFFFFF),
    borderL2 = Color(0x1A000000),    // rgba(0,0,0,.1)
    borderL3 = Color(0x1F000000),    // rgba(0,0,0,.12)
    labelPrimary = Color(0xFF0F1115), // bluish-1000
    labelSecondary = Color(0xFF61666B), // bluish-700
    labelTertiary = Color(0xFF81858C), // bluish-600
    labelCaption = Color(0xFFADB2B8), // bluish-400
    brandPrimary = Color(0xFF3964FE), // blue-500
    brandText = Color(0xFF3964FE),
    brandHover = Color(0xFF5686FE),  // blue-450
    ghostActiveFill = Color(0xFFEDF3FE), // blue-50
    ghostActiveBorder = Color(0xFFB7C8FE), // blue-300
    ghostActiveHover = Color(0xFFE4EDFD), // blue-100
    hover = Color(0x0F263148),       // rgba(38,49,72,.06)
    error = Color(0xFFEC1313),       // red-600
)

private val Dark = DsColors(
    isDark = true,
    bgBase = Color(0xFF151517),      // bluish-950
    bgLayer2 = Color(0xFF2C2C2E),    // bluish-850
    bubble = Color(0xFF2C2C2E),      // bluish-850
    inputBg = Color(0xFF2C2C2E),
    borderL2 = Color(0x1FFFFFFF),    // rgba(255,255,255,.12)
    borderL3 = Color(0x29FFFFFF),    // rgba(255,255,255,.16)
    labelPrimary = Color(0xFFF9FAFB), // bluish-50
    labelSecondary = Color(0xFFCFD3D6), // bluish-300
    labelTertiary = Color(0xFFADB2B8), // bluish-400
    labelCaption = Color(0xFF81858C), // bluish-600
    brandPrimary = Color(0xFF5686FE), // blue-450
    brandText = Color(0xFF679EFE),   // blue-400
    brandHover = Color(0xFF3964FE),  // blue-500
    ghostActiveFill = Color(0xFF283142), // blue-900
    ghostActiveBorder = Color(0xFF4868B2), // blue-600
    ghostActiveHover = Color(0xFF34415B), // blue-800
    hover = Color(0x14FFFFFF),       // rgba(255,255,255,.08)
    error = Color(0xFFF25A5A),       // red-400
)

val LocalDsColors = staticCompositionLocalOf { Light }

private val LightScheme = lightColorScheme(
    primary = Light.brandPrimary,
    onPrimary = Color.White,
    background = Light.bgBase,
    onBackground = Light.labelPrimary,
    surface = Light.bgBase,
    onSurface = Light.labelPrimary,
    surfaceVariant = Color(0xFFF5F6F7),
    onSurfaceVariant = Light.labelSecondary,
    outline = Color(0xFFE1E5EE),
    error = Light.error,
)

private val DarkScheme = darkColorScheme(
    primary = Dark.brandPrimary,
    onPrimary = Color.White,
    background = Dark.bgBase,
    onBackground = Dark.labelPrimary,
    surface = Dark.bgBase,
    onSurface = Dark.labelPrimary,
    surfaceVariant = Dark.bgLayer2,
    onSurfaceVariant = Dark.labelSecondary,
    outline = Color(0xFF353638),
    error = Dark.error,
)

@Composable
fun YaoguangTheme(mode: ThemeMode = ThemeMode.SYSTEM, content: @Composable () -> Unit) {
    val dark = when (mode) {
        ThemeMode.SYSTEM -> isSystemInDarkTheme()
        ThemeMode.LIGHT -> false
        ThemeMode.DARK -> true
    }
    val colors = if (dark) Dark else Light

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window ?: return@SideEffect
            WindowCompat.getInsetsController(window, view).apply {
                isAppearanceLightStatusBars = !dark
                isAppearanceLightNavigationBars = !dark
            }
        }
    }

    CompositionLocalProvider(LocalDsColors provides colors) {
        MaterialTheme(
            colorScheme = if (dark) DarkScheme else LightScheme,
            content = content,
        )
    }
}

/** 兼容旧引用 */
val YaoguangCyan: Color get() = Light.brandText
val YaoguangGold: Color get() = Color(0xFFF7AD31)
val InkDeep: Color get() = Color(0xFF151517)
val InkMid: Color get() = Color(0xFF2C2C2E)
