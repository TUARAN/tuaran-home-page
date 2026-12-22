-- #937 入口事件段：订单记录首次来源（first touch）。
-- 只记来源平台、媒介、活动与落地路径；不存 IP、UA 以外的个人信息，不做跨身份合并。
-- 代码在本迁移执行前会跳过写入这些列（下单不受影响），执行后新订单才有来源。

ALTER TABLE paid_orders ADD COLUMN entry_source TEXT;
ALTER TABLE paid_orders ADD COLUMN entry_medium TEXT;
ALTER TABLE paid_orders ADD COLUMN entry_campaign TEXT;
ALTER TABLE paid_orders ADD COLUMN entry_path TEXT;
ALTER TABLE paid_orders ADD COLUMN entry_at INTEGER;

CREATE INDEX IF NOT EXISTS idx_paid_orders_entry_source_created
  ON paid_orders (entry_source, created_at DESC);
