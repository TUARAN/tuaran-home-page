---
title: 为什么 AI 记忆应保留智能体历史，不要把它摘要掉
category: topics
date: 2026-12-21
time: 10:40
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Memgraph, AI 记忆, 智能体, Context Graph, 会话历史, 检索, LongMemEval]
summary: Memgraph 讨论 AI 记忆为什么应当保留智能体的会话历史，同时只把当前问题需要的部分交给模型。一次会话可以产生 214 个事件，记忆系统也许只抽出三条有用记忆；这些记忆能把智能体带到相关位置，却未必说明当时为什么那样选择。Memgraph Context Graph 把会话完整记下来，再用记忆文件和抽取出的事实作为索引。在 LongMemEval-S 上，每个问题约有 115,000 个 token 的聊天历史，recall 平均返回 5,863 个 token，答案准确率为 87.4%。
tldr: 把会话摘要成少量事实，等于提前预测以后哪些部分还会有用；这个预测可能对下一个问题成立，对再下一个问题就不成立。保留原始历史，也不意味着每次都把全部历史重新读一遍。Context Graph 记录每次会话中的提示、回复、工具调用和工具结果，记忆文件和抽取事实都指回产生它们的会话。recall 返回带日期的相邻消息，默认与记忆文件共享 6,000 token 预算。事实会随时间变化，保留历史才能回答过去某一时刻的归属和决策。保留不等于永远保存每一个字节：隐私控制会去掉标记为私密的文本、遮盖已识别的秘密，并限制单个文本字段的长度。
assistance: 译文和分发助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

一次智能体会话可以产生 214 个事件。

文件读取、Shell 命令、消息、工具调用、编辑、中间猜测、纠正、失败的尝试。还有最终导向答案的那一串动作。

从这次会话里，AI 记忆系统也许会加入三条有用的记忆：

- 故障来自共享的 token cache
- `fresh_token_cache` fixture 修好了它
- Ana 负责 `auth-service`

