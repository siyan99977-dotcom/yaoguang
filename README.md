# 神羽 · 瑶光

> 神羽系列独立子项目 · 北斗第七星
> 桂棹兮兰桨，击空明兮溯流光；渺渺兮予怀，望美人兮天一方

版本：**1.2.1** ｜ 包名：`com.siyan.shenyu.yaoguang` ｜ 最低 Android 8.0

---

## 版本规则

- 大功能：中位 +1（如 1.1.0 → 1.2.0）
- 优化 / 微调 / 修 bug：只加末位 +0.1（如 1.2.0 → 1.2.1）
- 单个位满 10 进一（末位 0–9，到 10 进位到中位；中位同理，中位满 10 进到主位）

## 这是什么

一个**开源、免登录**的 DeepSeek 第三方 Android 客户端。用户自己填 API Key 直接用，不经过任何中转服务器。

与神羽灵动岛模块（root 原生 ELF）**没有代码或运行时关系**，只是同属一个命名系列。

## 架构：原生壳 + 网页前端

```
Kotlin (约 120 行，只做容器)          assets/web (全部界面与逻辑)
├─ WebView 容器                     ├─ index.html   结构 + 内联 SVG 图标
├─ 系统栏配色 / 刘海与键盘避让      ├─ style.css    两套主题 token + 动画
└─ JS 桥：Android.setDark(bool)     └─ app.js       流式请求、渲染、设置
```

这样做的原因：界面全部由 **HTML + CSS + JavaScript + SVG** 绘制，加动画、改布局不用碰 Kotlin，
也不用重新学 Compose；改完重启 App 就生效。

APK 也因此从 8.2 MB 降到 **2.1 MB**。

### 启动流程

1. 系统启动画面（`core-splashscreen`）：品牌色底 + 四芒星图标，跟随深浅色
2. 等 WebView `onPageFinished` + 这一帧真正绘完才收起，中间不会出现白屏/黑屏
3. 网页里的加载动画（CSS）：四芒星旋转光环 + 呼吸光晕 + 字标，至少停留 380ms 后淡出
4. 进入主界面

## 现在有什么

