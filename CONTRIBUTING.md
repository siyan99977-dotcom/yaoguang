# 贡献指南

欢迎 Issue 与 Pull Request。

## 开发环境

- JDK 17、Android SDK（compileSdk 34）
- `./gradlew :app:assembleDebug`
- arm64 开发机如遇 AAPT2 问题，按 README「构建」一节的说明处理

## 代码结构

- `app/src/main/java/.../MainActivity.kt`：WebView 壳、原生桥、SSE、上传、导入导出
- `App.kt`：Application、Sui 初始化关闭、崩溃日志
- `KeepAliveService.kt` / `ReplyNotifier.kt`：后台保活与完成提醒
- `SystemPrompt.kt`：加密内置提示词
- `app/src/main/assets/web/`：界面（index.html / style.css / app.js / i18n.js / 字体 / 作者图）

## 提交前

- 跑一次 `:app:assembleDebug`
- 前端改动请用 `node --check` 做语法检查
- 不提交 API Key、签名文件、`dist/`、`local.properties`

## 许可

提交代码默认以 MIT 协议授权；作者形象与字体除外（见 THIRD_PARTY_NOTICES.md）。
