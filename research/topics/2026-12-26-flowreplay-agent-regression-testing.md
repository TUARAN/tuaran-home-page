---
title: FlowReplay：在工具边界录制和回放 AI 智能体，按调用决策做回归测试
category: topics
date: 2026-12-26
time: 11:10
tags: [FlowReplay, AI 智能体, 回归测试, 工具调用, 录制回放, Python, Rust, 开源]
topic_type: product
subjects: [ai_dev]
content_type: guide
summary: 2026 年 12 月 26 日的舆情事件列表第 13 条是“FlowReplay——记录并回放 AI 智能体工具调用”，对应 GitHub 仓库 Gonzaa21/flowreplay。它是一个面向 AI 智能体的回归测试工具：录制发生在工具边界，回放时模型照常运行，工具返回录制内容，断言检查智能体调用了哪个工具、传了哪些字段、顺序如何。以下根据仓库 README 介绍它解决的问题、安装方法、基本用法、匹配规则和当前限制。
tldr: FlowReplay 把录制放在工具边界：录制时工具真实执行，回放时模型实时运行、工具返回录制结果，因此改写提示词措辞不会让整段对话失配。Python SDK 用 @record_tool、record_session 和 replay_session 接入，命令行提供 record、replay、list、show、diff。匹配规则写在 flowreplay.toml，strict 比较除忽略字段外的所有字段，fuzzy 只比较 required 字段并忽略大小写和多余空格。它目前是 v0.1 MVP 开发阶段，只支持同步工具，工具内部再调用的工具不会被录制，assert_calls 只比较列出的字段。许可证 MIT，截至 2026-12-26 仓库有 1 个 star。
author: TUARAN
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

