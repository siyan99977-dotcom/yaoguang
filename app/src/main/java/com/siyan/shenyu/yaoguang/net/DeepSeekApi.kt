package com.siyan.shenyu.yaoguang.net

import com.siyan.shenyu.yaoguang.data.Settings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

data class ApiMessage(val role: String, val content: String)

sealed interface StreamEvent {
    data class Reasoning(val text: String) : StreamEvent
    data class Content(val text: String) : StreamEvent
}

/**
 * 极简 DeepSeek Chat Completions 客户端：
 * POST {baseUrl}/chat/completions，SSE 流式读取 delta.reasoning_content / delta.content。
 * 只依赖 OkHttp + 平台自带 org.json，方便后续换网络层。
 */
class DeepSeekApi {

    private val client = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(300, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    private val jsonType = "application/json; charset=utf-8".toMediaType()

    fun streamChat(settings: Settings, history: List<ApiMessage>): Flow<StreamEvent> = channelFlow {
        launch(Dispatchers.IO) {
            val url = settings.baseUrl.trim().trimEnd('/') + "/chat/completions"
            val request = Request.Builder()
                .url(url)
                .header("Authorization", "Bearer ${settings.apiKey.trim()}")
                .header("Accept", "text/event-stream")
                .post(buildPayload(settings, history).toRequestBody(jsonType))
                .build()

            client.newCall(request).execute().use { response ->
                val responseBody = response.body
                if (!response.isSuccessful || responseBody == null) {
                    val detail = responseBody?.string().orEmpty().take(600)
                    throw IOException(
                        "HTTP ${response.code} ${response.message}" + if (detail.isBlank()) "" else "\n$detail"
                    )
                }

                val source = responseBody.source()
                while (true) {
                    val line = source.readUtf8Line() ?: break
                    if (!line.startsWith("data:")) continue
                    val data = line.removePrefix("data:").trim()
                    if (data.isEmpty()) continue
                    if (data == "[DONE]") break

                    val delta = JSONObject(data)
                        .optJSONArray("choices")?.optJSONObject(0)
                        ?.optJSONObject("delta") ?: continue

                    delta.optString("reasoning_content")
                        .takeIf { it.isNotEmpty() }
                        ?.let { send(StreamEvent.Reasoning(it)) }
                    delta.optString("content")
                        .takeIf { it.isNotEmpty() }
                        ?.let { send(StreamEvent.Content(it)) }
                }
            }
        }
    }

    private fun buildPayload(settings: Settings, history: List<ApiMessage>): String {
        val root = JSONObject()
        root.put("model", settings.model.trim())
        root.put("stream", true)
        root.put(
            "thinking",
            JSONObject().put("type", if (settings.thinkingEnabled) "enabled" else "disabled")
        )
        if (settings.thinkingEnabled) {
            root.put("reasoning_effort", settings.reasoningEffort)
        }

        val messages = JSONArray()
        if (settings.systemPrompt.isNotBlank()) {
            messages.put(JSONObject().put("role", "system").put("content", settings.systemPrompt))
        }
        history.forEach {
            messages.put(JSONObject().put("role", it.role).put("content", it.content))
        }
        root.put("messages", messages)
        return root.toString()
    }
}
