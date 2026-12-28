---
title: 查看 Cloudflare 免费额度还剩多少
category: topics
date: 2026-12-28
time: "11:33"
author: TUARAN
tags: [Cloudflare, 用量, 免费额度]
summary: 一个无需额外依赖的面板，把各项服务的用量和免费上限放在一起。
tldr: 本地启动先显示样例，配好只读令牌再刷新，才会显示自己账号的用量。
topic_type: tech
content_type: archive
assistance: Codex
model: gpt-6.3-astra
review_ready: false
ad_eligible: false
pv: 0
---

Cloudflare 的各项服务离免费上限还有多远？打开这个简洁的用量面板就能看。它不需要额外安装依赖。

![面板示例，左侧介绍用途，右侧显示剩余额度和用量曲线](/research-media/2026-12-28-cloudflare-usage-dashboard/poster.png)

## 在本机运行

```bash
npm start
```

打开 `http://localhost:4173`，马上就能看到 `data/usage.json` 里的示例数据。用 Cloudflare GraphQL Analytics 刷新后，面板就会换成你自己的数据。

## 接入实时数据

要让面板每次点击 **Refresh** 或运行 `npm run refresh` 时都能取回最新数据，先做三件事。

1. 建一个只读的 Cloudflare API 令牌，授予以下权限。
   - Account → Account Analytics → Read
   - Account → Cloudflare Pages → Read（可选。加上就能统计 Pages 每月构建次数，省略则自动跳过这一项）
   - Zone → Analytics → Read
   - Zone → Zone → Read
   - Zone → DNS → Read
2. 把 `.env.example` 复制为 `.env`，填好 `CLOUDFLARE_API_TOKEN`。
3. 重新运行 `npm start`，或者执行 `npm run refresh`。

## 面板统计哪些用量

- **Workers 和 Pages Functions** 共享每天 10 万次请求的额度。CPU 时间上限为 10 毫秒，面板显示第 50 和第 99 百分位数（P50、P99）。
- **Cloudflare Pages 构建** 每月可由 Git 触发 500 次。直接上传和跳过构建的提交另列，不占额度。统计这项需要可选的 `Cloudflare Pages → Read` 权限。
- **Durable Objects** 每天有 13,000 GB·秒的计算时长，SQLite 每天可读 500 万行、写 10 万行，存储空间为 5 GB。
- **Workers AI** 按世界协调时（UTC）计算，每天 1 万个神经元（neurons），用量按模型分列。
- **Workers KV** 每天可读 10 万次，写入、删除、列举每天各 1,000 次，总存储空间为 1 GB。
- **D1** 每天可读 500 万行、写 10 万行，每个账号有 5 GB 存储空间，单个数据库上限为 500 MB。
- **R2** 每月有 1,000 万次 B 类读取、100 万次 A 类写入和列举操作，存储空间为 10 GB，出站流量免费。
- **域名区域（Zones）** 列出所有有权查看的区域的流量、带宽、缓存命中率、威胁和 DNS 指向。

## 在 Claude Code、Antigravity、Codex 和 Cursor 里当技能或插件用

仓库里有一份[通用技能文件](https://github.com/royalsportsdev/cloudflare-usage-dashboard/blob/HEAD/skills/cloudflare-usage-dashboard/SKILL.md)、两份插件清单（`plugin.json` 和 `.claude-plugin/plugin.json`），还有 [AGENTS.md](https://github.com/royalsportsdev/cloudflare-usage-dashboard/blob/HEAD/AGENTS.md)。

四种工具都能用通用的 Skills 命令行安装。

```bash
npx skills add royalsportsdev/cloudflare-usage-dashboard
```

也可以只复制 `skills/cloudflare-usage-dashboard/SKILL.md` 这一个文件，放进相应的技能目录。

- Claude Code 用 `~/.claude/skills/cloudflare-usage-dashboard/SKILL.md`
- Antigravity（AGY）用 `~/.gemini/config/skills/cloudflare-usage-dashboard/SKILL.md`
- Codex 用 `~/.codex/skills/cloudflare-usage-dashboard/SKILL.md`

项目采用 [MIT 许可](https://github.com/royalsportsdev/cloudflare-usage-dashboard/blob/HEAD/LICENSE)。

## 来源与许可

Royal Sports，[Cloudflare Usage Dashboard](https://github.com/royalsportsdev/cloudflare-usage-dashboard)，README 更新于 2026 年 12 月 25 日。转译自原作，非站内原创。

```text
MIT License

Copyright (c) 2026 Cloudflare Usage Dashboard contributors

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
