-- 内容维护下架：涉政人事敏感调研先下架复核，详情页显示「信息维护更新中」。
-- 与 lib/content/maintenanceContent.js 的静态清单保持一致。
INSERT OR IGNORE INTO content_maintenance (path, note, restore_at, created_at, updated_at)
VALUES ('/articles/research/topics/ccporg-organization-plaza', '涉政人事敏感内容下架复核', NULL, 1797499200000, 1797499200000);
