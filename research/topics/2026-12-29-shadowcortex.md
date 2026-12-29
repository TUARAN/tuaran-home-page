---
title: 用一幅动态图回放智能体的工作过程
category: topics
date: 2026-12-29
time: "11:36"
author: TUARAN
tags: [智能体, shadowcortex, OpenTelemetry]
summary: 读取现成的会话日志和调用记录，就能找出反复失败的调用。
tldr: 沿时间轴回看消息传递，还能把一次运行存成离线网页。
topic_type: tech
content_type: archive
assistance: Codex
model: gpt-6.3-astra
review_ready: false
ad_eligible: false
pv: 0
---

不用改智能体的程序，就能看它做过哪些事。

Claude Code 会留下会话日志。LangGraph、OpenAI Agents SDK、CrewAI 等应用接上 OpenTelemetry 后，也会留下调用记录。shadowcortex 读这些现成的记录，把一次运行画成一颗活动的大脑。智能体反复重试、不断启动新的智能体、突然停住或来回传同一句话，图上都会标出来。你能看到时间和 token 花在哪里，再决定要不要按建议修改。

- 智能体里不用另装东西。程序只读已有记录，绝不回写。
- 服务只在本机 `127.0.0.1` 运行，保留名称、计数和时间信息，丢弃提示词、回答和文件正文。没有遥测。
- 运行时只需 Node.js 和浏览器。

浏览器里就能看[一段真实的 LangGraph 运行记录](https://kamatvvineet-vk.github.io/demo/langgraph-run.html)，里面负责编程的智能体一直在重试。也可以试试[让五千个模拟智能体一起活动](https://kamatvvineet-vk.github.io/demo/web/?n=5000&brain=1)。

[原作演示附件](https://github.com/user-attachments/assets/396f53a5-7901-40dd-80b4-29cb7cbffeed)

项目还在早期，版本为 0.1。我们验证过 Claude Code 的实时会话和回放，也通过 OpenTelemetry 接过上述三个框架的真实应用。细节见[架构说明](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/docs/architecture.md)。

## 在本机打开

需要 Node.js 22 或更新版本。

```sh
npx shadowcortex     # 服务地址为 http://127.0.0.1:4777/
```

打开这个地址，在页脚菜单选择 Claude Code 会话或 OpenTelemetry → Live traces。手边没有智能体就选 Simulated swarm，可以模拟 1,000 到 5,000 个智能体。

想一起试试示例应用，可以从源码启动。

```sh
git clone https://github.com/kamatvvineet-vk/shadowcortex && cd shadowcortex
npm install
npm start            # 构建后仍用上面的地址
npm run otel-demo    # 另开终端发送模拟记录，其中有些会反复重试，无需 API 密钥
```

## 怎样看这颗大脑

智能体、工具和文件按用途分布在不同脑区。消息像电脉冲一样沿曲线传递。常走的路越走越粗，渐渐变成金色，闲置的路会慢慢淡去。可以拖动时间轴、回放，也可以实时看。

- 同一次调用失败后，条件没变又一再重试，程序会标出来。它还能发现失控的派生、收到任务后就没了动静的智能体、两个智能体来回传话造成的“抽搐”、重复劳动和反复读取同一文件。可以开桌面或 webhook 提醒。
- 逐一检查记录中的名称后，可以把一次运行存成单个 HTML 文件，分享给别人离线播放。
- 点一个智能体，按时间顺序往回查谁可能影响过它，也能往后追踪，查派生关系、相邻节点和两个智能体之间的最短路径。
- 智能体应用的报告列出常走的路线、各智能体的开销和异常的运行。Claude Code 的报告能跨会话统计 token 用量、工具失败、重试循环和反复出现的工具调用顺序。
- 每条修改建议都附上依据和能复制的片段，比如一条 CLAUDE.md 规则、一个钩子，或一步更省钱的任务分配办法。程序不会自动修改。
- 不用事先指定目标，程序也能找出多名智能体经常重复的一连串动作。
- 绘图用 WebGL2，不支持时改用 Canvas 2D。在苹果 M4 上画五千个智能体，每帧约需 1.5 毫秒。

## 接入自己的智能体

Claude Code 无需配置。在页脚选一次会话，或选 All sessions, last 24 h 查看过去一天的所有会话。带 ● 的还在运行，选 Live 就能跟着看。

LangGraph、OpenAI Agents SDK、CrewAI 以及其他接了 OpenTelemetry 的应用，先把导出地址指向 shadowcortex，再选 OpenTelemetry → Live traces。

```sh
export OTEL_EXPORTER_OTLP_TRACES_ENDPOINT=http://127.0.0.1:4777/v1/traces
export OTEL_EXPORTER_OTLP_TRACES_PROTOCOL=http/protobuf   # 也可用 http/json
```

[示例目录](https://github.com/kamatvvineet-vk/shadowcortex/tree/f341fda75369e0f238f65ddfaadcce15ab4f781e/examples)给这三个框架各准备了一个能运行的小应用。

## 隐私和文档

shadowcortex 只读 Claude Code 日志。读取时留下名字、文件路径、token 数和时间信息，丢弃提示词、回答和文件内容。只有主动打开 webhook 提醒等会外发数据的功能，数据才会离开电脑。[安全说明](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/SECURITY.md)列出了保留哪些数据、存在哪里、存多久。

- [使用指南](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/docs/guide.md)介绍各个视图、提醒、报告、回放、链接参数和快捷键。
- [架构说明](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/docs/architecture.md)介绍实现方式、项目布局和已知限制。
- [事件格式](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/docs/event-format.md)说明新数据源需要提供什么。

## 参与和联系

欢迎报告错误、提建议或接入新数据源。先读[贡献指南](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/CONTRIBUTING.md)，请勿把真实会话日志附在 Issue 里。改动见[更新记录](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/CHANGELOG.md)。

有问题、想法或错误报告，可以开 Issue 或写信给 kamatvvineet@gmail.com。要私下报告安全问题，请看[安全说明](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/SECURITY.md)。

[MIT 许可](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/LICENSE) © 2026 Vineet Kamat

## 原作与许可

转译自原作，非站内原创。Vineet Kamat，[《shadowcortex》](https://github.com/kamatvvineet-vk/shadowcortex)，[英文说明版本](https://github.com/kamatvvineet-vk/shadowcortex/blob/f341fda75369e0f238f65ddfaadcce15ab4f781e/README.md)日期为 2026 年 12 月 20 日。

原作演示附件两次连接超时，未能另存，保留上方附件链接和两处在线演示。

```text
MIT License

Copyright (c) 2026 Vineet Kamat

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
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