在 [Memgraph 上的 AI Memory](https://memgraph.com/blog/ai-memory-persistent-context) 中，我们用这次会话说明：记忆指向历史，并不取代历史。这里要问的是，当下一个问题超出这些记忆为之准备的范围时，这样做能带来什么；以及怎样保留历史，又不让智能体把它重新读一遍。

AI 记忆不必在两个糟糕的极端之间二选一。一种把过去压缩到大部分内容都消失。另一种则在出现相关情况时，每次都把整个过去重新塞回模型。

还有第三种选择。

**保留历史。给它结构。检索要紧的部分。必要时回到证据。**

## 三条记忆代替不了 214 个事件

长期记忆常常被当成一个压缩问题。

会话结束。系统给它做摘要，抽出看起来重要的事实，存下来，以后再用。

这种做法吸引人，原因很直接。以后的大多数问题，并不需要旧会话里的每一条命令、每一则消息或每一个中间假设。

难的是判断哪些内容可以安全地消失。

当一条记忆流水线从 214 个事件里抽出三条事实时，它是在预测未来：这些就是以后的智能体会需要的部分。

这个预测可能对下一个问题成立，对再下一个问题就不成立。

当 `test_login` 的 CI 再次变红时，这三条记忆够用。它们指向共享的 token cache、修好问题的 fixture，以及负责该服务的人。现在换一个问题：

> 我们为什么用了 `fresh_token_cache`，没有去改 cache TTL？

抽出的记忆告诉你什么修好了问题。它未必告诉你为什么选择这个修法。

答案可能就在更早的会话里：哪些做法失败了，检查过什么，有人否决了什么，以及最终改动背后的取舍。

紧凑的记忆把智能体带到正确的位置。

原始历史解释那里发生了什么。

![Memgraph Context Graph 示意图：记忆文件和抽出的事实构成索引，覆盖两次被完整保留的智能体会话；recall 用会话 A 中带日期的消息回答“为什么用 fresh_token_cache，没有去改 cache TTL？”，大约使用 5,900 个 token，而完整历史约 115,000 个 token](/research-media/2026-12-21-memgraph-keep-agent-history/01-keep-history-retrieve-what-matters.png)

## 保留历史，无需把一切重新读一遍

保留原始历史会引出一个明显的反对意见。

如果系统为每次会话保留数百个事件，智能体最终是否必须把它们全部读完？

不应该。

记忆的目的在于找到过去里正确的那一部分，不必重放过去。

这一区分也出现在我们的基准测试工作中。

在公开的长记忆基准 [LongMemEval-S](https://arxiv.org/abs/2410.10813) 上，每个问题都附带大约 **115,000 个 token 的聊天历史**。一个把全部内容重新读一遍的智能体，会为每个问题把这些内容全部送给模型。

[Memgraph Context Graph](https://memgraph.com/docs/ai-ecosystem/ai-memory) 是我们面向编码智能体和自定义智能体的开源 AI 记忆，它检索的量略低于 **6,000**。在 [0.12.0 版本公布的结果](https://github.com/memgraph/ai-toolkit/tree/main/context-graph/eval#official-numbers)中，recall 平均每个问题返回 5,863 个 token，答案得分为 87.4%。

LongMemEval-S 测试的是长对话上的记忆，并非充满工具调用的编码智能体会话。它仍然测试同一种取舍：智能体可以少读多少历史，同时仍然答对。

架构上的要点，比具体比例更重要：

**保留历史，并不意味着把全部历史放进每一个提示。**

你可以保留源记录，同时给智能体一条小得多的路径进入它。

## 记忆可以指向历史，不必取代历史

Context Graph 在智能体会话发生时，就把每一次会话记入 Memgraph：每一条提示、回复、工具调用和工具结果。在这段历史之上，它再加入两种紧凑结构。记忆文件是智能体选择保存的笔记，例如一项项目决定。会话结束后，有一个称为 reconciliation 的步骤，抽出会话提到的实体，以及连接这些实体的事实。

两者都不取代会话。两者都指回会话。[Context Graph 所构建图谱](https://memgraph.com/docs/ai-ecosystem/ai-memory/graph)的简化视图如下：

```
(:User)-[:HAD_SESSION]->(:Session)
                          ├─[:HAS_ACTION]->(:Action)         prompts, replies, tool calls, results
                          └─[:PRODUCED_MEMORY]->(:Memory)    notes the agent chose to save
(:Action)-[:HAS_CHUNK]->(:Chunk)<-[:MENTIONED_IN]-(:Person)  an extracted entity, labeled by type
```

每个记忆文件都链接到产生它的会话。每条抽出的事实是两个实体之间的关系，连同读出它的那句话一起存储，并链接到这句话所来自的消息。

这种结构改变了记忆的角色。

记忆不必再充当“发生过的一切”的微型替代品。它可以作为一个入口。

当智能体调用 Context Graph 的 [`recall` 工具](https://memgraph.com/docs/ai-ecosystem/ai-memory/recall-and-memory#what-recall-returns)时，抽出的实体和事实帮助找到过去会话中要紧的部分。Recall 把这些部分作为往来消息返回：每条匹配消息连同其相邻消息和日期，使问题与回答留在一起。对于关于某个问题的提问，它还会补上显示该问题如何被解决的往来消息。记忆文件和往来消息默认共享 6,000 个 token 的预算。

Context Graph 根本不为会话写摘要。早期设计曾为每次会话存储一个摘要节点，但 recall 从未读取它。它每次会话都要消耗一次 LLM 调用，又没有提供消息本身之外的内容，因此被去掉了。

## 结构减少了预测未来的必要

一条记忆流水线可以在处理会话时，试图预判每一个以后可能有用的事实。

它这样做得越彻底，就必须在任何人知道未来的问题是什么之前，做出越多决定。

另一种做法是保留更多源材料，并把更多力气花在让这些材料便于查找上：

- 识别实体。
- 连接事实。
- 保留时间和顺序。
- 把记忆链接到会话。
- 保留归属和来源。
- 让检索能够在紧凑记忆和更丰富的证据之间移动。

系统不再需要对这个问题给出完美答案：

> 这次会话的哪些部分，在六个月后还会要紧？

它需要的是足够的结构，以便六个月后到来时，找到相关的那一部分。

## 更好的检索可以让旧数据更有价值

不要过早丢弃仍有用的原始历史，还有另一个原因：检索系统会变。

明年查询记忆的模型，可能比今天创建记忆的模型更好。搜索可以改进，排序可以改进，本体可以改变。新的检索策略可以让原先难以找到的材料变得更容易找到。

存储时看起来乱到难以使用的数据，以后可能变得有用。

被删掉的数据没有这个机会。

这正是区分**存储**和**检索**之所以重要的原因。

原始历史可以保持稳定，智能体导航它的方式则可以改进。

存储上的决定，可能比检索实现持续得更久。

## 来源随原始记录一起留下

考虑这样一条记忆：

> Ana 负责 `auth-service`。

这条事实有用。

如果图谱还能保留这条事实从哪里来，它会更有用：

- 哪次会话产生了它？
- 它是什么时候记录的？
- 当时正在发生什么？
- 后来的会话是否与它矛盾？

技术决定也是如此：

> `fresh_token_cache` 修好了这个测试。

记忆说明什么起了作用。

底层会话可以保留为什么选择它、哪些替代方案失败了，以及这个修法是否打算长期保留。

每当智能体需要的不只是一条被回忆起来的事实时，这条回到源头的路径就很重要。

## 历史也保留变化

AI 记忆会随着积累变得更有用。

这也意味着事实会变。一次会话可能记录：

```
Ana OWNS auth-service
```

几个月后：

```
Marco OWNS auth-service
```

如果系统只存储最新抽出的事实，它可以回答：

> 现在谁负责 `auth-service`？

保留底层历史，让其他问题也成为可能：

> 三月那次事故期间，谁负责它？

> 归属是什么时候变的？

> Ana 负责期间，做了哪些决定？

Context Graph 的 recall 会返回带日期的消息，其结果会告诉模型：关于同一件事的较晚消息取代较早的消息。当前答案胜出，较早的答案则留给关于过去的问题。

长期记忆需要当前状态，但有时也需要产生这一状态的路径。

## 保留原始历史，不等于永远保存一切

保留是有成本的。

智能体会话积累得很快。工具输出可能很大。有些数据应当遮盖。有些应当过期。不同组织会有不同的保留要求。

所以，这里主张的是：

> 不要仅仅因为今天的抽取流水线认为某条信息不重要，就把它丢掉。

并不要求永远保留每一个字节。

保留、归档、遮盖和压缩，仍然可以是经过考虑的策略。

Context Graph 的[隐私控制](https://memgraph.com/docs/ai-ecosystem/ai-memory/privacy)遵循这一模式。在存储任何内容之前，它会丢掉标记为 `<private>` 的文本，并遮盖已识别的秘密。默认情况下，它还把任何单个文本字段，例如工具输出，最多保留 100,000 个字符。你可以排除某些工具或项目，不让它们被记录；`forget` 会删除一次会话，以及从中抽出的事实。

这不同于让早期的摘要步骤，对未来智能体能够知道什么做出不可逆的决定。

## 保留历史。不要让智能体把它重新读一遍。

有用的记忆系统，不应在每次出现相关问题时都重放 214 个事件。

它也不必丢掉其中的 211 个。

这三条记忆可以给智能体一条快速路径，回到先前的工作。当下一个问题需要的内容超出这些记忆所捕获的范围时，底层会话仍然可以取用。

架构上的区分在于：

**保留完整历史。不要让智能体把完整历史重新读一遍。**

随着模型和检索改进，被保留下来的证据会给它们更丰富的材料可用。

记忆不必预测未来会提出的每一个问题。

它需要保留一条回到答案的好路径。

Context Graph 在 [Memgraph AI Toolkit](https://github.com/memgraph/ai-toolkit/tree/main/context-graph) 中开源。要用自己的编码智能体试用，可以从 [AI memory 文档](https://memgraph.com/docs/ai-ecosystem/ai-memory/get-started)开始。如果你使用 Claude Code 或 Codex，[Memgraph 插件](https://memgraph.com/blog/memgraph-plugins-claude-code-codex)会把它与 Memgraph skills 和文档一起加入。

## 延伸阅读

- 博客：[**AI Memory on Memgraph: Persistent Context Across Session, Team and Organization**](https://memgraph.com/blog/ai-memory-persistent-context)
- 博客：[**Demo: How to Build Your Own AI Memory for Agents**](https://memgraph.com/blog/ai-memory-coding-agents-demo)
- 文档：[**Recall and Memory**](https://memgraph.com/docs/ai-ecosystem/ai-memory/recall-and-memory)
- 文档：[**The Graph**](https://memgraph.com/docs/ai-ecosystem/ai-memory/graph)

## 来源

- 来源：转译自 Memgraph 博客文章 [Why AI Memory Should Keep Agent History Instead of Summarizing It Away](https://memgraph.com/blog/why-ai-memory-should-keep-agent-history)（作者 Sara Tilly），2026-12-04 发表于 Memgraph Blog。非站内原创。
- 原文正文有 1 张图，说明索引、历史与 recall 的关系。本站收录该图，图中文字保留英文，存于本站 `/research-media/2026-12-21-memgraph-keep-agent-history/`。标题上方的封面图、分类标签和阅读时长未译入。链接保持原文。
- 资料截至 2026-12-21。英文正文、图表或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
