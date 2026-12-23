# 近期译稿补发计划

权威数据为 D1 `distribution_jobs` 及其结果；后台 `/admin/article-distribution` 页面开头展示全历史统计和补发计划。仓库 JSON 仅用于首次幂等导入，不是执行进度。不要再更新聊天附件。

分发任务台是统一调度中心：**建单、认领、分发**都记在同一套台账上；建单方与认领/执行方解耦，一方可以只建单，另一方可以只认领并分发，不因 `invoked_by` 不同而重复建单。

## 部署与首次导入

先部署 migration `0157_distribution_catchup.sql`、`0162_distribution_catchup_planned_at.sql`、`0168_distribution_job_claimed_by.sql` 与 `0170_distribution_catchup_batches.sql`，再部署代码。未执行迁移时管理 API 返回 `MIGRATION_REQUIRED`。本次开发没有执行线上迁移或导入。

`0170` 会新建 `distribution_catchup_batches`，并把历史上已有 `catchup_order` 的任务回填到首批补发任务（ID `00000000-0000-4000-a000-000000000001`），保留原有顺序、状态与备注。之后各批次的 `catchup_order` 在批次内从 1 起独立编号。

导入建单时若未显式指定 `plannedAt`，第 1 篇计划时间取导入时刻，之后每篇顺延一天；需要人工调整时仍用 `set_planned_at`。`0162` 只回填历史上 `planned_at = created_at` 的补发记录，不覆盖已手工调整的时间。

`import_catchup` 的 `order` 为大于等于 1 的整数，在**同一补发任务批次**内唯一；不再限制 1–10。省略 `order` 时自动追加到该批次当前最高顺序之后。未指定 `catchupBatchId` / `catchupBatchTitle` 时，默认写入历史首批批次（与 `0170` 回填批次相同），保证脚本批量导入仍落在同一任务里。指定 `catchupBatchTitle` 可新建批次；指定 `catchupBatchId` 可追加到已有进行中批次。

在仓库运行：

```sh
node scripts/import-distribution-catchup.mjs /tmp/distribution-catchup-import
```

生成十个 `import_catchup` 请求体，正文来自对应 research Markdown。用已有站长会话逐一 POST 到后台域名的 `/api/admin/distribution-jobs`，例如已有受保护 cookie jar 的运维客户端：

```sh
for request in /tmp/distribution-catchup-import/*.json; do
  curl --fail-with-body --silent --show-error --cookie "$ADMIN_COOKIE_JAR" \
    -H 'Content-Type: application/json' --data-binary "@$request" \
    "$ADMIN_ORIGIN/api/admin/distribution-jobs" || break
done
```

此处变量由操作者通过现有登录工具设置；不要在聊天粘贴凭据。导入 API 按顺序唯一键幂等，相同顺序不同 URL 拒绝，重复导入不重置结果、不重新签发 token。导入只建待核验任务，不触发平台发布。完成后 GET 管理 API，核对 `history.backlog` 顺序与 URL。页面空列表代表未导入，不代表已经完成。

## 统一节奏方案 B（建单与计划时间）

- 前一晚约 **21:00（北京时间）** 入库转译稿件（`grokbot_schedule` 建单或等价流程）。
- 夜里留给审批公开；合入代码不等于公开发布。
- 次日 **06:30** 分发当天第 1 篇、**14:30** 分发第 2 篇。
- 后台「新建分发」与 **管理 API** `POST /api/admin/distribution-jobs` 的 `create` 须**显式填写** `plannedAt`；省略时返回 `PLANNED_AT_REQUIRED`。站长界面计划时间默认为空，提交前必填。文章页站长按钮走 `POST /api/distribution/jobs`，默认按下一个北京时间 06:30 / 14:30 时段写入计划时间，`invokedBy` 默认 `t3_schedule`，由 T3 DeepSeek 定时任务承接；Shift/⌘ 点击可打开后台调整计划或平台。`datetime-local` 按浏览器本地时区（一般为北京时间）填写。`import_catchup` / 带 `catchupOrder` 的建单仍可按顺序顺延计划时间。

## 每日执行协议

北京时间每天 06:30 与 14:30 由 T3 定时任务使用 T3 DeepSeek V4.1 Flash 衔接以下协议；不再转交 Codex 代班，也不再依赖人工线程领取。正常两篇由 grokbot 前一晚约 21:00（含周末）写好次日 2 篇转译，检查通过后合入，争取 22:00 前完成；合入不等于公开发布，夜里留给审批公开。早间 06:00-07:00 只发当天 2 篇里已公开的第 1 篇；下午 14:00-15:00 只发当天 2 篇里已公开的第 2 篇。到时段仍未公开就先不发，也不另找文章；已发出或审核中的平台不重发。

### 认领顺序（普通排队优先，补发其次）

