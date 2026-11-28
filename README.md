# 神羽 · 瑶光

**开源、免登录、可独立运行的 DeepSeek 第三方 Android 客户端**

版本：**4.1.3** ｜ 包名：`com.siyan.shenyu.yaoguang`
最低系统：Android 8.0（API 26）｜ 许可：MIT
作者：siyan ｜ 文档：[使用说明](docs/使用说明.md) · [发布指南](docs/发布指南.md) · [更新记录](CHANGELOG.md)

---

## 项目简介

神羽·瑶光是一个自带 API Key、直连 DeepSeek 官方接口的第三方 Android 客户端。没有账号体系、没有中转服务器、没有云同步；对话、设置、角色卡、记忆等数据默认只保存在本机。

界面由 WebView 加载本地 HTML/CSS/JS/SVG 实现，原生 Kotlin 层负责流式网络、文件上传、系统能力与安全。

系列索引：<https://github.com/siyan99977-dotcom/shenyu>

---

## 功能

### 对话

- 流式输出，Markdown 与代码块
- 消息复制、引用、朗读、删除
- 用户消息编辑重发，失败重试，停止生成
- 深度思考开关 + 思考强度滑块（低 / 高 / 最高）
- 联网搜索（官方服务端工具，附参考来源）
- 消息分支：重新生成保留旧回答，`‹ n/m ›` 切换
- 引用回复：引用内容随请求发送，气泡内展示来源
- 消息分支树：查看分支结构并点击跳转

### 附件与设备

- 系统相册多选（Photo Picker），最多 10 张
- 图片压缩后写入应用私有目录，消息只存本地文件引用，发送时再转 base64
- 文档（PDF / Word / PPT / 表格）走官方 Files API
- 内置文件浏览器，可浏览工作区或全盘
- 拍照、GPS 定位、系统语音识别、本地 TTS 朗读
- 支持从其他 App 分享文字 / 图片进入瑶光

### 记忆与知识

- **星月命途**：原记忆库，星图 + 时序列表双视图
- AI 通过 ` ```memory ` 写入记忆，低置信度记忆先让用户确认
- 记忆在之后的对话中自动注入，新对话也能延续
- 星图内可直接编辑、删除星点
- **本地知识库**：导入 txt / md / json / html / csv
- Markdown 标题分段、BM25 检索、来源引用，纯本地不上传

### 历史与搜索

- 多会话、置顶、分组（创建 / 重命名 / 删除 / 移动 / 折叠）
- 会话内搜索：显示匹配处数，自动定位并高亮
- 全库搜索索引：中文 2-gram + 英文词，索引标题与消息正文

### 角色与提示词

- 导入 SillyTavern 角色卡（JSON / 内嵌 PNG，V1/V2/V3）
- 角色设定注入 system，新会话自动插入开场白
- 自定义提示词可导入，只能追加，不能覆盖内置规则
- 私密模式独立提示词
- 原生层加密内置指令，优先级最高
- 项目资料在每个会话首次请求时注入一次

### 导入与导出

- 导出全部对话（自有 JSON 备份，不含 API Key）
- 导入备份，按 id 去重合并
- 导入官方导出 ZIP
- 从 `chat.deepseek.com/share/<id>` 分享链接导入
- 导出当前对话为 PDF
- 备份包含会话、分组、角色卡、星月命途、知识库与设置

### 隐私与安全

- 应用锁：4–8 位数字，SHA-256 加盐存储
- 指纹 / 面容解锁（Android 10+）
- 伪装外观：计算器 / 浏览器 / 视频播放器，包名不变
- 后台保活：Root / Shizuku 加入 Doze 白名单；无提权通道时引导电池优化授权
- 前台服务 + WakeLock，后台继续生成
- 后台生成完成通知，带内容预览
- API Key 使用 Android Keystore AES/GCM 加密
- 私密对话只存在内存，不写本地、不进历史

### 外观与语言

- 简体中文 / 繁體中文 / English / 日本語
- 标准 / 性能 / 简洁三档显示模式
- 浅色 / 深色 / 跟随系统
- 正楷、行楷、自定义字体
- 四档字号、六种强调色
- 约 3 秒北斗七星启动动画

### 设置中心

- 卡片式分组：AI / 能力 / 外观 / 通用 / 帮助与关于
- 设置搜索
- 显示 DeepSeek 余额与连接状态
- 多 Provider / 多 Key 管理，切换后自动应用 Base URL、Key、模型
- 手势导航开关
- 预加载星月命途开关
- 自动检查更新，可关闭

### 其他

- 设备命令（实验）：AI 提出 shell 命令，用户确认后以 Root / Shizuku 执行
- 诊断信息页：版本、存储、会话规模、Key 状态、崩溃日志
- 桌面小组件：新对话 / 继续上次对话
- 快捷设置磁贴
- 每日提醒
- 网络诊断、崩溃日志

---

## 技术栈

| 层 | 技术 |
|---|---|
| 原生 | Kotlin 1.9.24，Gradle 8.7，AGP 8.5.2，compileSdk / targetSdk 34，minSdk 26 |
| 网络 | OkHttp 4.12.0，原生 SSE 逐行解析后回推 WebView；流式 multipart 上传 |
| 前端 | WebView + 本地 HTML/CSS/JS/SVG，无框架；独立模块化脚本 |
| 安全 | 内置提示词加密为 int 数组；应用锁 SHA-256 加盐；API Key 走 Android Keystore |
| 系统能力 | TextToSpeech、SpeechRecognizer、Photo Picker、FileProvider、LocationManager、ActivityResult、ForegroundService、WakeLock、Shizuku API 12.2.0、可选 Root |
| 存储 | localStorage + 原生 SharedPreferences；图片存应用私有目录 |
| 构建 | `./gradlew :app:assembleDebug` / `:app:assembleRelease` |

### 架构要点

- 流式请求不经过 WebView 网络层：JS 把 URL、鉴权、请求体交给原生，Kotlin 用 OkHttp 读取 SSE，再批量回推 `window.__onStreamChunk`，避开 `file://` 流缓冲。
- 长列表懒渲染，默认最近 60 条；流式期间纯文本增量渲染，结束后才做 Markdown 解析。
- 手势带 watchdog 和全局复位，避免被系统边缘返回手势截断后卡死。
- release 使用独立 keystore 与 V2 + V3 签名。

