# 神羽 · 瑶光

**开源、免登录、可独立运行的 DeepSeek 第三方 Android 客户端**

自带 API Key 直连官方接口，无账号、无后端、无云同步；对话与数据只保存在本机。
界面使用 WebView + 手写 HTML/CSS/JS/SVG 实现，原生层用 Kotlin 负责网络流式、附件上传、系统能力与安全。

版本：**3.2.0** ｜ 包名：`com.siyan.shenyu.yaoguang` ｜ 最低 Android 8.0（API 26）｜ 许可：MIT
作者：**siyan** ｜ 详细说明：[docs/使用说明.md](docs/使用说明.md) ｜ 更新记录：[CHANGELOG.md](CHANGELOG.md)

---

## 设置中心

- 卡片式分组：AI / 能力 / 外观 / 通用 / 帮助与关于
- 记忆库新增「星忆」星图视图：自绘 Canvas 星空，一条记忆一颗星，点星查看详情，可切时序列表与搜索
- 顶部个人卡显示 **DeepSeek 余额**（`GET /user/balance`）与连接状态，可手动刷新
- 设置搜索框可按关键词过滤入口

## 功能

**对话**
- 流式输出、Markdown / 代码块、消息复制 / 朗读 / 删除
- 深度思考（低 / 高 / 最高，可拖动滑块）、联网搜索（官方服务端工具，附来源）
- 消息分支：重新生成保留旧回答，`‹ n/m ›` 切换
- 引用回复：长按消息引用，引用内容随请求发送
- 上下文原地压缩：保留最近消息 + 可编辑摘要，条数累计
- 后台继续生成，完成后系统通知（带预览）

**附件与设备**
- 系统相册多选（Photo Picker）、拍照、内置文件浏览器、GPS 定位、语音输入
- 文档走官方 Files API，图片以 `image_url` data URL 发送
- 设备命令（实验）：AI 提出 shell 命令，用户确认后以 Root / Shizuku 执行，危险命令分级拦截

**数据**
- 多会话、置顶、分组、搜索定位与关键词高亮
- 记忆库：AI 自动写入 / 手动管理，注入每次对话
- 角色卡：导入 SillyTavern V1/V2/V3（JSON / PNG）
- 提示词：原生加密内置指令、自定义提示词、私密模式提示词
- 导入官方导出 ZIP、分享链接导入、自有备份导出/导入、导出当前对话 PDF

**隐私与外观**
- 应用锁、伪装外观（计算器 / 浏览器 / 视频播放器，包名不变）
- 私密对话（内存态不留痕）、网络诊断、崩溃日志
- 简体中文 / 繁體中文 / English / 日本語
- 性能 / 标准 / 简洁三种显示模式、浅色 / 深色 / 跟随系统
- 内置正楷、行楷字体，可导入自定义字体；四档字号、六种强调色

## 技术栈

| 层 | 技术 |
|---|---|
| 原生 | Kotlin 1.9.24，Gradle 8.7 + AGP 8.5.2，compileSdk/targetSdk 34，minSdk 26 |
| 网络 | OkHttp 4.12.0，原生 SSE 逐行解析后回推 WebView；multipart 流式上传 |
| 前端 | WebView 加载 `file:///android_asset/web/index.html`，纯 HTML/CSS/JS/SVG，无框架 |
| 安全 | 内置系统指令加密为 int 数组运行时解密；应用锁 SHA-256 加盐存 SharedPreferences |
| 系统能力 | TextToSpeech、SpeechRecognizer、Photo Picker、FileProvider、LocationManager、ActivityResult API、ForegroundService + WakeLock |
| 权限扩展 | Shizuku API 12.2.0（shell）、Root `su`（可选） |
| 存储 | 前端 localStorage；原生 SharedPreferences（`yaoguang_chrome`） |

启动动画使用 CSS `transform/opacity` 时间驱动，适配 60–240Hz；性能模式会降低模糊与阴影开销。

## 下载

- GitHub Releases 提供正式签名 APK（`yaoguang-v3.2.0-release.apk`）
- 正式版使用独立签名，**不能直接覆盖安装 debug 版**；请先导出备份再卸载旧版

## 构建

```bash
# 需要 JDK 17、Android SDK（compileSdk 34）
./gradlew :app:assembleDebug   # 调试版
./gradlew :app:assembleRelease # 正式签名版（需要 keystore.properties）
```

**arm64 开发机注意**：Android SDK 的 AAPT2 只有 x86_64 版本。本仓库 `gradle.properties` 中的
`android.aapt2FromMavenOverride=/opt/aapt2shim/aapt2` 是给 arm64 + qemu 环境用的；
在普通 x86_64 电脑上请删除这一行，改回官方 AAPT2 即可。

> Release 签名需自行配置 `signingConfigs`，仓库不包含任何密钥。

## 安装

- 从 Releases 下载 APK 安装；首次启动需同意用户协议并配置 API Key
- 详细步骤、权限说明与常见问题见 [docs/使用说明.md](docs/使用说明.md)

## 数据与权限

- 不收集、不上传任何数据；API Key、对话、角色卡、记忆均只存在本机
- 卸载会删除本地数据，请先导出备份
- 可选权限：相册、所有文件访问、相机、麦克风、定位、通知；网络为必需
- 私密对话仅保证本机不留痕，请求仍会发送给 DeepSeek API

## 免责声明

本项目为第三方客户端，与杭州深度求索人工智能基础技术研究有限公司无隶属、合作或背书关系，
「DeepSeek」商标归其所有者所有。AI 生成内容可能不准确，API 费用与使用风险由使用者自行承担。
设备命令具备 Root/Shizuku 级权限，请只执行你理解的命令。

## 许可与致谢

- 代码：**MIT**，见 [LICENSE](LICENSE)
- 界面设计 token 参考 [DeepSeek chat-demo](https://github.com/deepseek-ai/chat-demo)（MIT）
- 内置字体：霞鹜文楷 Lite（LXGW WenKai，OFL-1.1）、马善政毛笔楷（Ma Shan Zheng，OFL-1.1），仅 woff2 子集
- 作者形象（`app/src/main/assets/web/author.jpg`）为作者 siyan 的个人设定（私设），**不包含在 MIT 代码许可内**，未经作者同意请勿复用
- 第三方说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)

## 版本规则

功能更新中位 +1（2.8.0 → 2.9.0）；修复/微调末位 +0.1（2.8.0 → 2.8.1）；单位满 10 进一。
`versionCode = major*100 + minor*10 + patch`。
