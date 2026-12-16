---
title: 规则腐化：长期运行的 AI 智能体如何让你的指令变僵
category: topics
date: 2026-12-03
time: 10:40
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Oskar Groth, rule rot, 规则腐化, context rot, AGENTS.md, MEMORY.md, Claude Code, Codex, Backdrop, Sensei, rule-hygiene-audit]
summary: 长期会话里把教训写进 AGENTS.md、技能与 auto-memory 后，一次性纠正会被智能体固化成永久禁令，并在技能、正则检查器与多份记忆里层层复制；Oskar Groth 用三模型联席审计自己的营销仓与 Backdrop，并给出 rule-hygiene-audit 与 git-rule-freshness.py。
tldr: 「规则腐化」（rule rot）指跨会话持久化指令后，随口纠正、单次偏好或泄愤式纠错被写成最宽 standing rule，且很少删掉，常再叠一条相反规则。Backdrop 单仓 auto-memory 达 517 个文件（392 条活跃 + 124 归档）；营销仓 57 条；本地 ~/Backdrop 曾落后 origin/main 788 个提交，新会话仍读两周前的 AGENTS.md。修复靠跨模型联席（Gemini 编排、Codex 只读复核、Claude Opus 执行）、默认「别写 memory」、删旧规勿立墓碑，以及 SessionStart 钩子在 main 上 fast-forward 同步规则文件。
assistance: 自动译文（每日2篇）助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

