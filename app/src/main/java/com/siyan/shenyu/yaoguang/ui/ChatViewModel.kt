package com.siyan.shenyu.yaoguang.ui

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.siyan.shenyu.yaoguang.data.Settings
import com.siyan.shenyu.yaoguang.data.SettingsStore
import com.siyan.shenyu.yaoguang.net.ApiMessage
import com.siyan.shenyu.yaoguang.net.DeepSeekApi
import com.siyan.shenyu.yaoguang.net.StreamEvent
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

data class ChatMessage(
    val role: String,
    val content: String = "",
    val reasoning: String = "",
    val streaming: Boolean = false,
)

class ChatViewModel(app: Application) : AndroidViewModel(app) {

    private val api = DeepSeekApi()
    private var job: Job? = null

    var settings by mutableStateOf(SettingsStore.load(app))
        private set

    val messages = mutableStateListOf<ChatMessage>()

    var sending by mutableStateOf(false)
        private set

    var error by mutableStateOf<String?>(null)
        private set

    fun updateSettings(newSettings: Settings) {
        settings = newSettings
        SettingsStore.save(getApplication(), newSettings)
    }

    fun dismissError() {
        error = null
    }

    fun clearChat() {
        messages.clear()
        error = null
    }

    fun stop() {
        job?.cancel()
        job = null
    }

    fun send(raw: String) {
        val prompt = raw.trim()
        if (prompt.isEmpty() || sending) return
        if (settings.apiKey.isBlank()) {
            error = "先去「设置」里填 API Key"
            return
        }

        error = null
        messages.add(ChatMessage(role = "user", content = prompt))
        val placeholder = messages.size
        messages.add(ChatMessage(role = "assistant", streaming = true))
        sending = true

        job = viewModelScope.launch {
            val content = StringBuilder()
            val reasoning = StringBuilder()
            try {
                val history = messages.dropLast(1)
                    .filter { it.role == "user" || it.content.isNotBlank() }
                    .map { ApiMessage(it.role, it.content) }

                api.streamChat(settings, history).collect { event ->
                    when (event) {
                        is StreamEvent.Reasoning -> reasoning.append(event.text)
                        is StreamEvent.Content -> content.append(event.text)
                    }
                    messages[placeholder] = messages[placeholder].copy(
                        content = content.toString(),
                        reasoning = reasoning.toString(),
                    )
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = e.message ?: "请求失败"
                if (content.isEmpty() && reasoning.isEmpty()) {
                    messages.removeAt(placeholder)
                }
            } finally {
                if (placeholder < messages.size) {
                    messages[placeholder] = messages[placeholder].copy(streaming = false)
                }
                sending = false
            }
        }
    }
}