---

## 下载

- 正式签名版：GitHub Releases → `yaoguang-v4.1.3-release.apk`
- release 签名与 debug 不同，不能直接覆盖安装 debug 版；请先导出备份再卸载旧版

## 构建

```bash
# 需要 JDK 17、Android SDK（compileSdk 34）
./gradlew :app:assembleDebug    # debug
./gradlew :app:assembleRelease  # 正式签名版，需要 keystore.properties
```

arm64 开发机：Android SDK 的 AAPT2 只有 x86_64 版本。仓库 `gradle.properties` 里的
`android.aapt2FromMavenOverride=/opt/aapt2shim/aapt2` 用于 arm64 + qemu 环境；
普通 x86_64 电脑请删除该行。

---

## 数据与隐私

- 开发者不收集、不上传任何数据
- API Key、对话、角色卡、记忆只保存在本机
- 请求与附件会发送到用户配置的 DeepSeek API
- 卸载会删除本地数据，请先导出备份
- 私密对话只保证本机不留痕，不改变服务端链路

详细说明见 [PRIVACY.md](PRIVACY.md) 与 [docs/使用说明.md](docs/使用说明.md)。

## 免责声明

本项目为第三方客户端，与杭州深度求索人工智能基础技术研究有限公司无隶属、合作或背书关系，「DeepSeek」商标归其所有者所有。AI 生成内容可能不准确，API 费用与使用风险由使用者承担。设备命令具备 Root / Shizuku 级权限，请只执行你理解的命令。

## 许可与致谢

- 代码：MIT，见 [LICENSE](LICENSE)
- 界面设计参考：DeepSeek chat-demo（MIT）
- 内置字体：霞鹜文楷 Lite（OFL-1.1）、马善政毛笔楷（OFL-1.1）
- 星月命途模板：Operit「星忆」（MIT），已移除宿主依赖与角色绑定
- 作者形象 `author.jpg` 为作者私设，不在 MIT 授权内，未经许可请勿复用
- 详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## 版本规则

功能更新中位 +1（4.1.0 → 4.2.0）；修复末位 +0.1（4.1.0 → 4.1.1）；单位满 10 进一。
`versionCode = major*100 + minor*10 + patch`。

---

## 联系

**QQ：3782073674**
