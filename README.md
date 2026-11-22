# 神羽 · 瑶光

> 神羽系列独立子项目 · 北斗第七星
> 桂棹兮兰桨，击空明兮溯流光；渺渺兮予怀，望美人兮天一方

版本：**0.3.0** ｜ 包名：`com.siyan.shenyu.yaoguang` ｜ 最低 Android 8.0

---

## 这是什么

一个**开源、免登录**的 DeepSeek 第三方 Android 客户端。用户自己填 API Key 直接用，不经过任何中转服务器。

与神羽灵动岛模块（root 原生 ELF）**没有代码或运行时关系**，只是同属一个命名系列。

## 现在有什么

- **两套 UI**：浅色 / 深色，配色与规格移植自 DeepSeek 官方开源前端 [chat-demo](https://github.com/deepseek-ai/chat-demo)（MIT），顶栏一键切换，也可设为跟随系统
- 对话：流式输出，边生成边显示
- 思考：展示 `reasoning_content` 思维链，折叠成「已深度思考（用时 N 秒）」，点开看全文
- 输入区：与官方一致——圆角输入卡、`深度思考` 开关、模型选择、圆形发送/停止按钮
- 可调：API Key、Base URL、模型名、系统提示词、思考开关、思考强度（低 / 高 / 最高）
- 模型：内置 `deepseek-flash`、`deepseek-v4-pro` 快选，也可手填任意模型名
- 设置存 SharedPreferences，不上传、不联网同步

> 关于 UI 来源与商标：见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
> 没有使用官方鲸鱼图标，应用图标是自绘的星形矢量图。

## 用起来

1. 安装 APK
2. 右上角「设置」→ 填 API Key（`sk-…`）
3. 可选：改 Base URL（默认 `https://api.deepseek.com`）、模型、系统提示词、思考强度
4. 回主界面发消息

> 请求直连 `POST {baseUrl}/chat/completions`，`stream: true`，SSE 解析 `delta.reasoning_content` / `delta.content`。
> 思考模式参数按 [DeepSeek 官方文档](https://api-docs.deepseek.com/zh-cn/guides/thinking_mode)：`{"thinking":{"type":"enabled"}}` + `reasoning_effort: low|high|max`。

## 技术栈

| 项 | 版本 |
|---|---|
| 语言 | Kotlin 1.9.24 |
| UI | Jetpack Compose (BOM 2024.06.00) + Material3 |
| 网络 | OkHttp 4.12 + kotlinx-coroutines，org.json 拼包 |
| 构建 | Gradle 8.7 + AGP 8.5.2 |
| SDK | compileSdk 34 / targetSdk 34 / minSdk 26 |

## 构建

```bash
export ANDROID_SDK_ROOT=/opt/android-sdk
./gradlew :app:assembleDebug
# 产物 app/build/outputs/apk/debug/app-debug.apk
```

> **arm64 主机注意**：Android SDK 的 `aapt2` 只有 x86_64 版。本机用 qemu-user 包了一层：
> `/opt/aapt2shim/aapt2` → `qemu-x86_64-static -L /opt/x86sys`，
> 并在 `gradle.properties` 里设了 `android.aapt2FromMavenOverride=/opt/aapt2shim/aapt2`。
> 在正常 x86_64 电脑上构建时删掉这一行即可。

## 目录

```
app/src/main/
├── AndroidManifest.xml
├── java/com/siyan/shenyu/yaoguang/
│   ├── MainActivity.kt            入口
│   ├── data/Settings.kt           设置项 + SharedPreferences 存储
│   ├── net/DeepSeekApi.kt         Chat Completions 流式客户端
│   ├── ui/ChatViewModel.kt        会话状态机
│   ├── ui/ChatScreen.kt           聊天界面 + 设置弹窗
│   └── ui/theme/Theme.kt          配色
└── res/                           图标、字符串、主题
```

## 配色（取自官方 theme.css 的 --dsw-* token）

| 用途 | 浅色 | 深色 |
|---|---|---|
| 背景 base | `#FFFFFF` | `#151517` |
| 用户气泡 / 输入框 | `#EDF3FE` / `#FFFFFF` | `#2C2C2E` / `#2C2C2E` |
| 主色 brand | `#3964FE` | `#5686FE` |
| 主文字 | `#0F1115` | `#F9FAFB` |
| 次文字 | `#61666B` | `#CFD3D6` |
| 描边 l2 | `rgba(0,0,0,.10)` | `rgba(255,255,255,.12)` |

## 下一步（待定）

- 多会话 / 历史记录
- Markdown 渲染、代码块复制
- 模型列表拉取（`GET /models`）
- 温度等高级参数
- 深色/浅色切换、字体缩放
