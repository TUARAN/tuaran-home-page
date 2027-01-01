---
title: 用 Blood 搭一个能随时打断的语音助手
category: topics
date: 2027-01-01
tags: [语音助手, Blood, 音频]
summary: 从离线模拟到实时通话，Bloodstream 演示怎样识别轮次、打断播放并回退对话历史。
topic_type: tech
content_type: archive
author: TUARAN
assistance: Codex
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
---

![Bloodstream 的红色波形和水滴标志](/research-media/2027-01-01-bloodstream/bloodstream.png)

**用 [Blood](https://github.com/anomalyco/blood) 开发实时语音智能体。灵感来自 [Pipecat](https://github.com/pipecat-ai/pipecat)。**

[下载](https://github.com/aashsach/bloodstream/releases/latest) · [快速上手](#快速上手) · [对话流程](#对话流程) · [浏览器试验场](#浏览器试验场) · [连续交谈](#连续交谈) · [性能测试](#性能测试) · [功能范围](#功能范围) · [验证](#验证) · [WebSocket 指南](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/websocket.md) · [参与开发](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/CONTRIBUTING.md)

说几句话，停下来听助手回答。它说到一半，你再开口打断它。Bloodstream 会判断什么时候轮到谁说话，边生成语音边播放。你一开口，它就停下来。你可以在自己的 Mac 上运行它，也可以用一个 WebSocket 进程同时处理多场对话。

**先试试离线演示。** 第一个演示用预先写好的脚本模拟各项服务，全程在内存里运行。你用不着麦克风，也不用装 Python 运行环境或申请 API 密钥。

## 快速上手

按设备[下载对应版本](https://github.com/aashsach/bloodstream/releases/latest)，可选搭载苹果芯片的 Mac，以及运行 Linux 的 x86-64 或 ARM64 设备。[核对校验和](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/deploy.md#releases)后解压，进入解压后的目录，运行 `./bloodstream demo`。

想自己从源码编译，需要用 Blood 0.0.28 和一套 C 语言开发工具。首次编译会下载指定版本的 AWS-LC 库，用于 TLS 加密通信。Linux 还需要 libatomic。可以查阅[哪些功能还要用到其他语言和库](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/languages.md)。

```sh
git clone https://github.com/aashsach/bloodstream.git
cd bloodstream
blood pkg fetch
blood build
./bloodstream demo
```

```text
user: Hello
assistant: Hello from Bloodstream
3840 bytes at 24000 Hz
```

这 3,840 字节其实是**一段长 80 毫秒的静音**。模拟语音合成器返回的这段音频，内容事先就确定了。因此你能检查音频经过的每个环节，一直核对到最后一个采样点。

要在浏览器或 Node 里处理音频，运行 `sh wasm/build.sh`，编译出[独立的 WebAssembly 模块](https://github.com/aashsach/bloodstream/tree/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/wasm/)。它能在本地给 PCM 音频重新采样，判断有没有人在说话，还能按脚本运行一个预约助手。WebRTC 通话和连接实际服务商各走各的传输通道。

### 对话流程

[智能体运行环境](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/runtime.md)可以在同一个进程里同时处理聊天和预约。运行 `./bloodstream stream-mock --serve`，聊天连到 `/events`，预约连到 `/booking/events`。就算有一场对话还在等模型答复，另一场对话也能先收到回复。

用[流程管理器](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/flows.md)试一次两轮就能完成的预约。第一轮先选时间，第二轮可以确认，也可以取消。示例自己记录每场对话进行到了哪一步，全程不访问日历。

```sh
./bloodstream flow-demo morning yes
# [confirm] Confirm the morning appointment?
# [booked] Morning appointment booked.

./bloodstream flow-demo afternoon no
# [confirm] Confirm the afternoon appointment?
# [cancelled] Booking cancelled.

./bloodstream flow-demo morning "actually afternoon" yes
# [confirm] Confirm the morning appointment?
# [confirm] Confirm the afternoon appointment?
# [booked] Afternoon appointment booked.
```

要接入实际的文字对话服务，用 `flow-openai`。想在 macOS 上对着麦克风连续交谈，用 `local-openai --booking`。这两种方式都要提供 OpenAI 密钥，也都可能产生费用。最初的 `local-flow` 演示一次只录一句简短的话。

### 浏览器试验场

装好 [uv](https://docs.astral.sh/uv/) 后，在仓库根目录执行一条命令，就能启动本地 WebRTC 服务器并打开浏览器。

```sh
uv run --project bridges --locked --extra webrtc python -m bridges playground
```

想在本地检测人声、离线试用预约功能，可以在启动前运行 `sh wasm/build.sh`，也可以把[编译好的模块](https://github.com/aashsach/bloodstream/tree/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/wasm/)放在 `wasm/bloodstream.wasm`。打开 **Try a booking flow**，依次输入 `morning`、`actually afternoon`、`yes`，也就是先选上午，改到下午，再确认。整个演示都在浏览器里运行，无须拨打电话，也不用访问日历。

选择 **Start call**，允许浏览器使用麦克风，说几句话再停下来。模拟服务器检测到人声就会放一声短提示音。屏幕上的转写文字是预先写好的。你可以观察波形和每轮对话的用时，试试把麦克风静音，或是打断播放。点 **Hang up** 就能释放麦克风。按 Ctrl-C 停止服务器。

[![本地语音试验场显示的脚本对话和每轮用时](/research-media/2027-01-01-bloodstream/playground.png)](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/transports.md#browser-playground)

要直接使用 [OpenAI 的语音对语音服务](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/browser-realtime.md)，先在终端导出环境变量 `OPENAI_API_KEY`，再运行这条命令。输入终端显示的本地访问码。通话一开始，浏览器就会把麦克风录到的音频直接发给 OpenAI。

```sh
uv run --project bridges --locked --extra webrtc python -m bridges playground --realtime
```

想分别挑选语音识别、聊天和语音合成服务，可以把参数换成 [`--live`](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/transports.md#browser-playground)。这两种接入实际服务的方式都可能收费。

### 在 Mac 上听听效果

运行 `./bloodstream local-audio-check`，离线测试 Realtime 的音频通路。它会放一声短提示音，报告麦克风的输入电平，并告诉你播放是否完成。想听自己的声音，可以做一次回声测试。

```sh
./bloodstream local-echo
```

对着麦克风说三秒钟，你就能从默认扬声器里听到自己的声音。再试试 `./bloodstream local`，在录音和播放之间接入模拟服务。你会听到一声短提示音，同时在终端看到预先写好的对话。

这两条命令都用 macOS 的 AudioToolbox 处理音频，录音只保存在内存里。系统询问时，允许终端使用麦克风。每次运行只录一轮，播放完答复就退出。

## 连续交谈

戴上耳机，免得麦克风把助手的声音也录进去。先试 `./bloodstream local-mock`。说几个字，停一下。每当程序检测到一轮发言，就会响一声短提示音。再开口就能打断播放。按 **Ctrl-C** 停止。

要跟实际的语音助手交谈，照着[模板](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/.env.example)在一个不对外公开的 `.env` 文件里设置 `OPENAI_API_KEY`。用 Bash 或 Zsh 在仓库根目录运行以下命令。

```sh
(set -a && source ./.env && ./bloodstream local-openai)
```

**接入实际服务后，程序会把麦克风录音、转写文字和聊天记录发给你所选的服务商，可能产生费用。** 如果一句话说得很长，你还没说完就可能已经开始上传。把 `BLOODSTREAM_MAX_TURNS` 设为 `1`，助手完整回答一次后程序就会退出。程序运行时会读取进程的环境变量。如果已经在当前命令行环境里设好变量，直接运行 `./bloodstream local-openai` 即可。

| 设置 | 默认值 | 什么时候调 |
| --- | --- | --- |
| `BLOODSTREAM_VAD_THRESHOLD` | 600 PCM16 RMS | 周围噪声大就调高，讲话声音轻就调低 |
| `BLOODSTREAM_VAD_END_FRAMES` | 25 × 20 毫秒 | 如果你稍微停顿一下助手就插话，把这个值调大 |
| `BLOODSTREAM_MAX_TURNS` | 0 | 可以限制本地完成的对话轮数，保留零就会一直听下去 |

## 怎样搭配语音服务

| 想做什么 | 怎么运行 |
| --- | --- |
| 决定多轮对话每一步往哪里走 | [流程管理器、工具处理程序和预约示例](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/flows.md) |
| 在浏览器里用 OpenAI 直接进行语音对话 | [`playground --realtime`](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/browser-realtime.md) |
| 在 macOS 上用 OpenAI 直接进行语音对话 | [`./bloodstream local-realtime`](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/realtime.md)，使用 macOS 的回声消除功能，还可按语义判断说话人有没有讲完 |
| 在 macOS 上持续转写 | [`./bloodstream local-transcribe`](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/realtime.md#transcription) |
| 混用不同厂商的语音服务 | [识别可选 Deepgram 或 OpenAI，合成可选 Cartesia、ElevenLabs 或 OpenAI](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/providers.md)。聊天由 OpenAI 负责。 |
| 同时处理多路通话 | [`./bloodstream stream-mock --serve --vad`](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/websocket.md#concurrent-sessions)，或用 `stream-openai` 接入选好的服务商 |
| 接通浏览器、房间或电话 | [WebRTC、LiveKit、Twilio 和 SIP/RTP 桥接程序](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/transports.md) |
| 在原生程序里检测人声 | [安装 Silero](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/native-vad.md)，在 macOS 上运行 `./bloodstream local-mock --silero` |
| 过滤室内录音里的杂音 | [带回声消除和噪声抑制功能的 Silero 麦克风客户端](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/dsp.md) |

原生服务器不装 Python 也能运行。桥接程序、Silero 客户端和 [OpenTelemetry 导出工具](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/telemetry.md)都是可选的 Python 工具。容器、访问控制和正式版编译方法见[部署说明](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/deploy.md)。

## 一轮对话里发生了什么

![一轮对话从 16 千赫的 PCM 音频开始，经语音识别、结合对话历史生成回复和语音合成，最后以 24 千赫播放。](/research-media/2027-01-01-bloodstream/turn.svg)

[voicecore](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/core/package.blood) 是一个可复用的 Blood 软件包，包含帧类型、音频处理、模拟服务和流水线。[并发处理指南](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/pipeline.md)介绍怎样用容量有限的队列让各个环节并发工作，以及怎样把数据同时分发给多个并行分支。

[基本流水线](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/core/pipeline/pipeline.blood)只要一行代码就能写完。

```blood
pub fn voice() -> Pipeline { Pipeline { stages: [.STT, .LLM, .TTS] } }
```

| 环节 | 输入 | 输出 |
| --- | --- | --- |
| 语音识别 | 单声道 PCM16 音频 | 用户这轮发言的转写文字 |
| 语言模型 | 转写文字和这场对话的历史记录 | 助手的文字答复 |
| 语音合成 | 助手的答复 | 供播放的单声道 PCM16 音频 |

[流式会话](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/app/streaming/session.blood)能同时录音、聊天和合成语音。程序把录完的音频片段送去转写，模型每生成一点新文字，程序就读一点。模型还在往下写时，开头的短语已经开始合成语音了。语音活动检测（VAD）用 60 毫秒来判断人声有没有响起，还会往前多留最多 200 毫秒的录音。

你一开口，[本地循环](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/app/streaming/microphone.blood)就会停止播放队列里的音频，取消尚未完成的请求。下次发给模型的提示里只会放入已经说完的一问一答。聊天模式保留最近 12 组问答。[对话流程](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/flows.md)允许你设置历史记录的容量上限，并把每次工具调用和对应结果一起保留。即使取消了请求，服务商也可能已经为它消耗了一些词元。

三种传输方式使用同一套帧类型。[内存传输](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/core/memory/memory.blood)用有容量上限的队列，[本地音频](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/app/transports/local/audio.blood)每次采集 20 毫秒的声音，[WebSocket](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/app/transports/websocket/session.blood)则按节奏分块发送音频，每块最长 40 毫秒。

#### 自己编写服务或处理器

选一个[服务接口](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/core/contracts.blood)，用 Blood 的层（layer）来实现它。最简短的示例见[模拟服务](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/core/mock/mock.blood)。在 [main.blood](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/app/main.blood) 的 `provide` 块里绑定你写的层，另外两项服务继续用模拟版本。遇到错误时返回 `services.Failure`，附上可以安全展示给客户端的消息。

要对帧做变换，用 [`processors.Stage.Map`](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/core/processors/processor.blood)。流水线从 `Start` 开始，下行帧按各环节的顺序走，上行帧按相反顺序走，遇到 `End` 或 `Cancel` 就关闭。处理数量有限的一批数据时，`memory.run` 会在下游来不及处理时让上游放慢速度。如果自己管理队列，队列已满或已关闭时，`offer` 会返回 false。遇到队列已满，先取出积压的数据再重试。

## 功能范围

你可以选用把识别、聊天和合成分开的流水线，也可以直连 OpenAI Realtime，用语音输入，直接得到语音答复。

| 项目 | 目前能做什么 | 现有限制 |
| --- | --- | --- |
| 流水线 | 帧按序传递、反向路由、限制队列容量、打断答复、回退历史记录 | 同一场对话一次只能处理一个答复 |
| [智能体运行环境](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/runtime.md) | 为每场对话设置截止时间，推迟执行工具，拒绝过期结果，结束前处理完积压任务 | WebSocket 提供聊天和预约示例两种路由。自定义流程图要用 Blood API。 |
| 本地音频 | 在 macOS 上持续处理麦克风和扬声器队列，根据声音能量检测人声，允许插话打断 | 原生模式使用默认设备。可选用数字信号处理客户端消除回声。 |
| WebRTC | 浏览器音频、SmallWebRTC 信令和 RTVI 语音事件 | 使用本地 Python 桥接程序，最多接入 16 个音频对端，ICE 只用主机候选地址 |
| WebSocket | 原始 PCM 或 Protobuf 数据，手动标明或自动判断发言轮次，流式传输音频 | 同时服务多场会话需要使用流式模式并加上 `--serve` |
| Protobuf | 音频、文本、转写、消息和打断帧 | 轮次控制使用纯文本 |
| 服务商 | OpenAI Realtime、OpenAI HTTP、Deepgram、ElevenLabs、Cartesia 和模拟服务 | 逐级处理时，语音识别按片段转写。直连 Realtime 时保持套接字长连接。 |
| 音频 | 单声道 PCM16 可在 8 至 48 千赫之间重新采样 | 原始音频输入要求 16 千赫，语音播放用 24 千赫 |

一段话说得很长，等程序攒够至少五秒的录音，它就会在第四秒附近找一段 20 毫秒的安静间隔，把录音切开。各段单独转写，恰好落在切分处的词可能会听错。可选的电话桥接程序每个只能处理一路通话。

### 通过服务器发送一个 WAV 文件

在一个终端里启动 `./bloodstream echo`。另开一个终端，发送一个时长不超过 60 秒、采样率为 16 千赫的单声道 PCM16 WAV 文件。

```sh
uv run --no-project --with 'websockets>=15' python examples/turn.py input.wav echo.wav --echo
```

想收到合成的语音答复，改用 `./bloodstream stream-mock` 或 `./bloodstream stream-openai`，并去掉 `--echo`。OpenAI 模式会把音频和对话数据发给指定的服务商，可能产生费用。凭据、模型、命令和网络传输格式见 [WebSocket 指南](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/websocket.md)。

## 性能测试

在 [v0.4 负载测试](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/load.md)中，一个 Bloodstream 进程同时服务了 **1,000 场 WebSocket 会话**。这一组共进行了 5,000 轮对话，每一轮都完整送达了 240 毫秒的语音答复。测试程序一次最多建立 32 个连接。另一次[打断测试](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/load.md#interruptions)中，服务器在 0.09 毫秒内确认收到了 99% 的打断请求。

| 已连接的客户端数 | 首段音频用时的第 50 / 第 99 百分位 | 服务器每轮占用的 CPU 时间（毫秒） | 采样测得的常驻内存峰值 |
| ---: | ---: | ---: | ---: |
| 10 | 0.53 / 1.08 毫秒 | 0.480 | 5.77 MiB |
| 100 | 2.24 / 4.02 毫秒 | 0.236 | 10.45 MiB |
| 500 | 3.02 / 9.25 毫秒 | 0.109 | 31.28 MiB |
| 1,000 | 3.70 / 17.07 毫秒 | 0.085 | 57.22 MiB |

[三款引擎的对比测试](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/benchmarks.md#v04-three-engine-results)给每场会话各开一个进程，给 900 轮对话计了时。同时运行四场流式会话时，收到首段音频所需时间的中位数，**Bloodstream 为 0.289 毫秒**，Flowcat 为 0.350 毫秒，Pipecat 为 1.431 毫秒。Bloodstream 每轮占用 0.663 毫秒的 CPU 时间，各进程的常驻内存合计为 22.94 MiB。分开看各次试验，Bloodstream 和 Flowcat 测出的中位数范围有重叠。两组测试都在本地模拟服务，没有把模型推理和实际音频设备的录放算进去。

## 验证

运行 `blood test` 执行原生测试。[回环测试](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/examples/check_loopback.py)用 Python WebSocket 客户端和 Protobuf 参考绑定，检查编译出的程序能否与它们正常通信。

| 检查项目 | 通过测试的内容 |
| --- | --- |
| [流水线](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/core/pipeline/pipeline_tests.blood) | 帧在两个方向上的顺序、容量只有一帧的队列、取消任务、结束前处理完积压任务、回退记录 |
| [智能体运行环境](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/examples/check_runtime.py) | 聊天与预约同时进行、模型超时、回退、取消、打断后重新开始预约 |
| [就绪状态](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/examples/check_readiness.py) | 缓冲的输入、不完整的帧、空闲时握手、工具唤醒、独立的播放计时器 |
| [音频](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/core/audio/audio_tests.blood)和[设备](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/app/transports/local/audio_tests.blood) | WAV 文件头、不完整的数据块、时间戳、模拟麦克风和扬声器故障 |
| [网络传输格式](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/app/serializers/protobuf_tests.blood) | 明确设为零的时间戳、空的打断帧、格式错误的输入 |
| [原生回环](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/examples/check_loopback.py) | 回传的 WAV 与原文件逐字节相同，Python 端用 Protobuf 往返传输，按节奏输出，关闭监听器 |
| [OpenAI 适配器](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/app/services/openai/provider.blood) | 模拟服务返回 HTTP 429 后恢复，随后完成两轮共享历史记录的对话 |

[流式测试](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/examples/check_streaming.py)让聊天响应一直保持打开状态，直到客户端收到 PCM 音频。它还会验证能否取消停滞的转写请求，以及重试之后的对话记录是否正确。这些测试用模拟服务离线运行。[麦克风测试](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/app/streaming/session_tests.blood)用的也是模拟设备。

另外还做了几项基本功能测试，包括在 macOS 上用真实硬件完成三秒钟的回声测试，以及用合成语音跟 OpenAI 完成一轮流式对话。在后一次测试中，接入实际服务的客户端等了 **3.79 秒**收到第一段 PCM 音频，到 **5.04 秒**时收齐了整段长 1.2 秒的答复。这只是一次观测，从 `turn_end` 开始计时。另一次直连 Realtime 的测试发送了一句合成语音，收到了 31,200 字节的音频。在 Mac 本地测试扬声器时，打开语音处理功能，轻声播放了一句合成语音。播放期间采集到的音频帧，没有一帧达到能量检测器默认的触发门槛。这些检查没有衡量换个房间或换台设备会对交谈质量产生什么影响。

```sh
blood check
BLOOD_NO_VERDICT_CACHE=1 blood test
blood lint
blood build
uv run --no-project --with 'websockets>=15' python -B examples/check_streaming.py
uv run --no-project --with 'websockets>=15' python -B examples/check_sessions.py
uv run --no-project --with 'websockets>=15' python -B examples/check_providers.py
uv run --no-project --with 'websockets>=15' python -B examples/check_realtime.py
python3 -B examples/check_flows.py
uv run --no-project --with websockets==15.0.1 python -B examples/check_runtime.py
```

要运行 Protobuf 检查，参见[互操作性指南](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/docs/websocket.md#interoperability-checks)。

## 参与开发

遇到了丢帧、答复迟迟不来，或是助手无缘无故被打断？可以[提交能复现问题的例子](https://github.com/aashsach/bloodstream/issues/new/choose)，也可以[补一项回归测试](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/CONTRIBUTING.md)。公开分享示例时，请使用合成音频。

---

Bloodstream 采用 [MIT 许可证](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/LICENSE)发布。改编自上游项目的材料，包括 Protobuf 网络传输格式定义，都保留了原有的 [BSD 两条款许可声明](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/THIRD_PARTY_NOTICES)。

## 原作与许可

Aashraya Sachdeva，[Bloodstream](https://github.com/aashsach/bloodstream/blob/341d0df3a0d56ae7a271f9abfad8b14fe2ffdbb6/README.md)，原文版本日期 2026-12-31。转译自原作，非站内原创。

```text
MIT License

Copyright (c) 2026 Aashraya Sachdeva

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
