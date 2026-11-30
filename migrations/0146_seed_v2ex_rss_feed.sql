-- 为「我的 RSS 订阅」补充 V2EX 全站主题 RSS（排在 AI HOT 之后）。
-- INSERT OR IGNORE 避免覆盖站长已经在管理台修改过的同名条目。
INSERT OR IGNORE INTO rss_feeds
  (id, site_name, site_url, rss_url, description, category, published, sort_order, created_at)
VALUES (
  'v2ex',
  'V2EX',
  'https://www.v2ex.com/',
  'https://www.v2ex.com/index.xml',
  '面向创意工作者的技术社区，RSS 覆盖全站最新主题帖，适合跟踪中文开发者讨论、招聘与产品动态。',
  '技术 / 社区',
  1,
  55,
  1793529600000
);