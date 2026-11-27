# 第三方声明 / Third-party notices

## DeepSeek chat-demo（UI 设计参考）

本项目的配色与界面规格参考自 DeepSeek 官方开源前端 demo：

- 仓库：https://github.com/deepseek-ai/chat-demo
- 许可证：MIT

我们移植了其中的设计 token（`src/app/theme.css` 里的 `--dsw-*` 颜色变量、字号行高、
气泡与输入框尺寸），并用 Jetpack Compose 重新实现，未复制其源代码文件，也未使用其鲸鱼图标
或其他品牌标识。以下为该项目的许可证原文：

```
MIT License

Copyright (c) 2026 DeepSeek

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## 图标

应用图标为本项目自绘的四芒星矢量图（`ic_day_foreground.xml` / `ic_night_foreground.xml` 昼夜两套），未使用 DeepSeek 的任何官方标识。关于页北斗七星为自绘装饰图形；作者 siyan 的头像为其个人设定（私设），经作者本人同意使用。

## 商标

「DeepSeek」是杭州深度求索人工智能基础技术研究有限公司的商标。本项目是第三方客户端，
与 DeepSeek 官方无隶属关系，也不代表官方立场。


## 内置字体

- **LXGW WenKai（霞鹜文楷 / Lite）** — 版权归 LXGW 及原作者，SIL Open Font License 1.1。
- **Ma Shan Zheng（马善政毛笔楷）** — 版权归作者，SIL Open Font License 1.1。

本项目仅打包其 woff2 子集用于界面「正楷 / 行楷」显示，许可证原文见
`app/src/main/assets/web/fonts/OFL-LXGWWenKai.txt` 与 `OFL-MaShanZheng.txt`。

## 角色卡格式

角色卡解析兼容 Character Card V2 / V3 规范（chara_card_v2 / chara_card_v3）与 Tavern V1 字段，
规范由社区维护，本项目只实现导入与展示，不内置任何角色卡内容。


## 记忆星图界面模板

- 来源：Operit「星忆」记忆星图模块（解密产物，随附 MIT LICENSE：`app/src/main/assets/web/xingyi/LICENSE`）
- 使用范围：仅复用其界面、星图渲染与交互模板（`xingyi/` 目录），去除了 Operit 宿主桥与破解/口号文本
- 数据：完全改为读取「神羽·瑶光」本地记忆库（`localStorage: yg.memories`），不连接任何 Operit 服务
- 原模板版权归其作者所有；本项目按 MIT 许可使用并保留原始 LICENSE 文件
