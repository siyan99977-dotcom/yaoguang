package com.siyan.shenyu.yaoguang

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import com.siyan.shenyu.yaoguang.ui.ChatScreen
import com.siyan.shenyu.yaoguang.ui.theme.InkDeep
import com.siyan.shenyu.yaoguang.ui.theme.YaoguangTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            YaoguangTheme {
                Surface(modifier = Modifier.fillMaxSize(), color = InkDeep) {
                    ChatScreen()
                }
            }
        }
    }
}
