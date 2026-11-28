# 神羽 · 瑶光 / Shenyu Yaoguang

**开源、免登录、可独立运行的 DeepSeek 第三方 Android 客户端**
**Open-source, login-free, standalone DeepSeek client for Android**

版本 / Version：**4.1.2** ｜ 包名 / Package：`com.siyan.shenyu.yaoguang`
最低系统 / Min Android：8.0（API 26）｜ 许可 / License：MIT
作者 / Author：**siyan** ｜ 文档 / Docs：[使用说明](docs/使用说明.md) · [发布指南](docs/发布指南.md) · [CHANGELOG](CHANGELOG.md)

---

## 项目简介 / Overview

**中文**：神羽·瑶光是一个自带 API Key、直连 DeepSeek 官方接口的第三方 Android 客户端。没有账号体系、没有中转服务器、没有云同步；对话、设置、角色卡、记忆等数据默认只保存在本机。界面由 WebView 加载本地 HTML/CSS/JS/SVG 实现，原生 Kotlin 层负责流式网络、文件上传、系统能力与安全。

**English**: Shenyu Yaoguang is a third-party Android client that connects directly to the official DeepSeek API with your own API key. There is no account system, no relay server, and no cloud sync; conversations, settings, character cards and memories stay on your device by default. The UI is rendered by a WebView loading local HTML/CSS/JS/SVG, while a thin Kotlin layer handles streaming, uploads, system capabilities and security.

---

## 功能 / Features

### 对话 / Chat
- **中文**：流式输出；Markdown / 代码块；消息复制、引用、朗读、删除；用户消息编辑重发；失败重试；停止生成。
- **English**: Streaming responses; Markdown and code blocks; copy, quote, read aloud, delete messages; edit and resend user messages; retry on failure; stop generation.
- **中文**：深度思考开关 + 思考强度滑块（低 / 高 / 最高，可拖动）。
- **English**: Deep-thinking toggle with a draggable effort slider (low / high / max).
- **中文**：消息分支：重新生成保留旧回答，`‹ n/m ›` 切换。
- **English**: Message branches: regenerating keeps previous answers and lets you switch with `‹ n/m ›`.
- **中文**：引用回复：引用内容随请求发送，气泡内展示引用来源。
- **English**: Quote replies: quoted content is sent with the request and shown in the bubble.

### 多 Provider / 全库搜索 / 分支树
- **中文**：多组 Base URL / Key / 模型保存与切换；全库搜索索引（中文 2-gram、英文词）；会话分支树可视化并点击跳转；诊断信息页。
- **English**: Multiple Base URL/key/model providers with instant switching; full-library search index (Chinese 2-gram + English tokens); conversation branch tree with jump-to-message; diagnostics page.

### 联网与工具 / Web & Tools
- **中文**：智能搜索开关，调用官方服务端搜索工具并展示参考来源。
- **English**: Web search toggle using official server-side tools, with source cards.
- **中文**：设备命令（实验）：AI 用 `device-sh` 代码块提出命令，用户确认后以 Root / Shizuku 执行；低危单次确认、rm/dd/cp 等高危二次确认、灾难命令直接拦截；结果可回传 AI。
- **English**: Device commands (experimental): the model proposes shell commands in a `device-sh` block; after user confirmation they run via Root/Shizuku. Low-risk commands need one confirmation, dangerous ones (rm/dd/cp, etc.) need two, catastrophic commands are blocked. Results can be sent back to the model.

### 附件与设备 / Attachments & Device
- **中文**：系统相册多选（Photo Picker）；拍照（内置取景 + 系统相机兜底）；内置文件浏览器；PDF/Word/PPT/表格走官方 Files API；GPS 定位；系统语音识别输入；本地 TTS 朗读。
- **English**: Multi-select system photo picker; camera (in-app preview with system-camera fallback); built-in file browser; documents (PDF/Word/PPT/spreadsheets) via the official Files API; GPS; system speech recognition; local TTS.

### 上下文与记忆 / Context & Memory
- **中文**：上下文原地压缩：保留最近 10 条 + 可编辑的详细摘要（5000–20000 字），消息条数累计不清零。
- **English**: In-place context compaction: keeps the latest 10 messages plus an editable detailed summary (5,000–20,000 chars); message counts accumulate instead of resetting.
- **中文**：**星月命途**：AI 自动或手动记录重要信息，以星图/列表方式展示；记忆会注入之后的对话，新对话也能延续。
- **English**: **Star-Moon Memory Map**: AI or user records important facts, displayed as an interactive star map or list; memories are injected into later conversations, including new chats.

