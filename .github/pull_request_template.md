## 问题

<!-- 链到 Issue。非琐碎改动先有 Issue。例外（纯笔误、CI 红修、站长说直接改）写明原因。 -->

Closes #

<!-- 做完的 Issue 每条一行 Closes #N，可多条。合并后仍应打开（部分推进、依赖、后续）才把该行改成 Related: #N。做完的不要写成 Related。 -->

## 改了什么

## 没改什么

## 验证

- [ ] CI
- [ ] 已核对分支末笔标题。默认带 `[CF-Pages-Skip]`，需要站长验收页面时用 `CF_PREVIEW=1` 提交并附对应站点的官方预览链接。
- [ ] 已单独注明生产部署选择。上线代码的 merge commit 标题不带跳过标记，纯文档、仅开发流程和内容稿保留标记。

## 合并

等站长说「合」后用 **Create a merge commit** 合入（除非当次明确要求 squash）。助手不自行合并。

若 Codex 实质参与编写，按 `AGENTS.md` 核对提交尾注，以及在 **merge commit 说明** 中保留的 `Co-authored-by` 尾注。