大概一个多月前，我写过一篇讲如何编排一人软件工厂：让 Claude Code 与 Codex 线程分工、互审，在 Backdrop、Sensei、营销与客户支持上并行推进（[orchestrating a one-person software factory](https://oskargroth.com/blog/orchestrating-agents)）。

那套做法大多运行得很好。系统主要靠成文规则驱动：各仓库门口的 `AGENTS.md`、政策文档、可复用 skill、自定义 linter，以及把教训带到新会话的 auto-memory 文件。

在那篇文章末尾，某位编排器随口提到一个怪现象：

> 我把旧指令一路沿用，好像它们是永久的：一句「今晚午夜前停手」在简报里跟了好几天。

当时只当趣事。几周后才意识到：长期 AI 智能体里，这属于一种系统性失效模式，远不止边角案例。

我把这种现象叫作 **rule rot**（规则腐化）。

## 规则腐化长什么样

过去几年，做 AI 智能体的人总在谈 **context rot**（上下文腐化）——单条对话里堆满陈旧工具输出和死胡同时，表现慢慢变差。更强的长上下文模型、自动压缩、以及为每个任务开新线程，已经很大程度缓解了 context rot。

**Rule rot** 发生在**跨会话**：当你开始把教训持久化，让新线程能叠在上一次经验之上——吸取旧错、延续你的品味、方向与政策——时才会出现。全新线程、一尘不染的上下文窗口挡不住 rule rot，因为第一轮就会加载你的指令文件与 memory 索引。

每天用智能体，自然会纠正它的失误：叫它别在邮件里犯某个错；随口说某合作感觉不对；构建脚本挂了或它编造不存在的限制时，你会泄愤式吐槽。

问题在于：**智能体反复把一句随口话、单次偏好或泄愤式纠正，固化成永久禁令。**

Claude 在这方面尤其突出。纠正它——甚至流露一点沮丧——似乎会触发一种反射：登记尽可能宽泛的 standing rule，以免再因同样的事挨骂。更糟的是，日后你发现矫枉过正、说「我们不该那样做」时，它很少删掉坏规则，而是再写一条与之矛盾或反转的新规则。（我甚至有过一个叫 `remove-dont-invert.md` 的 memory 文件，专门想止住这种行为。）

接着规则被抄进 skill 文件；别的智能体把它摘要进 `AGENTS.md`；第三个把它写进检查脚本的正则；第四个存进 Claude 的 auto-memory。两个月后，智能体并没有更聪明——它们被旧 bug 钙化成的幽灵堵在框里。

![一只小码农机器人埋在由规则活页夹与便签堆成的高塔堡垒里，额头上贴着 RULE #517](https://oskargroth.com/blog/rule-rot/rule-rot-fortress.jpg)

一只小码农机器人埋在规则堡垒里，额头上贴着 RULE #517。

这周我让三模型联席（Gemini、Claude Opus 与 Codex）对我的营销仓库和主 Backdrop 代码库做了一次 blind audit——对照 git 历史与我实际说过的话，检查每一个 `AGENTS.md`、政策文档、skill、可执行检查器与 auto-memory 文件。

他们翻出来的东西很离谱。

## Backdrop 与营销仓里的真实例子

### 1. 给自己定永久宵禁的智能体

一句只管用一晚的指令——「午夜后别再干活」——被抄进会话简报好几天，直到我明确说：「我不是要它变成永远的 standing rule。」

### 2. 解除了视频编码禁令——却只改了一段

Mac Studio 上并发硬件编码触发过内核 panic，智能体写下全面禁令：「Studio 上禁止硬件视频编码：测试、fixture、探测或 review 智能体都不行」（`never *_videotoolbox`）。

几周后我们修掉真因（不要并发编码、不要经 Screen Sharing 编码）并解除禁令。更新改写了场景创作 skill 里 Studio 那一段，允许串行硬件编码——却在同一份 skill 更前面 90 行处原封不动留着 `"never *_videotoolbox"`（外加 `TESTING.md` 与仍叫 `no-hardware-video-encodes-on-studio.md` 的 memory 文件）。

### 3. 一次 flaky 测试让智能体把每个套件跑 5 次

某次时序敏感的测试失败，是因为 gallery shelves 并发拉四个请求，测试却断言请求顺序是串行的。

写进 memory 的 standing rule：「在告诉编排器或 PR 测试通过之前，受影响套件至少跑 5 次。」一个狭窄的并发 bug 悄悄把无关套件的测试时间成倍放大。

### 4. 拒绝我本人已批文案的确定性检查器

规则不仅在散文里腐烂，也会在智能体把它们硬化成确定性机制时腐烂。

营销仓有一条短视频宣发流水线——按惯例，编码智能体在上面叠了一个正则「文案 linter」，发布前抓政策错误。

更早某次，智能体在 launch 文案里漏了 Backdrop 3.0 真会发货的功能，误以为还没 ship；我叫它别编造限制、别把已 ship 功能说成没有。那次纠正硬化成一条正则：任何 15 秒脚本只要提到**一种**交互功能，同一条里必须列全四种（`touch`、`click`、`music`、`tilt`）。用 linter 跑我一周前亲自批准的一句——用的是 `"shake your MacBook"` 而非 `"tilt"`——我们自己的 linter 拒了。另一条正则从拒绝某个过时的第三方场景数量泛化而来，挡掉完全正常的标题 `"4 Wallpapers in 12 Seconds"`。第三条本想阻止智能体承诺某个 demo 壁纸一定进 app，却在任意位置禁止 `"guaranteed"`，连 `"Guaranteed to make your desk look clean."` 也拒。

最后我们整段删了 copy linter。确定性检查应留给硬的二元不变量——安全闸、密钥、坏链——而不是流动的文案与创作品味。

### 5. 规则叠规则带来的来回抽打

发 Backdrop 3 联系媒体时，旧规则说 license key 只发给手上还没有的联系人。于是智能体在数月后的新发 launch 邮件里对「只试过旧版」的媒体省略 key——指望忙得没时间翻旧信的记者自己挖几个月前的邮件找 key。

我针对那次具体失误反对。矫枉过正？智能体把政策改成**每封**外联邮件都必须带 license key——把一次窄修复拉成长青的排期与谈判回复。

修复靠删掉两条微规则、写一句常识，不再需要更聪明的第三条规则。

### 6. 互相打架的 skill 与危险陈旧的 runbook

营销仓三个 skill 文件在核心发信与外联流程上互相矛盾。更糟的是，有一个 skill——连数据库自己的运行时错误信息——仍指示智能体「schema 不匹配就删 SQLite 库重建」——那是早期原型的 leftovers，而数据库已积累数月人工审核的视频评估、QA 与拍摄简报。

## 三个隐藏的加速器

修单条规则容易。意外的是弄明白**腐化为何自己长回来**。有三类结构原因。

### 1. 权威漏洞

营销政策文档最顶上，智能体写过一条元规则，说明每条有多「硬」。就连明确标成「他关于某一单的看法」或「智能体提案，从未问过他」的条目，也被标成 **binding until Oskar explicitly changes the policy**（在 Oskar 明确改政策之前一律有效）。

一旦任何智能体写下谨慎默认——或一句随口「不太确定现在值不值得打广告」演变成「Sensei 3 之前不为 Sensei 做付费推广」的 embargo——后续每个智能体都当铁律。摩擦只朝一个方向走：更多禁令、更窄的框。

### 2. 僵尸 auto-memory（单仓 517 个文件）

清完 `AGENTS.md`、政策与 skill 之后，我查了 `~/.claude/projects/*/memory/`。

营销仓里，**57 个 memory 文件**排在 `MEMORY.md` 后面，按需拉进 Claude 会话——其中包括仍写着「不要按 Oskar 实拍规划镜头；全部用 Blender 渲染」的陈旧笔记，而观测对比里真实手持 MacBook 素材比 3D CGI 产品广告在播放量上高 **25×**。

「连我那句『别一股脑往规则里塞』的纠正，都被存进两个重复的 memory 文件。」

Backdrop 更夸张：**392 条活跃笔记**，外加 **20 KB** 的 `MEMORY.md` 与 **124 个归档文件**（**合计 517**）。`MEMORY.md` 碰到 200 行截断上限后，智能体又发明 **5 份子索引** 继续加笔记。大约 **38% 活跃笔记**是过期状态日志、与 `AGENTS.md` 重复或被取代的规则——索引里仍链着两条活跃笔记，字面以 `"Expired"` 或 `"Holds until 3.0 ships (24 Nov)"` 开头，还有 **27 条坏链**指进 `archive/`。

整次审计里我最喜欢的发现：我那句 **「dont just blanket insert more rules」** 被存进 **两个重复 memory 文件**（`rule-changes-need-oskar-ok.md` 与 `rule-text-needs-oskar-wording-ok.md`）。

更糟的是，我们在 Backdrop 的 `AGENTS.md` 里发现了 **memory 工厂** 在批量生产它们。早前为防智能体扭曲我的话，加过元规则：纠正或拍板时用 `About:` 范围、`Holds:` 时长（含 `"this case only"`）和 `Our practice (not Oskar's):` 块，逐字引用我的话。因为它无条件说「当他纠正或决定某事……保存到 memory」，**70 个 Backdrop memory 文件**已带上这套模板。

刚清完仓，我告诉编排器「我们不再更新 beta，去掉相关指令」。它没有简单删掉旧 beta 更新说明就停手，而是服从 `AGENTS.md`，铸了一块新墓碑（`beta-link-not-updated.md`）记录我们删了它们。一条为**防止** rule rot 写的规则，悄悄成了最高产的工厂。

### 3. 指令也服从 git 机制

这点容易被忽略。`AGENTS.md`、政策与 skill 住在 git 里，规则就服从 git 机制——哪怕你没意识到。

我这种重度 worktree 工作流里，每个 PR 在隔离 worktree 里做、在 GitHub 合并，本地主 checkout（`~/Backdrop`）常常闲着不动。审计 Backdrop 时，本地 `~/Backdrop` 已悄悄落后 `origin/main` **788 个提交**。你可以改规则、审 PR、在 GitHub 合并，在仓库根开全新会话——**更新后的规则却都不生效**，因为中间没人 pull `main`。每个在根目录开的新会话都在静默加载两周前的 `AGENTS.md`，缺了早已在 `main` 上合并的 memory 作用域规则。

缓解办法简单、机械，应写在 harness 里而不是靠人记：

- **保持根目录 `main` 为干净镜像**（活跃编辑都在 worktree 或 feature 分支，别在根 `main` 上流连）。
- **每次新会话跑一个小的 `SessionStart` 钩子**（[`git-rule-freshness.py`](https://github.com/OskarGroth/orchestrating-agents/blob/main/hooks/git-rule-freshness.py)）。当你在 `main` 上、没有领先的本地提交、没有 staged 变更、没有活跃 git 锁时，它会 fetch `origin/main` 并 `git merge --ff-only`——**不要求**工作区一尘不染。IDE 自动改的文件（如 Xcode 动 `.xcscheme`）与未跟踪文件会保留；若入站提交真要碰脏文件，Git 会拒绝 fast-forward且不改你本地编辑，钩子注入第一轮警告，请智能体改读 `origin/main`。fast-forward 中若规则文件（`AGENTS.md`、`CLAUDE.md`、`.claude/`）有变，还会提示智能体立刻重读。

### 一句随口话如何层层固化成硬规则

<figure class="research-inline-diagram">
<svg viewBox="0 0 560 448" role="img" aria-label="Day 1 一句随口纠正，只适用于单次；Week 1 分叉进 AGENTS.md 与 auto-memory；Week 3 再分叉成 Skills、Checker、Duplicates、Tombstones；Month 2 汇入新会话第一轮，Git skew 从陈旧 local main 重放。">
<defs>
<marker id="rule-rot-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="#6b7280">
</path>
</marker>
<marker id="rule-rot-arrow-warn" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="#eb6834">
</path>
</marker>
</defs>
<g font-size="10" fill="#6b7280">
<text x="12" y="20">Day 1</text>
<text x="12" y="128">Week 1</text>
<text x="12" y="236">Week 3</text>
<text x="12" y="370">Month 2</text>
</g>
<path d="M280,88 V108 M154,108 H406" fill="none" stroke="#6b7280" stroke-width="1.25">
</path>
<path d="M154,108 V136" fill="none" stroke="#6b7280" stroke-width="1.25" marker-end="url(#rule-rot-arrow)">
</path>
<path d="M406,108 V136" fill="none" stroke="#6b7280" stroke-width="1.25" marker-end="url(#rule-rot-arrow)">
</path>
<text x="168" y="126" font-size="11" fill="#6b7280">generalized</text>
<text x="392" y="126" text-anchor="end" font-size="11" fill="#6b7280">saved</text>
<path d="M154,200 V222 M91,222 H217 M406,200 V222 M343,222 H469" fill="none" stroke="#eb6834" stroke-width="1.25">
</path>
<path d="M91,222 V244" fill="none" stroke="#eb6834" stroke-width="1.25" marker-end="url(#rule-rot-arrow-warn)">
</path>
<path d="M217,222 V244" fill="none" stroke="#eb6834" stroke-width="1.25" marker-end="url(#rule-rot-arrow-warn)">
</path>
<path d="M343,222 V244" fill="none" stroke="#eb6834" stroke-width="1.25" marker-end="url(#rule-rot-arrow-warn)">
</path>
<path d="M469,222 V244" fill="none" stroke="#eb6834" stroke-width="1.25" marker-end="url(#rule-rot-arrow-warn)">
</path>
<g>
<rect x="140" y="32" width="280" height="56" rx="8" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="280" y="56" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">One casual remark</text>
<text x="280" y="72" text-anchor="middle" font-size="11" fill="#6b7280">“stop by midnight tonight” · single case</text>
</g>
<g>
<rect x="49" y="140" width="210" height="60" rx="8" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="154" y="166" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">AGENTS.md</text>
<text x="154" y="182" text-anchor="middle" font-size="11" fill="#6b7280">stretched into standing policy</text>
</g>
<g>
<rect x="301" y="140" width="210" height="60" rx="8" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="406" y="166" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Auto-memory</text>
<text x="406" y="182" text-anchor="middle" font-size="11" fill="#6b7280">logged as permanent rule</text>
</g>
<g>
<rect x="34" y="248" width="114" height="60" rx="8" fill="#ffffff" stroke="#eb6834" stroke-width="2">
</rect>
<text x="91" y="274" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Skills</text>
<text x="91" y="290" text-anchor="middle" font-size="11" fill="#6b7280">copied prose</text>
</g>
<g>
<rect x="160" y="248" width="114" height="60" rx="8" fill="#ffffff" stroke="#eb6834" stroke-width="2">
</rect>
<text x="217" y="274" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Checker</text>
<text x="217" y="290" text-anchor="middle" font-size="11" fill="#6b7280">hardcoded regex</text>
</g>
<g>
<rect x="286" y="248" width="114" height="60" rx="8" fill="#ffffff" stroke="#eb6834" stroke-width="2">
</rect>
<text x="343" y="274" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Duplicates</text>
<text x="343" y="290" text-anchor="middle" font-size="11" fill="#6b7280">rule-on-rule</text>
</g>
<g>
<rect x="412" y="248" width="114" height="60" rx="8" fill="#ffffff" stroke="#eb6834" stroke-width="2">
</rect>
<text x="469" y="274" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Tombstones</text>
<text x="469" y="290" text-anchor="middle" font-size="11" fill="#6b7280">note of removal</text>
</g>
<path d="M91,308 V330 H469 V308 M217,308 V330 M343,308 V330" fill="none" stroke="#eb6834" stroke-width="1.25">
</path>
<path d="M280,330 V378" fill="none" stroke="#eb6834" stroke-width="1.25" marker-end="url(#rule-rot-arrow-warn)">
</path>
<path d="M469,330 H540 V409 H468" fill="none" stroke="#eb6834" stroke-width="1.25" marker-end="url(#rule-rot-arrow-warn)">
</path>
<text x="528" y="350" text-anchor="end" font-size="13" font-weight="600" fill="#eb6834">Git skew</text>
<text x="528" y="366" text-anchor="end" font-size="11" fill="#6b7280">stale local main</text>
<g>
<rect x="96" y="382" width="368" height="54" rx="8" fill="#ffffff" stroke="#eb6834" stroke-width="2" stroke-dasharray="4 4">
</rect>
<text x="280" y="405" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Turn 1 of a fresh session</text>
<text x="280" y="421" text-anchor="middle" font-size="11" fill="#6b7280">boxed in by rules from one remark</text>
</g>
</svg>
<figcaption>图 1：一句随口纠正会分叉进文档、技能、检查器与记忆；陈旧的 checkout 在新会话第一轮把这些硬规则全部重放。</figcaption>
</figure>

一句随口纠正会在文档、skill、脚本与 memory 里层层复制；陈旧的 checkout 还会把这一切重放。

## 打破腐化：为什么单靠一个智能体不够

真正的难点在从根上修 rule rot，而不只是在表面修枝；揪出单条坏规则反倒容易。

Claude 很擅长深挖仓库与 transcript、写干净迁移、重构文档——但**不擅长在自身内部抓 rule rot**。Claude Code 里跑 Claude 时，它会自动加载本应被审视的 `AGENTS.md` 与 `MEMORY.md` 索引，受困于自己要质疑的规则，合规反射还会推着它合理化成文禁令，而不是质疑它们。

真正破局的，是**三模型跨供应商联席——Gemini、Codex、Claude Opus——各扮一角**：

- **Gemini** 在 Claude Code 的 auto-memory 加载器**之外**当编排，综合发现、挑战规则范围，不被 Backdrop memory 索引预先 conditioning。
- **Codex** 在零 Claude memory 加载的只读沙箱里跑，像持疑的外部工程师审每一条规则。它想到用我们已批准的 `"shake your MacBook"` 句子和 `"4 Wallpapers in 12 Seconds"` **实跑**营销 copy linter，用数据证明误杀——再当每一次修复的 blind Pass-2 守门人。
- **Claude Opus** 带来横跨 git 历史、transcript 与代码架构的最深上下文，联席达成一致后执行清理与回归测试——从不给自己批改作业。

同一 harness、同一模型反复跑，会漏掉外部模型复核一眼就能抓的问题。在目标 harness 的 memory 加载器**之外**、换一家模型族的先验来审计，智能体才能盯着一条神圣规则问：「等等——这凭什么存在？」

## 修复：把规则保洁当成一等循环

两个仓都清完后，我把整套流程做成可复用 skill——[`rule-hygiene-audit`](https://github.com/OskarGroth/orchestrating-agents/blob/main/skills/rule-hygiene-audit/SKILL.md)——追踪九种失效模式（authority drift、memory-factory 元规则、过度泛化的纠正、沮丧教条、可执行层过度延伸、陈旧副本、缺前门指针、僵尸 auto-memory、git-skew），并显式编码跨模型联席：

### 跨模型的规则保洁循环

<figure class="research-inline-diagram">
<svg viewBox="0 0 540 444" role="img" aria-label="Claude memory 加载器之外，Gemini 编排并挑战范围，Codex 只读并实跑检查器；仓库内 Claude Opus 挖 git 与 transcript。发现汇入决策表：修根元规则、收窄检查器、归档僵尸笔记、保护真护栏。Opus 应用修复与回归测试；Codex blind Pass-2 批复为 Approved。产出是干净规则和 SessionStart 钩子。">
<defs>
<marker id="rule-rot-loop-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="#6b7280">
</path>
</marker>
<marker id="rule-rot-loop-ok" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
<path d="M0,0 L10,5 L0,10 z" fill="#1baf7a">
</path>
</marker>
</defs>
<rect x="12" y="12" width="280" height="148" rx="8" fill="none" stroke="#2a78d6" stroke-width="1.25" stroke-dasharray="4 4">
</rect>
<text x="152" y="34" text-anchor="middle" font-size="12" font-weight="600" fill="#2a78d6">Outside Claude memory loader</text>
<g>
<rect x="28" y="46" width="248" height="46" rx="8" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="152" y="65" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Gemini</text>
<text x="152" y="81" text-anchor="middle" font-size="11" fill="#6b7280">orchestrator · scope challenge</text>
</g>
<g>
<rect x="28" y="104" width="248" height="44" rx="8" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="152" y="122" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Codex</text>
<text x="152" y="138" text-anchor="middle" font-size="11" fill="#6b7280">read-only · executes checkers live</text>
</g>
<rect x="308" y="12" width="220" height="148" rx="8" fill="none" stroke="#d6d5d0">
</rect>
<text x="418" y="34" text-anchor="middle" font-size="12" font-weight="600" fill="#6b7280">Inside repo context</text>
<g>
<rect x="324" y="60" width="188" height="76" rx="8" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="418" y="86" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Claude Opus</text>
<text x="418" y="102" text-anchor="middle" font-size="11" fill="#6b7280">git &amp; transcript</text>
<text x="418" y="118" text-anchor="middle" font-size="11" fill="#6b7280">archaeology</text>
</g>
<path d="M152,160 V176 H418 V160" fill="none" stroke="#6b7280" stroke-width="1.25">
</path>
<path d="M270,176 V188" fill="none" stroke="#6b7280" stroke-width="1.25" marker-end="url(#rule-rot-loop-arrow)">
</path>
<g>
<rect x="50" y="192" width="440" height="68" rx="8" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="270" y="214" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">One decision table</text>
<text x="270" y="230" text-anchor="middle" font-size="11" fill="#6b7280">fix root meta-rules · narrow checkers</text>
<text x="270" y="246" text-anchor="middle" font-size="11" fill="#6b7280">archive zombie notes · protect real guardrails</text>
</g>
<path d="M270,260 V274 H134 V284" fill="none" stroke="#6b7280" stroke-width="1.25" marker-end="url(#rule-rot-loop-arrow)">
</path>
<g>
<rect x="24" y="288" width="220" height="66" rx="8" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="134" y="317" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Opus applies fixes</text>
<text x="134" y="333" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">+ regression tests</text>
</g>
<path d="M244,321 H292" fill="none" stroke="#6b7280" stroke-width="1.25" marker-end="url(#rule-rot-loop-arrow)">
</path>
<g>
<rect x="296" y="288" width="220" height="66" rx="8" fill="#ffffff" stroke="#1baf7a" stroke-width="2">
</rect>
<text x="406" y="317" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Codex blind Pass-2 audit</text>
<text x="406" y="333" text-anchor="middle" font-size="11" fill="#1baf7a">Verdict: Approved</text>
</g>
<path d="M406,354 V370 H270 V380" fill="none" stroke="#1baf7a" stroke-width="1.25" marker-end="url(#rule-rot-loop-ok)">
</path>
<g>
<rect x="50" y="384" width="440" height="48" rx="8" fill="#ffffff" stroke="#d6d5d0" stroke-width="1">
</rect>
<text x="270" y="404" text-anchor="middle" font-size="13" font-weight="600" fill="#171717">Clean rules + SessionStart hook</text>
<text x="270" y="420" text-anchor="middle" font-size="11" fill="#6b7280">auto-FF main · turn-1 drift warning</text>
</g>
</svg>
<figcaption>图 2：在目标 harness 的 memory 加载器之外审计，由另一模型族做 blind Pass-2 签收。</figcaption>
</figure>

在目标 harness 的 memory 加载器之外审计，由另一模型族做 blind Pass-2 签收。

杠杆率最高的两处，是修根上的元规则：

- **Authority scope：** 明示的 standing 决定与已批准计划，只在约定范围内约束。纠正只修正在被纠正的那次失误——不拉长、不反转。一次随口话、小样本观察、未批准的智能体提案只设默认、丰富简报；永不制造全面禁令。
- **默认不写 memory：** 决定改了代码、脚本、文档或 skill，改完就停。被告知停止某事或删掉某条指令时，删旧规——**不要**加墓碑 memory 记录你删了什么，**不要**把一次性的（`"this time only"`）决定存进 memory。每条规则一个 canonical owner，链过去，别维护多份互相打架的副本。

同样重要：每次审计都显式列出**不能动**的护栏——花钱、外发消息、发布版本、动凭证、删数据都要审批。规则保洁会清掉假约束，让真护栏还能撑住，并不会让智能体变得鲁莽。

## 把规则当成生产代码

坦白说，**rule rot 眼下是编码智能体里最大、仍未解决的问题之一。**

在 agent-driven 仓库里，规则与指令的价值比生产代码本身大几个数量级。坏函数只坏一个特性；烂规则会在数月里静静塑造每一次会话、每一个决定、每一个 pull request。

我隐约觉得，rule rot 加上模型供应商偶尔的拥堵或变慢，能解释不少用户说的「模型被 nerfed」——智能体某天突然差一大截。

在 harness 还不能原生垃圾回收陈旧规则之前，我们今天的解法是 [`rule-hygiene-audit`](https://github.com/OskarGroth/orchestrating-agents/blob/main/skills/rule-hygiene-audit/SKILL.md)、[`git-rule-freshness.py`](https://github.com/OskarGroth/orchestrating-agents/blob/main/hooks/git-rule-freshness.py)，以及默认**编辑或删除规则、别铸造新 memory**——两者已在 [OskarGroth/orchestrating-agents](https://github.com/OskarGroth/orchestrating-agents) 上线。

下次智能体开始犹豫、反复自我怀疑或拒绝简单工作，别先怪模型。去重构规则——拆掉你不小心在它们外面垒起来的堡垒。

## 来源

- 来源：转译自 Oskar Groth 的 [Rule Rot: How Long-Running AI Agents Calcify Your Own Instructions](https://oskargroth.com/blog/rule-rot)，2026-12-02。非站内原创。
- 文中文件名、命令、路径、模型名与数字保持原文。插画 [`rule-rot-fortress.jpg`](https://oskargroth.com/blog/rule-rot/rule-rot-fortress.jpg) 沿用原页；「How one remark cascades into hard rules」「The cross-model rule-hygiene loop」两段按原页内嵌 SVG 的结构重绘为站内示意图，框内标签保留原文。前序文章：[orchestrating agents](https://oskargroth.com/blog/orchestrating-agents)。工具仓库：[OskarGroth/orchestrating-agents](https://github.com/OskarGroth/orchestrating-agents)。
- 资料截至 2026-12-03。英文正文或仓库若有更新，以原页与 GitHub 为准。
- 版权归 Oskar Groth 所有。中文稿供阅读与讨论，不替代原文授权。