### 历史与搜索 / History & Search
- **中文**：多会话、置顶、分组（创建/重命名/删除/移动/折叠）；全文搜索显示匹配处数，进入会话自动定位并高亮关键词，`‹ n/m ›` 切换。
- **English**: Multiple sessions, pinning, groups (create/rename/delete/move/collapse); full-text search shows match counts, jumps to the first match with highlighted keywords, and lets you cycle matches.

### 私密对话与分享 / Private Chat & Sharing
- **中文**：私密对话只存在内存，不写本地、不进历史，使用独立私密提示词；支持从其他 App 分享文字/图片进入瑶光。
- **English**: Private chats live only in memory, are never written to storage or history, and use a dedicated private prompt; text/images can be shared into Yaoguang from other apps.

### 角色卡与提示词 / Character Cards & Prompts
- **中文**：导入 SillyTavern 角色卡（JSON / 内嵌 PNG，V1/V2/V3）；角色设定注入 system、新会话自动插入开场白；自定义提示词可导入；私密模式独立提示词；原生层加密内置指令（不可修改、优先级最高）。
- **English**: Import SillyTavern character cards (JSON or PNG with embedded chara, V1/V2/V3); character settings are injected into the system prompt and the greeting is inserted on new chats; importable custom prompts; a separate private-mode prompt; native-layer encrypted built-in instructions (non-editable, highest priority).

### 导入导出 / Import & Export
- **中文**：导出全部对话（自有备份 JSON，不含 API Key）；导入备份；导入官方导出 ZIP；从分享链接导入单个对话；导出当前对话 PDF。
- **English**: Export all chats (own JSON backup, no API key); import backups; import official exported ZIP files; import a single chat from a share link; export the current chat to PDF.

### 隐私与安全 / Privacy & Security
- **中文**：应用锁（4–8 位数字，SHA-256 加盐存储）；伪装外观（计算器/浏览器/视频播放器，包名不变）；后台保活（Root/Shizuku 白名单 + 电池优化授权）；前台服务 + WakeLock；后台完成通知。
- **English**: App lock (4–8 digit PIN, salted SHA-256); disguised icons/names (calculator/browser/video player, package unchanged); background keep-alive (Root/Shizuku whitelist plus battery-optimization exemption); foreground service + WakeLock; completion notifications.

### 外观与语言 / Appearance & Language
- **中文**：简体中文 / 繁體中文 / English / 日本語；性能 / 标准 / 简洁三档显示模式；浅色 / 深色 / 跟随系统；内置正楷、行楷与自定义字体；四档字号；六种强调色；约 3 秒的北斗七星启动动画。
- **English**: Simplified Chinese / Traditional Chinese / English / Japanese; performance / standard / simple display modes; light / dark / system theme; built-in regular/semi-cursive Chinese fonts plus custom font import; four font sizes; six accent colors; a ~3-second Big Dipper startup animation.

### 设置中心 / Settings
- **中文**：卡片式分组（AI / 能力 / 外观 / 通用 / 帮助与关于），设置搜索；顶部显示 DeepSeek 余额与连接状态（`GET /user/balance`）；重置所有选项（不删除数据）。
- **English**: Card-based grouped settings (AI / Capabilities / Appearance / General / Help & About) with search; DeepSeek balance and connection status at the top (`GET /user/balance`); reset-all-options without deleting data.

---

## 技术栈 / Tech Stack

| 层 / Layer | 技术 / Technology |
|---|---|
| 原生 / Native | Kotlin 1.9.24, Gradle 8.7, AGP 8.5.2, compileSdk/targetSdk 34, minSdk 26 |
| 网络 / Network | OkHttp 4.12.0; native SSE parsed line-by-line and pushed to WebView via `evaluateJavascript` (WebView `fetch` buffers streams); streaming multipart upload |
| 前端 / Frontend | WebView + local `index.html`; hand-written HTML/CSS/JS/SVG, no framework; Canvas star map template adapted from Operit “星忆” (MIT) |
| 安全 / Security | Built-in prompts stored as XOR-encrypted int arrays decrypted at runtime; app-lock PIN hashed with salted SHA-256 in SharedPreferences |
| 系统能力 / System | TextToSpeech, SpeechRecognizer, Photo Picker, FileProvider, LocationManager, ActivityResult API, ForegroundService + WakeLock, Shizuku API 12.2.0, optional Root `su` |
| 存储 / Storage | `localStorage` for sessions/settings/cards/memories; `SharedPreferences("yaoguang_chrome")` for dark mode, lock PIN, disguise and onboarding flag |
| 构建 / Build | `./gradlew :app:assembleDebug` / `:app:assembleRelease`; arm64 AAPT2 workaround documented below |

