---
title: 换上 Gemini 4 Neon 之后，我改了哪些上下文工程
category: topics
date: 2026-11-30
time: 17:55
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Gemini 4 Neon, Gemini, 上下文工程, context engineering, Philipp Schmid, 编程智能体, GEMINI.md, Skills]
summary: Philipp Schmid 日常用编程智能体，换上 Gemini 4 Neon 之后发现，给旧模型写的护栏、技能和规则反而拖慢它，甚至让它在本来能自己处理的边上出错。他改了五处上下文做法。
tldr: 全局规则削短，改用判断提示，不再堆代码风格禁令；工具用法只写进接口一次，删掉重复说明和 few-shot；项目说明只留代码里看不出来的坑，流程放进按需加载的技能；界面和动效用截图、录像来指导和验收；长任务用交接文件和新会话，尽量不要中途压缩上下文。
assistance: 自动译文（每日2篇）助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

Philipp Schmid 在 2026 年 11 月 25 日写了 [How my context engineering changed for Gemini 4 Neon](https://www.philschmid.de/gemini-4-neon-context-engineering)，大约八分钟读完。

你要是每天都在用编程智能体，提示词其实只占模型看到的一小部分。系统指令、仓库里的文件、工具定义、技能，再加上已经走过的轮次，把上下文窗口的其余位置填满了。这些东西跟一次性的提示词不一样，会跟着以后每一次请求一起走；规则写得太死，早晚会跟你当时真正想要的东西打架。

我拿 Gemini 4 Neon 做了好几周评测，日常开发也靠它。后来发现，不少当初给旧模型写的护栏、技能和规则，现在反而拖慢它，或者让它在本来能自己处理好的边上出错。

换到 Gemini 4 Neon，得先退后一步看看。我改了五件事。

## 删掉过死的规则

系统指令和规则是一点点堆起来的。旧模型爱写吵闹的注释，我就加一条；它乱改我没让动的地方，我再加一条。到后来，用户规则、项目规则和当前这一轮请求会互相顶牛。比方说，一律禁止写注释，可我刚开口让它给某个公开函数补文档，这条禁令立刻撞上。

指令一冲突，Gemini 4 Neon 会多花思考 token 去和解，而且常常还是听旧规则的，不听我这一轮的请求。我把死板的代码风格禁令删掉，换成更轻的判断提示，比如让模型去贴合周围代码的风格、命名和注释密度。浪费掉的思考少了，准确度也上去了。

现在我用户级的 `GEMINI.md` 一屏就能放下。只保留对每个会话都成立的几条习惯：审批、核验来源、长时间任务这类硬的安全边界，再加上它回我时怎么排版的短偏好。跟具体任务有关的，全部放进技能里。

```
<!-- Excerpt from my user-level GEMINI.md -->
- Draft locally and show diffs or commands before pushing, deploying, opening PRs, or editing shared docs.
- Verify claims, numbers, quotes, and URLs against primary sources or raw outputs instead of guessing.
- Set a monitoring timer with progress updates for long evals or background jobs.
- Front-load answers in Simplified Technical English using short sentences, active voice, and honest phrasing.
- Avoid inline backticks, bold text, em dashes, horizontal dividers, and parenthetical clutter in prose.
```

我自己试下来，冗长的禁令清单并不总能让旧模型在调试时老实保持只读。它们只是添了互相打架的指令，再多耗一点思考 token。到了 Gemini 4 Neon，把长长的禁令拿掉，修改范围反而收得更干净。

## 工具规则只在接口里写一次

上一代模型，工具得解释两遍。我先在工具定义里写一段说明，再在系统指令里重复何时调用、怎么调用；为了演示合法参数，还会再加 few-shot 例子。

```
# Previous setup: duplicated rules in system instructions + tool descriptions
# System instruction:
#   - For code edits, always call edit_file on small sections instead of rewriting whole files.
#   - Always update your plan with update_plan before editing, keeping one step in_progress.
#
# Tool description (repeated again):
#   - edit_file: "Edit a file. Prefer small targeted edits over full rewrites."
#   - update_plan: "Track steps. Keep one item in_progress. Example: [...]"
```

换上 Gemini 4 Neon 之后，我把重复的工具规则从系统指令里拿掉，few-shot 例子也删了。few-shot 在常见输入上管用，可它会收窄模型处理边上情况的方式。任务跟例子不一样时，模型会从例子里抄来多余字段，或者抄错参数形状，发出不合法的调用。

我把用法规则只放进一个表达清楚的接口里，而且只放一次。如果你在 Gemini API 上自建智能体，就把清楚的参数类型、枚举和必填字段直接写进工具的 JSON schema：

```json
{
  "name": "update_plan",
  "description": "Update the task checklist. Keep only one step in_progress at a time.",
  "parameters": {
    "type": "object",
    "properties": {
      "steps": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "title": { "type": "string" },
            "status": {
              "type": "string",
              "enum": ["pending", "in_progress", "done", "skipped"]
            }
          },
          "required": ["title", "status"],
          "additionalProperties": false
        }
      }
    },
    "required": ["steps"],
    "additionalProperties": false
  }
}
```

你要是每天都在用编程智能体，也可以把同样的思路用到仓库里的辅助脚本和命令行工具上。旗帜清楚、选项严格、报错直给，比写上好几段用法示例更能带着模型走。

工具面也要收窄，输出也要有边界。把功能重叠的搜索工具拿掉，把很长的命令日志写到文件里，而不是把大段 stdout 直接倒进上下文，每一轮才会更集中。

就算会话已经很长，Gemini 4 Neon 仍然能遵守只写在工具 schema 里的那一条规则。重复的系统规则去掉之后，上下文干净了，工具纪律也还在。

## 技能只在需要时加载

我几乎把自己写过的项目级 `AGENTS.md` 和 `GEMINI.md` 都删了。那些文件多半在重复模型读仓库就能看到的目录结构，或者变成只增不减、很快过时的记忆日志。

现在项目说明写得很短：仓库是干什么的，三言两语就够；再加上模型从代码里推断不出来的真坑，比如一条不常规的测试命令，或者所有共享类型都必须放进某一个文件。长文编辑、界面规范、API 评审、命令行指南这类领域流程，我迁进了技能，索引里只留一行描述。

技能本身也要轻。用它们装团队约定和必须做的检查，而不是把每一种边上情况都脚本化。技能一长，就把细节拆成一小棵互链的文件树，让智能体只读它用得上的那一块。

技能最值当的地方，是变化很快的命令行、SDK 和内部 API。需要时再加载一份仍有效的指南，模型就不会去猜已经过时的旗帜或废弃的接口；试错的轮次少了，就算这一轮加载了技能，总 token 往往也更省。

Gemini 4 Neon 找技能、加载延迟工具都可靠。它只读跟当前任务对得上的文件和工具定义，其余的跳过，第一轮里用不上的上下文被削掉，误触发也几乎没有。

## 用图片和视频来指导和验收

普通的后端改动，一段短文字请求就够用。可只要涉及界面布局、示意图或动效，光靠文字描述，出错的空间就太大。

有了 Gemini 4 Neon，我把图片和视频用得勤得多，既当参考，也当验收。给页面或示意图写两段 CSS 规则，我改成丢一张参考截图，或一段很短的屏幕录像，把我想要的风格和间距直接给它看。

然后让智能体自己目视检查产出：把页面、示意图或视频帧渲染出来，打开真正的 PNG 或片段，看过再宣布做完。看一张渲好的图，就能抓住文字被裁切、标签换行、对齐跑掉这类问题，文字日志里往往看不见这些。

## 交接上下文，不要靠压缩

就算有 100 万 token 的上下文窗口，很长的编程会话还是会变吵、变慢，最后总得压缩。压缩一定有损失。智能体在任务做到一半时总结会话，会打断提示缓存，丢掉行级细节，逼着模型在后面的轮次里把已经打开过的文件再读一遍。

压缩是有损的，所以我现在会有意把工作切开，不再让一条线程无限往下长。任务换阶段时，我让智能体写一份很短的交接文件，写上目标、已经核实过的决定，以及准确的文件路径，然后从这份文件开一个新会话。

如果做着做着发现，还有第二件事想并行推进，我会就地分叉会话，而不是把两件事塞进同一条线程里排队。比如，我在一条线程里跑完评测套件、看过失败日志之后，会写一份交接文件，另开一个新会话去写总结；与此同时，把评测那条线程分叉出去，用已经加载好的结果生成并检查可视化。

你要是自己做智能体循环，把自动压缩留作退路，也别触发得太早。对我来说，大概到 50 万 token 再压缩比较合适。让窗口先长起来，可以避开过早的缓存重置和重新读文件；在摘要里钉住当前活动的文件路径，以及已经核实过的决定，模型接着往下走时需要的东西还在。

## 把这套设置拼起来

给 Gemini 4 Neon 更新智能体配置时，一层一层把上下文简化：

- 用户级规则：全局 `GEMINI.md` 写短。只留普遍适用的安全习惯和回复偏好，把代码风格禁令换成判断提示。
- 工具和脚本接口：自建智能体时，每条工具规则只写进它的 JSON schema，带上有类型的参数和枚举，删掉 few-shot 例子和重复的系统规则。日常用的编程智能体，也按同样的方式设计清楚的命令行旗帜和辅助脚本。
- 项目文件和技能：删掉臃肿的项目级 `AGENTS.md` 和 `GEMINI.md`，只留代码库里真正的坑，把领域流程放进轻量技能；技能变长时，再拆成互链的小文件。
- 视觉参考和检查：做视觉类工作时，传入参考截图或很短的屏幕录像，并让智能体在收工前直接查看渲好的结果。
- 会话交接：阶段之间写一份很短的交接文件，避免任务做到一半去压缩；第二条线分出来时，把会话分叉。

智能体提示词写得很长，多半是给更弱的模型准备的旧权宜之计。把互相打架的指令和重复的工具规则拿掉，Gemini 4 Neon 才能把思考 token 花在真正的任务上。

谢谢阅读。

## 编者简评

作者的判断很具体：旧模型上堆起来的禁令、重复说明和 few-shot，到了更强的 Gemini 4 Neon，常常变成冲突源，也会多耗思考。他留下的是审批、核验来源、长时间任务这类硬边界，以及接口里写清楚的类型和枚举。

文里对压缩上下文的态度也很硬：中途总结会打断缓存、丢掉行级细节。用交接文件和新会话把阶段切开，是他给出的替代办法。这是作者自己的工作流，不是对所有团队的通用处方；模型、工具和仓库结构不同，效果也会不一样。

## 信息来源与说明

- 一手来源：Philipp Schmid，[How my context engineering changed for Gemini 4 Neon](https://www.philschmid.de/gemini-4-neon-context-engineering)，2026-11-25。
- 文中代码、文件名、字段和指标名称保持原文。
- 资料截至 2026-11-30。英文正文若有更新，以原页为准。
- 版权归 Philipp Schmid 所有。中文稿供阅读与讨论，不替代原文授权，也不构成对特定模型或工作流的操作保证。
