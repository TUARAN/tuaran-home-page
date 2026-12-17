# 后台手册

状态：生效中  
建立日期：2026-12-03  
适用范围：站长后台里用书籍外壳阅读的规则、规范和站点认知页。公开站 `/resources/books`、书签导航、支付图书订单不适用。

AI 协作时，规则入口必须唯一。手册页散落在内容和工程工作区时，下一本手册会被加到任意功能目录。本规范把阅读入口收口到一个目录。

## 手册体例

各手册共用这一套，只做说明。阅读页在目录最前放一行入口「篇 · 章 · 节 · 段 · 点 · 表 · 图」，默认收起。不另开一本，也不占封面。

- 封面书名是一句判断。书脊和目录眉题写手册名。眉题固定为「站长手册 · 第一版」。
- 目录：序，然后篇、章、节。章在全书里连续编号，节在章内从「一」起。
- 章内：段用（一）（二），点用分条。表、图在同一章内连续编号，题注写「表一」「图一」。
- 正本仍在 `docs/specs/`、`docs/context/` 或 `lib/`。体例只约束阅读页怎么编目，不改写正本文字。
- 文案正本是 `lib/admin/bookConvention.js`。目录编号用 `lib/admin/bookOutline.js` 的 `outlineBook`。

## 目录契约

- 页面文件只放在 `app/(admin)/admin/books/<手册名>/`。
- URL 为 `/admin/books/<手册名>`。工作台入口是 `/admin/books`。
- 新手册不得在 `app/(admin)/admin/` 其他目录新建书籍页。
- 操作台、可写控制台、任务台账不进这个目录。
- 旧地址写入 `lib/admin/adminRoutes.js` 的 `ADMIN_LEGACY_REDIRECTS`，由 middleware 301 跳转，并保留查询参数。不留只做 `redirect()` 的空壳 `page.jsx`。

## 正本与阅读页

- 规则正本仍在 `docs/specs/`、`docs/context/` 或 `lib/`。手册页只做阅读入口，不另写一份正文。
- 通用代理规则的正本仍是仓库根目录 `AGENTS.md`。手册页不能复制那份规则。
- 新手册默认使用 `app/(admin)/components/AdminBook.jsx`。写作方法论继续使用 `ResearchBook` 的专用编排。
- 封面、目录和章内编号见上文「手册体例」。
- 公开资源书的阅读结构仍以 [resource-book-reader.md](./resource-book-reader.md) 为准，不和后台手册混用组件目录。

## 现有手册

| 手册 | 路径 | 正本 |
| --- | --- | --- |
| 写作方法论 | `/admin/books/research-methods` | `lib/research/researchStyleTemplates.js`、`lib/research/researchMethodCatalog.js` |
| 分支规范 | `/admin/books/branch-rules` | [branch-management.md](./branch-management.md) |
| UI 设计 | `/admin/books/design` | [site-design-language.md](./site-design-language.md)、[loading-motion-system.md](./loading-motion-system.md)、[resource-book-reader.md](./resource-book-reader.md)、`docs/context/ui-ux-audit-roadmap.md` |
| 安全规范 | `/admin/books/security-standards` | `lib/admin/securityStandards.js` |
| 站点架构 | `/admin/books/architecture` | 页面数据 `app/(admin)/admin/books/architecture/data.js` |
| 站点记忆 | `/admin/books/memory` | D1 `site_memory_versions`，经 `/api/admin/site-memory` 读取 |
| 智能体年终述职 | `/admin/books/annual-review` | `docs/context/annual-review-2026.md` |

旧地址：`/admin/research-methods`、`/admin/research-style`、`/admin/branch-rules`、`/admin/design`、`/admin/cloudflare-personal-site-map`、`/admin/context-memory`。

## 新增手册时

1. 先确认它是只读规则或认知，不是可写控制台。
2. 在 `app/(admin)/admin/books/<手册名>/` 建页，用 `AdminBook`。封面写判断句，目录交给 `outlineBook` 编成篇、章、节。
3. 把入口加到 `ADMIN_NAV_GROUPS` 的手册工作区，不要加到内容或工程工作区。
4. 如果替换了旧路径，补一条 `ADMIN_LEGACY_REDIRECTS`。
5. 更新本文件的「现有手册」表，并在 `AGENTS.md` 需要指向阅读入口的地方改用新 URL。
