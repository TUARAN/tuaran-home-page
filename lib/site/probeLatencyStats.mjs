const DAY_MS = 24 * 60 * 60 * 1000

/** 近 24 小时可用性探测成功样本的首页响应耗时均值（Globalping / 小眼睛）。 */
export async function fetchRecentProbeLatencyMs(db, now = Date.now()) {
  if (!db) return null
  try {
    const row = await db
      .prepare(
        `SELECT AVG(duration_ms) AS avg_ms, COUNT(*) AS total
         FROM blogger_eye_runs
         WHERE scheduled_at >= ?1
           AND http_status >= 200
           AND http_status < 400
           AND duration_ms > 0`,
      )
      .bind(now - DAY_MS)
      .first()
    const total = Math.max(0, Number(row?.total) || 0)
    if (total < 1) return null
    return Math.round(Number(row?.avg_ms) || 0)
  } catch {
    return null
  }
}