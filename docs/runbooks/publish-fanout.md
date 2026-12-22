# 发布后自动分发

关联 Issue：#1171。代码在 `lib/distribution/publishFanout.js`，由 `PUT /api/admin/articles/[id]` 在文章首次发布成功后调用。

## 行为

- 只在文章第一次从草稿变成已发布时触发。之后再编辑、转草稿再发布，都不会重复排任务。
- 只处理 Markdown 文章。旧的 Tiptap 文档没有可直接分发的 Markdown，跳过。
- 按主阵地白名单建一条普通文章分发任务，`created_by` 记为 `publish-fanout`，`content_key` 为 `article:<slug>`。同一篇文章已有待领取或已领取的任务时复用该任务，不再新建。
- 任务计划时间推迟一个审核窗口（默认 24 小时）。窗口内智能体不会领取，站长可在 `/admin/article-distribution` 任务台取消或改期。
- 建任务失败只在保存状态里提示原因，文章发布照常完成。
- 分发链接带 `utm_source=<平台>&utm_medium=distribution`，与订单首次来源（#937）同一口径，见 `docs/specs/order-attribution.md`。

## 配置

在 Cloudflare Pages 后台站（`tuaran-admin-git`）的环境变量里设置：

| 变量 | 含义 | 默认 |
| --- | --- | --- |
| `DISTRIBUTION_FANOUT_PLATFORMS` | 主阵地平台 id，逗号分隔，例如 `juejin,zhihu` | 空，即不自动排任务 |
| `DISTRIBUTION_FANOUT_REVIEW_HOURS` | 审核窗口小时数，0 到 336 | `24` |

平台 id 以 `lib/distribution/platforms.js` 为准；不在列表里或智能体没有手册的平台会被忽略。
