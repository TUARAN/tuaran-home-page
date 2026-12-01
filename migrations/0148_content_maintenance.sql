-- 内容维护下架：命中的路径只显示「信息维护更新中」占位，不进公开列表。
-- restore_at 为毫秒时间戳；为空表示一直下架，过了该时间自动视为已上架（无需定时任务）。
-- 「立即恢复」直接删除对应行。
CREATE TABLE IF NOT EXISTS content_maintenance (
  path TEXT PRIMARY KEY,
  note TEXT NOT NULL DEFAULT '',
  restore_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_content_maintenance_restore_at ON content_maintenance(restore_at);

-- 初始数据：与 lib/content/maintenanceContent.js 静态清单一致。
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/companies/china-mobile-internet', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/people/hong-xiaoqin', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/companies/montnets', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/topics/china-mobile-mobilework', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/topics/ip-messaging-rcs-standoff', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/topics/workbuddy-sms-rcs-channel', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/topics/workbuddy-5g-sms-acp-current-session', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/topics/workbuddy-sms-personal-agent', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/topics/workbuddy-skillhub-sms', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/topics/oas-sms-agent-platform-design', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/topics/enterprise-sms-ip-messaging-code-numbers', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/articles/research/topics/cpaas-industry-evolution', '', NULL, 1796083200000, 1796083200000);
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at) VALUES ('/products/new-message-phone', '', NULL, 1796083200000, 1796083200000);
