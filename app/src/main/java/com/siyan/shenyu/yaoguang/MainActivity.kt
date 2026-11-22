package com.siyan.shenyu.yaoguang

import android.content.res.Configuration
import android.graphics.Color as AndroidColor
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
import com.siyan.shenyu.yaoguang.data.SettingsStore
import com.siyan.shenyu.yaoguang.data.ThemeMode
import com.siyan.shenyu.yaoguang.ui.ChatScreen
import com.siyan.shenyu.yaoguang.ui.ChatViewModel
import com.siyan.shenyu.yaoguang.ui.theme.LocalDsColors
import com.siyan.shenyu.yaoguang.ui.theme.YaoguangTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        // 启动瞬间的窗口底色跟随已保存的主题，避免闪一下
        val stored = SettingsStore.load(this)
        val systemDark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) ==
            Configuration.UI_MODE_NIGHT_YES
        val dark = when (stored.themeMode) {
            ThemeMode.DARK -> true
            ThemeMode.LIGHT -> false
            ThemeMode.SYSTEM -> systemDark
        }
        window.setBackgroundDrawable(
            ColorDrawable(if (dark) AndroidColor.parseColor("#151517") else AndroidColor.WHITE)
        )

        setContent {
            val vm: ChatViewModel = viewModel()
            YaoguangTheme(mode = vm.settings.themeMode) {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = LocalDsColors.current.bgBase,
                ) {
                    ChatScreen(vm)
                }
            }
        }
    }
}