1. **先** POST `{"action":"claim_pending","claimedBy":"t3_schedule"}`（或 `grokbot_schedule`）。服务器在普通 `pending` 队列（`catchup_order IS NULL`）中，按 `planned_at`（缺省则 `created_at`）**到期**先后认领最早的一条，**不限制**建单时的 `invoked_by`。返回含 `job`、`token`、`tokenExpiresAt`；`job.invokedBy` / `job.createdBy` 保留建单者，`job.claimedBy` 为本次认领方。`job: null` 表示没有可到期的普通排队单。
2. 仅当 `claim_pending` 返回 `job: null` 时，再 POST `{"action":"claim_catchup"}`。补发专用，不与普通排队混用。
3. 当天正常两篇按上述两个时段分开发布；补发另计一篇，由早间任务在普通单领完后走 `claim_catchup` 领取，下午任务只续跑当天已领取且未完成的同一篇，不另领新稿。
4. `claim_catchup`：服务器按上海日期，在**最早尚未完结的补发任务批次**内，选择 `catchup_order` 最前、计划时间已到、未完成、未暂停且此前未领取过的补稿。可选传 `catchupBatchId` 只在该批次内领取。每日主键保证重复、并发调用都只能取得同一篇；当天完成也不能再领下一篇。未完成不自动续跑，次日直接领取下一篇未领取的补稿，旧稿留在记录中。返回 `job: null` 时没有到期补稿；响应含 `batchId`。
5. 使用返回 `job.remaining`（补发）或认领到的 `platformIds`（普通）作为允许处理的平台。先到平台核验是否已有成稿；没有台账记录不能当作从未发布。已发布及审核中的已有证据会从 remaining 排除。跳过/取消为本轮终态，需要人工恢复时先调整计划，不自动重发。
6. 补发场景下，对领取的文章仍可通过现有 `create` 管理 API 建本轮执行任务（remaining 平台），服务器再次检查当天名额、剔除历史成功平台。普通排队在 `claim_pending` 已返回 token 时，**不要**再对同一内容重复 `create`。
7. 按 token 走现有 agent API 领取、回报、复盘、收尾；不要直接 SQL 写结果。计划行和本轮任务按文章归并。失败和草稿不自动续跑；平台收稿即报 `published`，附成稿或回执链接，备注写明投稿凭据和审核反馈。审核中、审核未通过都不重发。仅点击、草稿或提交前拦截不计发布。
8. 阻塞、核验情况用 `set_admin_note`，计划时间用 `set_planned_at`；结果必须包含真实链接、执行者和模型（T3 定时执行时 agent 填 `T3`，model 填 `DeepSeek V4.1 Flash`）。计划任务无须伪造成功回报来关闭，完成进度由全历史平台结果计算。
9. 定时任务建单时调用者填 `t3_schedule` 或 `grokbot_schedule`。任务台把仍为 pending 的任务分为「待处理」（站长手动、需要人工判断）和「排队中」（补发计划或定时任务接手）；计划时间按北京时间显示，列表按计划时间排序，同一分钟内按补发顺序排列。

### 管理 API 摘要

| action | 用途 |
| --- | --- |
| `create`（管理 API） | 建单；必填 `plannedAt`；`invokedBy` 记建单调用者 |
| `claim_pending` | 认领到期普通 `pending` 单；`claimedBy` 记认领方；返回 token |
| `claim_catchup` | 仅补发计划；按日、批次与批次内顺序；可选 `catchupBatchId` |
| `merge_pending_catchup` | 将指定 `ids` 的普通 `pending` 单并入补发任务（写入 `catchup_batch_id` 与批次内 `catchup_order`），不取消。须新建时传 `catchupBatchTitle`，追加时传 `catchupBatchId`。同一篇文章若有多条平台批，只给最早一批的锚定任务写入 `catchup_order`；同篇其余批保留为 `pending` 执行批、备注指向锚定任务，且不再被 `claim_pending` 领取。多篇则各占批次内一个补发顺序。 |
| `import_catchup` | 导入补发计划行；`order` 在批次内唯一，可省略以自动追加；可带 `catchupBatchId` / `catchupBatchTitle` |
| `pause` | 暂停待处理或执行中的任务；清空领取 token 与领取占位，普通排队和补发计划都不再领取 |
| `resume` | 启动已暂停任务，恢复为 `pending`，到计划时间后可再次被领取 |
| `set_planned_at` | 修改计划执行时间（毫秒或 ISO 8601），同步同篇任务 |
| `cancel` / `cancel_batch` | 取消待处理、执行中或已暂停的任务，原领取 token 失效 |
| `delete` / `delete_batch` | 删除已取消、已完成或已暂停的任务；待处理和执行中须先取消 |

后台任务台（非补发筛选）可多选普通 `pending` 任务，点「并入补发任务」，选择新建补发任务或追加到进行中任务，等价于 `merge_pending_catchup`。

「核验与补发」页按 `history.catchupBatches` 分任务展示进度；`history.backlog` 仍为跨批次扁平列表（先批次创建时间、再批次内顺序），供自动化与旧调用方使用。点击「查看任务」进入任务台（`?tab=jobs&scope=catchup`，可加 `batch=<批次 ID>` 只看一批），按批次内顺序查看逐篇状态、计划时间、回执和备注。筛选在合并执行批次后、分页前生效。

历史统计在服务端读取所有任务与结果，独立于列表分页、筛选。文章口径是内容键+形态，无内容键按 URL；平台项是每篇每平台去重。历史 reviewing 并入已发布，收稿证据优先于非成功结果，其余按最新回报。文章状态按失败、待处理、已发、跳过、取消优先排序，故混合状态不是“全部平台发布率”；草稿计待处理。暂不计算百分比。聚合当前全量读取，与现有任务列表相同，规模明显增长时应改 SQL 聚合。

同日领取记录永久保留，不通过删除台账释放名额。自动化不得删除补发计划；管理删除受外键保护。此协议不能替代平台端发布前核验，也不提供外部平台事务锁。