### 架构要点 / Architecture Notes
- **中文**：对话流式不经过 WebView 网络层：JS 把 URL、鉴权头、请求体交给原生，Kotlin 用 OkHttp 读 SSE，再批量回推 `window.__onStreamChunk`，因此不会被 `file://` 页面的流缓冲问题影响。
- **English**: Streaming bypasses the WebView network layer: JS hands URL/auth/body to native code, Kotlin reads the SSE stream with OkHttp and pushes batches to `window.__onStreamChunk`, avoiding `file://` stream buffering.
- **中文**：长列表懒渲染（默认最近 60 条）；流式期间用纯文本增量渲染，结束后才做 Markdown 解析；手势带 watchdog 和全局复位，避免被系统边缘返回手势截断后卡死。
- **English**: Lazy list rendering (latest 60 messages by default); plain-text incremental rendering during streaming with a single Markdown pass at the end; gesture watchdog and global reset prevent freezes when the system edge-back gesture steals touches.

---

## 下载 / Download

- **正式签名版 / Signed release**：GitHub Releases → `yaoguang-v4.1.2-release.apk`（V2 + V3 签名）
- **注意**：release 签名与 debug 不同，不能直接覆盖安装 debug 版；请先导出备份再卸载旧版
- **Note**: release and debug signatures differ; back up first, then uninstall the debug build before installing the release APK

## 构建 / Build

```bash
# 需要 JDK 17、Android SDK（compileSdk 34）
./gradlew :app:assembleDebug    # debug
./gradlew :app:assembleRelease  # signed release（需要 keystore.properties）
```

**arm64 开发机**：Android SDK 的 AAPT2 只有 x86_64 版本。仓库 `gradle.properties` 里的
`android.aapt2FromMavenOverride=/opt/aapt2shim/aapt2` 用于 arm64 + qemu 环境；
普通 x86_64 电脑请删除该行。**arm64 note**: remove that override on a normal x86_64 machine.

Release 签名文件与密码不入库；`keystore.properties` 已在 `.gitignore` 中。

---

## 数据与隐私 / Data & Privacy

- **中文**：开发者不收集、不上传任何数据。API Key、对话、角色卡、记忆均只存本机；请求与附件会发送到用户配置的 DeepSeek API。
- **English**: The developer collects and uploads nothing. API keys, chats, character cards and memories stay on-device; requests and attachments go only to the DeepSeek API configured by the user.
- **中文**：卸载会删除本地数据，请先导出备份。私密对话只保证本机不留痕，不改变服务端链路。
- **English**: Uninstalling removes local data; export a backup first. Private chats are memory-only locally and do not change the server-side path.
- 详细权限说明见 [PRIVACY.md](PRIVACY.md) 与 [docs/使用说明.md](docs/使用说明.md)。

## 免责声明 / Disclaimer

**中文**：本项目为第三方客户端，与杭州深度求索人工智能基础技术研究有限公司无隶属、合作或背书关系，「DeepSeek」商标归其所有者所有。AI 生成内容可能不准确，API 费用与使用风险由使用者承担。设备命令具备 Root/Shizuku 级权限，请只执行你理解的命令。

**English**: This is a third-party client with no affiliation, partnership or endorsement from DeepSeek. The “DeepSeek” trademark belongs to its owner. AI output may be inaccurate; API costs and usage risks are borne by the user. Device commands run with Root/Shizuku privileges — only execute commands you understand.

## 许可与致谢 / License & Credits

- **代码 / Code**：MIT，见 [LICENSE](LICENSE)
- **界面设计 / UI reference**：[DeepSeek chat-demo](https://github.com/deepseek-ai/chat-demo)（MIT）
- **内置字体 / Fonts**：霞鹜文楷 Lite（LXGW WenKai，OFL-1.1）、马善政毛笔楷（Ma Shan Zheng，OFL-1.1），仅 woff2 子集
- **星月命途模板 / Star map template**：Operit「星忆」（MIT，原始 LICENSE 保留在 `assets/web/xingyi/`），已移除宿主依赖与角色绑定
- **作者形象 / Author portrait**：`author.jpg` 为作者 siyan 的私设，**不在 MIT 授权内**，未经许可请勿复用
- 详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## 版本规则 / Versioning

功能更新中位 +1（3.2.0 → 3.3.0）；修复末位 +0.1（3.2.0 → 3.2.1）；单位满 10 进一。
`versionCode = major*100 + minor*10 + patch`.

---

## 联系 / Contact

**QQ：3782073674**
