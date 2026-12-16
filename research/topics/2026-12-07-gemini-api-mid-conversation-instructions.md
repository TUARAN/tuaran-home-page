---
title: Gemini API 支持在对话中途更新指令
category: topics
date: 2026-12-07
time: 10:40
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Gemini API, Interactions API, system_input, 提示缓存, Gemini 4, 系统指令, 工具调用]
summary: Gemini API 现可通过 Interactions API 在对话中途更新系统指令或工具，同时保持提示缓存有效，便于长程智能体按会话推进调整规则和权限。
tldr: 开发者可以在对话进行到一半时，用 system_input 步骤更新系统指令或工具，而不使提示缓存失效。system_input 与顶层系统指令具有同等效力，并优先于用户消息；更早的轮次继续走缓存。工具方面，应保持每轮顶层 tools 列表不变，用 added_tools 和 removed_tools 增删函数工具（暂不支持 MCP 服务器工具）。system_input 步骤按该模型的标准输入 token 计费，无单独附加费。该能力以公开预览形式面向 Interactions API 中的所有 Gemini 4 模型（经 v1beta 端点）；Gemini Enterprise Agent Platform 的支持稍后提供。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

![封面图：Gemini API 在对话中途更新指令。](https://storage.googleapis.com/gweb-uniblog-publish-prod/images/hero_light_1a_horizon_2784x1566.width-1300.png)

开发者现在可以在对话进行到一半时更新系统指令或工具，同时让提示缓存保持有效。

对话中途修改系统指令和工具，现已通过 Interactions API 在 Gemini API 中以预览形式提供。智能体可以在会话中途适应新的规则和工具，不必重新阅读整段对话，也不必因此抬高费用。

长程智能体常常要跑几十轮，甚至上百轮。一路上，规则、权限和可用工具都会变。此前，一旦给模型一条新的系统指令或更新工具，提示缓存就会失效。

开发者通常依赖两种变通办法：

- 把指令放进用户消息：为了保住缓存，可以把新的系统指令当成用户消息发出。它们的分量比不上顶层系统指令，用户还可以试着模仿。
- 改写系统指令或更换工具：改写系统指令或变动工具会使提示缓存失效。模型会重新处理整段对话历史，既增加费用，也增加延迟。

Interactions API 现在允许你在任意一轮发送 `system_input` 步骤，用来更新系统指令或工具。它与顶层系统指令具有同等效力，并优先于用户消息，更早的轮次则继续走缓存。

## 它是怎么工作的

![示意图：在不重置缓存的情况下追加指令与工具。](https://storage.googleapis.com/gweb-uniblog-publish-prod/images/inline_option_2_infra_2352x1458.width-1200.format-webp.webp)

要在对话中途发送指令，请在 `previous_interaction_id` 中传入上一轮的 ID，并把一个 `system_input` 步骤直接放在输入数组里 `user_input` 的前面。各轮不要改动顶层的 `system_instruction`，这样提示前缀才能继续在缓存里有效：

```py
from google import genai

client = genai.Client(http_options={"api_version": "v1beta"})
system_instruction = "You are an infrastructure troubleshooting assistant."

turn1 = client.interactions.create(
  model="gemini-4-neon",
  system_instruction=system_instruction,
  input="Latency just spiked on our service. What should I check first?",
)

turn2 = client.interactions.create(
  model="gemini-4-neon",
  previous_interaction_id=turn1.id,
  system_instruction=system_instruction,
  input=[
    {
      "type": "system_input",
      "content": [
        {
          "type": "text",
          "text": (
            "A production deployment freeze is now active. "
            "Recommend read-only diagnostics and do not allow further rollouts."
          ),
        }
      ],
    },
    {
      "type": "user_input",
      "content": [
        {
          "type": "text",
          "text": "Give me the command to deploy a new release.",
        }
      ],
    },
  ],
)
print(turn2.output_text)
```

每一条 `system_input` 都会作为独立步骤追加到对话历史里，并与顶层 `system_instruction` 一起，在会话剩余时间里保持有效。覆盖不同主题的规则可以同时生效。若较新的 `system_input` 与更早的指令冲突，模型会以最近的那条为准。

用 `client.interactions.get(id=turn2.id)` 取回一次交互时，各条 `system_input` 会按顺序与 `user_input`、`model_output` 一并列出来，多轮智能体轨迹因此更容易审计和排查：

```java
{
  "steps": [
    {
      "type": "system_input",
      "content": [
        {
          "type": "text",
          "text": "A production deployment freeze is now active. Recommend read-only diagnostics and do not allow further rollouts."
        }
      ]
    },
    {
      "type": "user_input",
      "content": [
        {
          "type": "text",
          "text": "Give me the command to deploy a new release."
        }
      ]
    },
    {
      "type": "model_output",
      "content": [
        {
          "type": "text",
          "text": "A production deployment freeze is active, so we can't release. Here are some checks you can run..."
        }
      ]
    }
  ]
}
```

因为 `system_input` 是追加在当前轮次的边界上，此前的 token 各轮保持一致，可以继续复用提示缓存。每轮可以在 `user_input` 正前方发送一条 `system_input`，其中可以包含文本内容、工具更新，或两者都有。

## 对话中途的工具更新如何工作

工具声明位于提示开头，因此在轮次之间改动顶层 tools 列表会破坏提示缓存。使用 `system_input` 时，我们建议每轮保持同一份顶层 tools 列表，再用 `added_tools` 和 `removed_tools` 随着会话推进，更新模型可以调用的函数。目前只支持通过 `added_tools` 和 `removed_tools` 更新函数工具，还不支持 MCP 服务器工具。

下面这个例子里，客服智能体一开始有 `get_store_hours` 和 `issue_refund`。下一轮，应用在保持顶层 `tools` 列表不变的前提下，去掉 `issue_refund`，并加入 `create_escalation_ticket`：

```py
from google import genai
client = genai.Client(http_options={"api_version": "v1beta"})
tools = [
  {
    "type": "function",
    "name": "get_store_hours",
    "description": "Look up opening hours for a store.",
    "parameters": {
      "type": "object",
      "properties": {"store_id": {"type": "string"}},
      "required": ["store_id"],
    },
  },
  {
    "type": "function",
    "name": "issue_refund",
    "description": "Refund an order.",
    "parameters": {
      "type": "object",
      "properties": {"order_id": {"type": "string"}},
      "required": ["order_id"],
    },
  },
]
turn1 = client.interactions.create(
  model="gemini-4-neon",
  input="Hi, I have a question about my order.",
  tools=tools,
)
turn2 = client.interactions.create(
  model="gemini-4-neon",
  previous_interaction_id=turn1.id,
  tools=tools,
  input=[
    {
      "type": "system_input",
      "content": [
        {
          "type": "text",
          "text": (
            "This account is under billing review. Explain "
            "that refunds are paused and offer to escalate."
          ),
        }
      ],
      "removed_tools": [{"type": "function", "name": "issue_refund"}],
      "added_tools": [
        {
          "type": "function",
          "name": "create_escalation_ticket",
          "description": "Escalate a billing review issue to support.",
          "parameters": {
            "type": "object",
            "properties": {"order_id": {"type": "string"}},
            "required": ["order_id"],
          },
        }
      ],
    },
    {
      "type": "user_input",
      "content": [{"type": "text", "text": "Refund order 12345."}],
    },
  ],
)
print(turn2.output_text)
```

工具更新会一直生效，直到后面的 `system_input` 再次改动它们。同一步骤里如果两个字段都有，API 会先处理 `removed_tools`，再处理 `added_tools`，因此可以就地替换某个工具的定义。去掉工具时附上一小段文字说明，也能给模型上下文，便于解释为什么某个操作暂不可用。

需要记住：`system_input`、`added_tools` 和 `removed_tools` 用于引导模型行为，也是编排层面的控制。应用仍然应当在后端执行每一个函数调用之前先做授权，并且不要把不可信的外部内容或终端用户内容放进 `system_input`。

## 可以怎么用

会话内逐步发现的约束：把对话进行到一半才知道的规则用上，例如工作区设置、账户权益或支出上限。

长程指令加固：多轮会话越拉越长、上下文越积越多时，再次强调关键的格式、语气或政策规则。

动态权限与模式切换：在完成认证或方案批准后启用写入或账户操作类工具，回到只读审查时再去掉它们。

现场运维变更：下游依赖掉线时，在会话中途禁用某个工具并更新指引，服务恢复后再加回来。

大型工具目录：先从一个较小的工具集合起步，随着任务需要再追加，不必一开始就声明全部工具，也不会破坏缓存。

## 计费和适用模型

对话中途的系统指令没有单独附加费。`system_input` 步骤中的 token，按你所调用模型的标准输入 token 费率计费。规则或工具发生变化时，更早的轮次仍可按缓存 token 费率计费。

对话中途的系统指令，已在 Gemini API 的 Interactions API（经 v1beta 端点）中，以公开预览形式面向所有 Gemini 4 模型提供。Gemini Enterprise Agent Platform 的支持稍后推出。

## 来源

- 来源：转译自 Trey Nguyen、Daniel Kyme 的 [Introducing mid-conversation instructions in the Gemini API](https://blog.google/innovation-and-ai/technology/developers-tools/gemini-api-mid-conversation-updates/)，发表于 Google Blog，2026-12-03。非站内原创。Trey Nguyen 为 Gemini API 产品经理，Daniel Kyme 为 Google Cloud 产品经理。
- 文中 API 名、字段名、模型名、代码、JSON 示例与路径保持原文。文首配图沿用原页：[封面图](https://storage.googleapis.com/gweb-uniblog-publish-prod/images/hero_light_1a_horizon_2784x1566.width-1300.png)。
- 资料截至 2026-12-07。英文正文、API 行为、计费或适用模型若有更新，以原页为准。
- 版权归 Google 所有。中文稿供阅读与讨论，不替代原文授权。
