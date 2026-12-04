-- 同一读者对同一篇文章只保留最新一条点赞通知。
-- 再点赞由接口跳过；这里的唯一索引挡住并发下的第二条写入。

DELETE FROM comment_notifications
WHERE type = 'content_like'
  AND id IN (
    SELECT older.id
    FROM comment_notifications AS older
    WHERE older.type = 'content_like'
      AND EXISTS (
        SELECT 1
        FROM comment_notifications AS newer
        WHERE newer.type = 'content_like'
          AND newer.recipient_user_id = older.recipient_user_id
          AND newer.actor_user_id = older.actor_user_id
          AND newer.article_key = older.article_key
          AND newer.id > older.id
      )
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_comment_notifications_content_like_once
  ON comment_notifications (recipient_user_id, actor_user_id, article_key)
  WHERE type = 'content_like';