- **两套 UI**：浅色 / 深色，配色与规格移植自 DeepSeek 官方开源前端 [chat-demo](https://github.com/deepseek-ai/chat-demo)（MIT）
  - 顶栏太阳/月亮 SVG 旋转交叉过渡，一键切换；设置里可选「跟随系统 / 浅色 / 深色」
  - 主题用 CSS 变量 + `data-theme` 属性切换，颜色平滑过渡
- **附件上传**：图片走 canvas 压缩后内联发送；文档（PDF/Word/PPT/文本/表格等）上传到官方 Files API（`POST /files`，PDF/Word/PPT 用 `text_recognition` 解析），聊天请求以 `file_id` 引用；选文件走 WebView 标准文件选择器（`onShowFileChooser`），不再依赖自定义桥
- **原创吉祥物「瑶光小鲸」**：本项目手绘矢量图（仅以鲸鱼为原型，无官方标识），已设为应用图标；设置里新增「关于与致谢」整页，含许可证、第三方致谢与免责声明
- **浅色玻璃修复**：内容区加了环境光渐变，浅色模式下磨砂玻璃终于有东西可折射；玻璃本体更透、高光更强
- **联网搜索**：输入框上方「智能搜索」开关，开启后请求声明官方服务端工具 `deepseek_web_search` / `deepseek_read_url`，模型自行决定是否联网；流式解析 `server_tool_event` 显示「正在搜索…/已阅读」，回答下方给出可点击的「参考来源」卡片
- **液态玻璃悬浮输入框**：输入区脱离文档流悬浮在底部，`backdrop-filter: blur(22px) saturate(180%)` 半透明磨砂 + 内联 SVG 滤镜（`feTurbulence` + `feDisplacementMap` 缓慢漂移）做液态纹理 + 边缘高光/颗粒层；消息列表会根据输入框高度自动留白
- **历史对话界面美化**：抽屉变成悬浮圆角玻璃面板，顶部显示「瑶光 · N 个对话」，会话行圆角、当前会话左侧品牌色标记、副行显示「时间 · 条数」；弹层与全局组件统一圆角
- **整页设置**：从右侧滑入的独立设置页（非弹窗），支持左缘右滑返回、系统返回键返回，滚动时顶栏浮起阴影，条目错峰入场
- **滑动优化**：消息列表平滑滚动、上翻后右下角出现「回到底部」、设置页滚动带惯性
- **消息操作**：每条消息可复制 / 重新生成 / 编辑重发 / 删除；助手消息底部显示「输入 · 输出 tokens · 耗时」
- **图片输入**：系统选择器选图（原生 SAF，无需存储权限），自动缩放到长边 1280、JPEG 压缩后以 base64 发送（仅 deepseek-flash 支持）
- **Token 用量与上下文条**：请求带 `stream_options.include_usage`，输入框上方显示「上下文 xK / 1M」进度条，超 80% 变红
- **模型列表**：启动时拉 `GET /models` 并缓存 24 小时，模型面板显示上下文长度、输入模态、思考档位，并据此限制「添加图片」和「思考强度」选项
- **上下文压缩**：占用 ≥90% 或消息 ≥90 条时，自动调用模型把对话压成 600 字以内摘要，**无缝开一个新会话**（标题带「· 续」），旧会话原样留在历史里；新会话顶部有可展开的「来自上一段对话的摘要」，设置里可开关，上下文条上也有手动「压缩」按钮
- **失败重试**：错误条带「重试」按钮；首包 120 秒超时、流式 90 秒无新内容自动中断
- **Markdown 渲染**：标题、粗体/斜体/删除线、行内代码、围栏代码块（14 行以上自动折叠，带复制按钮）、列表、引用、表格、链接（点击跳系统浏览器）、分隔线；流式中未闭合的代码块也能正确显示
- **历史对话**：搜索框（标题 + 消息全文过滤）、置顶、左侧抽屉列出所有会话（标题取首句、相对时间），可切换、删除（4 秒内可撤销），「开启新对话」一键清空；数据存在本机 `localStorage`，最多 60 个会话
- 对话：流式输出（**原生 OkHttp 推流 + JS 桥**，逐块渲染；WebView 里 `fetch` 会把 SSE 整体缓冲，仅作浏览器预览回退；`[DONE]` 立即收尾、首包 120s 超时、错误体转可读文案），消息淡入上浮动画
- 思考：`reasoning_content` 思维链折叠成「已深度思考（用时 N 秒）」，用 `grid-template-rows` 做展开/收起动画；生成中标题有流光闪烁
- 输入区：圆角输入卡、`深度思考` 开关、模型选择面板、圆形发送/停止按钮；等待时三点呼吸动画
- 可调：API Key、Base URL、模型名、系统提示词、思考开关、思考强度（低 / 高 / 最高）
- 设置存 `localStorage`，不上传、不联网同步

> 关于 UI 来源与商标：见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
> 没有使用官方鲸鱼图标，应用图标是自绘的星形矢量图。

## 用起来

1. 安装 APK
2. 右上角齿轮 → 填 API Key（`sk-…`）
3. 可选：改 Base URL、模型、系统提示词、思考强度、外观
4. 回主界面发消息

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

前端资源在 `app/src/main/assets/web/`，改完重新 `assembleDebug` 安装即可。也可以直接用浏览器打开
`index.html` 调样式（`Android` 桥不存在时会自动跳过）。

## 目录

```
app/src/main/
├── AndroidManifest.xml
├── java/com/siyan/shenyu/yaoguang/MainActivity.kt   WebView 壳
├── assets/web/
│   ├── index.html          结构 + 内联 SVG（太阳/月亮/齿轮/箭头…）
│   ├── style.css           两套主题 token、布局、动画
│   └── app.js              SSE 流式解析、渲染、设置、主题
└── res/                    图标、主题
```

## 配色（取自官方 theme.css 的 --dsw-* token）

| 用途 | 浅色 | 深色 |
|---|---|---|
| 背景 base | `#FFFFFF` | `#151517` |
| 用户气泡 | `#EDF3FE` | `#2C2C2E` |
| 输入框 | `#FFFFFF` | `#2C2C2E` |
| 主色 brand | `#3964FE` | `#5686FE` |
| 主文字 | `#0F1115` | `#F9FAFB` |
| 次文字 | `#61666B` | `#CFD3D6` |
| 描边 l2 | `rgba(0,0,0,.10)` | `rgba(255,255,255,.12)` |

## 竞品调研

见 [docs/竞品调研.md](docs/竞品调研.md)：Chatbox（GPLv3）与 Operit2（AGPLv3）的架构与交互拆解、可借鉴清单、下一步优先级。

## 已知取舍

- 页面以 `file:///android_asset/` 加载，并开启了 `setAllowUniversalAccessFromFileURLs(true)`，
  这样页面才能直接 `fetch` 跨域调用 API（页面内容全部是本地打包的静态文件，不加载任何远程 HTML）。
  如果以后想收严，可以改成 Kotlin 侧转发请求 + JS 桥推送。
- 暂未做 Markdown 渲染、多会话、历史记录。

## 下一步（待定）

- Markdown / 代码块高亮与复制
- 多会话与历史记录
- 模型列表拉取（`GET /models`）
- 打字机光标、消息操作菜单、更细的过渡曲线
