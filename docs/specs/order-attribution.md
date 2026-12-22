# 订单首次来源归因契约

> 2026-12-22 起生效。对应 Issue #937「入口事件」段，经营中心总规划见 #932。

## 范围

- 回答一个问题：同一批成熟订单里，访客第一次进站来自哪个平台、哪个落地页。
- 口径为**订单级、首次触达**。不合并匿名访客与登录身份，不计算跨阶段用户转化率，不把外跳当成交。

## 采集

| 项 | 规则 |
|---|---|
| 写入时机 | 站点外壳 `SiteBehaviorAnalytics` 首次挂载，调用 `captureFirstTouch()` |
| 存储 | 第一方 cookie `tuaran_attr`，30 天，`SameSite=Lax`，已有值不覆盖 |
| 来源判定 | 先看 `utm_source`；没有时按 referrer host 映射（`lib/site/attribution.mjs` 的 `REFERRER_SOURCES`）；站内跳转不写；都没有记 `direct` |
| 来源标识 | 与分发平台 id 一致（`twitter`、`juejin`、`xiaohongshu`…）；AI 搜索记 `chatgpt`、`perplexity` 等，媒介 `ai` |
| 落地路径 | 只存 pathname，不存查询串和锚点 |
| 不采集 | IP、邮箱、账号、完整 referrer URL |

## 落库

- 迁移 `0171_order_attribution.sql` 给 `paid_orders` 加 `entry_source`、`entry_medium`、`entry_campaign`、`entry_path`、`entry_at`。
- `/api/pay/create` 读 cookie，服务端重新校验字段后由 `recordOrderAttribution` 单独 `UPDATE`。迁移未执行时只跳过归因，下单不受影响。
- 30 分钟内复用的旧订单保留首次下单时的来源。

## 分发回链

- 分发任务 JSON 给出 `sourceLinks`、`shortLinks`（键为平台 id），链接带 `utm_source=<平台 id>&utm_medium=distribution&utm_campaign=distribution`。
- 首发短链 `/s/<code>` 跳转时把 `utm_*` 转交给目标页；目标已有 `utm_source` 时不覆盖。

## 呈现

- `/admin/business/funnel` 在七日成熟订单群上按首次来源、落地页拆分。最近 7 天的订单不参与。
- 空来源单列「未记录来源」，不并入 `direct`。迁移未执行时显示「未接入」，不显示 0。

## 已知局限

- 同一访客换设备、清 cookie 会被视为新来源。
- 部分平台跳转去掉 referrer，且智能体没换成带 utm 的短链时，会落到 `direct` 或中转域名。
- 站长测试订单尚未排除，样本小时只看方向，不下结论。
