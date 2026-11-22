package com.siyan.shenyu.yaoguang.data

import android.content.Context

/** 思考强度：与 DeepSeek API 的 reasoning_effort 对应 */
object Effort {
    const val LOW = "low"
    const val HIGH = "high"
    const val MAX = "max"
}

data class Settings(
    val apiKey: String = "",
    val baseUrl: String = "https://api.deepseek.com",
    val model: String = "deepseek-flash",
    val systemPrompt: String = "",
    val thinkingEnabled: Boolean = true,
    val reasoningEffort: String = Effort.HIGH,
) {
    val isReady: Boolean get() = apiKey.isNotBlank() && baseUrl.isNotBlank() && model.isNotBlank()
}

object SettingsStore {
    private const val PREFS = "yaoguang_settings"

    fun load(context: Context): Settings {
        val sp = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val defaults = Settings()
        return Settings(
            apiKey = sp.getString("apiKey", defaults.apiKey).orEmpty(),
            baseUrl = sp.getString("baseUrl", defaults.baseUrl).orEmpty(),
            model = sp.getString("model", defaults.model).orEmpty(),
            systemPrompt = sp.getString("systemPrompt", defaults.systemPrompt).orEmpty(),
            thinkingEnabled = sp.getBoolean("thinkingEnabled", defaults.thinkingEnabled),
            reasoningEffort = sp.getString("reasoningEffort", defaults.reasoningEffort).orEmpty(),
        )
    }

    fun save(context: Context, settings: Settings) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString("apiKey", settings.apiKey)
            .putString("baseUrl", settings.baseUrl)
            .putString("model", settings.model)
            .putString("systemPrompt", settings.systemPrompt)
            .putBoolean("thinkingEnabled", settings.thinkingEnabled)
            .putString("reasoningEffort", settings.reasoningEffort)
            .apply()
    }
}