改了一句提示词，智能体的回答措辞变了，但调用的工具和参数没变。如果回归测试比对的是整段对话文本，这次运行就会被判为失败。FlowReplay 的做法是只比对工具调用。2026 年 12 月 26 日，站内舆情事件列表第 13 条是“FlowReplay——记录并回放 AI 智能体工具调用”，对应仓库 [Gonzaa21/flowreplay](https://github.com/Gonzaa21/flowreplay)。[1]

截至 2026-12-26，仓库有 1 个 star，许可证为 MIT，创建于 2026 年 12 月 21 日。[2] README 顶部写明状态是“v0.1 — MVP in development”，API 可能变化。[1]

## 它解决什么问题

README 写道，多步智能体的失败方式很难复现。现有的录制回放磁带（cassette）适合确定性运行，但遇到下面几种情况就会失效：[1]

- 改了提示词里的一句话，整段对话记录就对不上了。
- 智能体稍微调整了某个工具的参数。
- 工具有副作用，不能重新执行。

FlowReplay 的思路是在工具边界录制。模型实时运行，工具返回录制下来的结果。断言针对智能体做出的决定：调用了哪个工具、带了哪些字段、顺序如何。[1]

<figure class="research-inline-diagram">
<svg viewBox="0 0 760 220" role="img" aria-label="FlowReplay 在工具边界录制的示意">
<text x="380" y="30" text-anchor="middle" font-size="14" font-weight="600">回放时模型实时运行，工具返回录制结果</text>
<g font-size="12" text-anchor="middle">
<rect x="30" y="70" width="110" height="50" rx="8" fill="#E6F1FB" stroke="#185FA5"/><text x="85" y="100">模型</text>
<rect x="190" y="70" width="150" height="50" rx="8" fill="#FBE3DA" stroke="#D85A30"/><text x="265" y="92">工具 search</text><text x="265" y="110">返回录制结果</text>
<rect x="390" y="70" width="110" height="50" rx="8" fill="#E6F1FB" stroke="#185FA5"/><text x="445" y="100">模型</text>
<rect x="550" y="70" width="170" height="50" rx="8" fill="#FBE3DA" stroke="#D85A30"/><text x="635" y="92">工具 create_order</text><text x="635" y="110">返回录制结果</text>
</g>
<g stroke="#555" stroke-width="1.5">
<line x1="140" y1="95" x2="188" y2="95"/><line x1="340" y1="95" x2="388" y2="95"/><line x1="500" y1="95" x2="548" y2="95"/>
</g>
<text x="380" y="160" text-anchor="middle" font-size="12">断言：调用了哪些工具、字段是什么、顺序如何</text>
<text x="380" y="190" text-anchor="middle" font-size="12">依据仓库 README 的示意图整理 [1]</text>
</svg>
<figcaption>图 1：FlowReplay 回放时的执行方式 [1]。</figcaption>
</figure>

## 怎么安装

从源码安装需要 Python 3.11 以上和稳定版 Rust：[1]

```bash
pip install -e "./sdk[dev]"
cargo install --path .
python examples/demo.py   # 录制、回放、故意改坏智能体、对比差异
```

从 release 安装时，在 [Releases](https://github.com/Gonzaa21/flowreplay/releases) 下载对应系统的二进制文件，改名为 `flowreplay`（Windows 为 `flowreplay.exe`）并加入 PATH，Linux 上先执行 `chmod +x flowreplay`。然后安装 SDK：[1]

```bash
pip install "git+https://github.com/Gonzaa21/flowreplay.git@v0.1.0#subdirectory=sdk"
```

## 基本用法

在需要录制的工具函数上加 `@record_tool`，用 `record_session` 录制，用 `replay_session` 回放：[1]

```python
from flowreplay import record_session, record_tool, replay_session

@record_tool
def search_products(query: str) -> list[dict]:
    ...

with record_session("checkout-flow"):   # 工具真实执行
    run_agent("I want two black t-shirts")

with replay_session("checkout-flow") as session:   # 工具返回录制内容
    run_agent("I want two black t-shirts")
    session.assert_calls([("search_products", {"query": "black t-shirt"})])
```

如果智能体没有按录制的顺序完成录制的调用，回放就会失败。[1]

对会改变状态的工具，`@record_tool(effect=fn)` 会在录制和回放时运行 `fn(state, args, result)`，之后可以对 `session.state` 做断言。[1]

命令行用法：[1]

```bash
flowreplay record checkout-flow -- python my_agent.py
flowreplay replay checkout-flow -- python my_agent.py
flowreplay list
flowreplay show checkout-flow
flowreplay diff checkout-flow checkout-flow@replay
```

`record` 和 `replay` 会覆盖会话模式和名称，所以要配合只打开一个会话的脚本使用。[1]

## 匹配规则与回放细节

- 匹配规则写在 `flowreplay.toml`。`strict` 比较除 `ignore` 之外的所有字段；`fuzzy` 只比较声明过的 `required` 字段，并忽略大小写和多余空格。[1]
- 回放默认使用最近一次成功的录制，并打印它的运行 id。要指定某一次录制，用 `replay_session(name, run=ID)` 或 `flowreplay replay NAME --run ID -- ...`。[1]
- 参数和结果以 JSON 存储。其他类型可以用 `@record_tool(encoder=..., decoder=...)`；没有 `decoder` 时，回放返回普通的 JSON 值。[1]
- 安全方面，回放开始后，在会话之外调用工具会抛出异常而不执行，直到开始一次录制。第一次回放之前发生的调用不受这一保护，README 建议在 CI 中设置 `FLOWREPLAY_MODE=replay`。[1]

## 接入真实模型

`examples/llm_agent.py` 用真实模型运行商店智能体示例。配合本机运行的 [Ollama](https://ollama.com/download) 可以免费使用：[1]

```bash
ollama pull qwen3:8b
pip install openai
python examples/llm_agent.py record
python examples/llm_agent.py replay              # 通过
python examples/llm_agent.py replay --reworded   # 换了措辞，决策相同：应当通过
python examples/llm_agent.py replay --changed    # 改成订 3 件：失败
flowreplay diff checkout-llm checkout-llm@replay
```

`openai` 包在这里只作为客户端，默认设置下请求发往本机的 Ollama。可以通过 `LLM_BASE_URL`、`LLM_MODEL`、`LLM_API_KEY` 指向任何兼容 OpenAI 接口的服务。[1]

README 提醒，回放时仍然会调用模型，只是工具被录制内容替代；即使 temperature 设为 0，模型在不同运行之间也可能有差异。[1]

## 适合谁

适合在开发带工具调用的 AI 智能体、需要在改提示词或换模型后检查智能体行为是否变化的开发者。它比对的是工具调用的决策，适合那些回答措辞可以变化、但调用顺序和关键参数应当保持稳定的流程，例如示例中的商品搜索和下单。

## 限制

- 成熟度：README 标明 v0.1 MVP 开发中，API 可能变化。仓库创建于 2026 年 12 月 21 日，star 很少。[1][2]
- 只支持同步工具，不支持异步工具。[1]
- 在另一个工具内部调用的工具不会被录制。[1]
- 录制到的错误在回放时以 `ToolError` 抛出。[1]
- `assert_calls` 只比较列出的字段，多出来的参数不会被发现。[1]
- 回放仍依赖模型输出，模型本身的随机性可能导致同一录制在不同回放中结果不同。[1]
- 项目状态表写明，Web UI 和云端不在 v0.1 范围内。[1]
- 以上功能描述来自仓库 README，本次没有在本机安装运行。

## 主要来源

资料核对至 2026-12-26（北京时间）。

1. [GitHub：Gonzaa21/flowreplay README](https://github.com/Gonzaa21/flowreplay)，2026-12-26 读取。
2. GitHub API：仓库 star 数、许可证与创建时间，2026-12-26 读取。
3. [GitHub：FlowReplay MVP 规格 docs/SPEC.md](https://github.com/Gonzaa21/flowreplay/blob/main/docs/SPEC.md)。

持续验证：后续版本是否支持异步工具；API 是否在正式版前发生变化。
