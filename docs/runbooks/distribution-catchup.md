# 近期译稿补发计划

权威数据为 D1 `distribution_jobs` 及其结果；后台 `/admin/article-distribution` 页面开头展示全历史统计和补发计划。仓库 JSON 仅用于首次幂等导入，不是执行进度。不要再更新聊天附件。

## 部署与首次导入

先部署 migration `0157_distribution_catchup.sql` 与 `0162_distribution_catchup_planned_at.sql`，再部署代码。未执行迁移时管理 API 返回 `MIGRATION_REQUIRED`。本次开发没有执行线上迁移或导入。

导入建单时若未显式指定 `plannedAt`，第 1 篇计划时间取导入时刻，之后每篇顺延一天；需要人工调整时仍用 `set_planned_at`。`0162` 只回填历史上 `planned_at = created_at` 的补发记录，不覆盖已手工调整的时间。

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

此处变量由操作者通过现有登录工具设置；不要在聊天粘贴凭据。导入 API 按顺序唯一键幂等，相同顺序不同 URL 拒绝，重复导入不重置结果、不重新签发 token。导入只建待核验任务，不触发平台发布。完成后 GET 管理 API，核对 `history.backlog` 十条及顺序、URL。页面空列表代表未导入，不代表已经完成。

## 每日执行协议

北京时间每天 06:30 与 14:30 由 T3 定时任务使用 T3 DeepSeek V4.1 Flash 衔接以下协议；不再转交 Codex 代班，也不再依赖人工线程领取。正常两篇由 grokbot 前一晚约 21:00（含周末）写好次日 2 篇转译，检查通过后合入，争取 22:00 前完成；合入不等于公开发布，夜里留给审批公开。早间 06:00-07:00 只发当天 2 篇里已公开的第 1 篇；下午 14:00-15:00 只发当天 2 篇里已公开的第 2 篇。到时段仍未公开就先不发，也不另找文章；已发出或审核中的平台不重发。

1. 当天正常两篇按上述两个时段分开发布；补发另计一篇，由早间任务领取，下午任务只续跑当天已领取且未完成的同一篇，不另领新稿。
2. POST `{"action":"claim_catchup"}`。服务器按上海日期，选择顺序最前、计划时间已到、未完成且此前未领取过的补稿。每日主键保证重复、并发调用都只能取得同一篇；当天完成也不能再领下一篇。未完成不自动续跑，次日直接领取下一篇未领取的补稿，旧稿留在记录中。返回 `job: null` 时没有到期补稿。
3. 使用返回 `job.remaining` 作为允许处理的平台。先到平台核验是否已有成稿；没有台账记录不能当作从未发布。已发布及审核中的已有证据会从 remaining 排除。跳过/取消为本轮终态，需要人工恢复时先调整计划，不自动重发。
4. 对领取的文章通过现有 `create` 管理 API 建本轮任务，沿用原 `contentKey`、URL，仅传 remaining 平台及正文。服务器再次检查当天名额、剔除历史成功平台。按返回 token 走现有 agent API 领取、回报、复盘、收尾；不要直接 SQL 写结果。计划行和本轮任务按文章归并。失败和草稿不自动续跑；平台收稿即报 `published`，附成稿或回执链接，备注写明投稿凭据和审核反馈。审核中、审核未通过都不重发。仅点击、草稿或提交前拦截不计发布。
5. 阻塞、核验情况用 `set_admin_note`，计划时间用 `set_planned_at`；结果必须包含真实链接、执行者和模型（T3 定时执行时 agent 填 `T3`，model 填 `DeepSeek V4.1 Flash`）。计划任务无须伪造成功回报来关闭，完成进度由全历史平台结果计算。
6. 定时任务建单时调用者填 `t3_schedule`。任务台把仍为 pending 的任务分为「待处理」（站长手动、需要人工判断）和「排队中」（补发计划或定时任务接手）；计划时间按北京时间显示，列表按计划时间排序，同一分钟内按补发顺序排列。

本轮十篇共用一条「核验与补发」汇总，进度直接按现有补发计划计算。点击「查看任务」进入任务台（`?tab=jobs&scope=catchup`），按补发顺序查看逐篇状态、计划时间、回执和备注。筛选在合并执行批次后、分页前生效。

历史统计在服务端读取所有任务与结果，独立于列表分页、筛选。文章口径是内容键+形态，无内容键按 URL；平台项是每篇每平台去重。历史 reviewing 并入已发布，收稿证据优先于非成功结果，其余按最新回报。文章状态按失败、待处理、已发、跳过、取消优先排序，故混合状态不是“全部平台发布率”；草稿计待处理。暂不计算百分比。聚合当前全量读取，与现有任务列表相同，规模明显增长时应改 SQL 聚合。

同日领取记录永久保留，不通过删除台账释放名额。自动化不得删除补发计划；管理删除受外键保护。此协议不能替代平台端发布前核验，也不提供外部平台事务锁。
