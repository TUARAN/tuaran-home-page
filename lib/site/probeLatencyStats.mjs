const DAY_MS = 24 * 60 * 60 * 1000
const PROBE_LOOKBACK_MS = 7 * DAY_MS

const PROBE_OK_FILTER = `http_status >= 200 AND http_status < 400 AND duration_ms > 0`

/** 近 7 日可用性探测（Globalping / 小眼睛）均值；无样本时回退最近一次成功耗时。 */
export async function fetchProbeLatencySummary(db, now = Date.now()) {
  if (!db) return { avgLatencyMs: null, lastProbeLatencyMs: null }
  try {
    const [avgRow, lastRow] = await Promise.all([
      db
        .prepare(
          `SELECT AVG(duration_ms) AS avg_ms, COUNT(*) AS total
           FROM blogger_eye_runs
           WHERE scheduled_at >= ?1 AND ${PROBE_OK_FILTER}`,
        )
        .bind(now - PROBE_LOOKBACK_MS)
        .first(),
      db
        .prepare(
          `SELECT duration_ms AS last_ms
           FROM blogger_eye_runs
           WHERE ${PROBE_OK_FILTER}
           ORDER BY scheduled_at DESC
           LIMIT 1`,
        )
        .first(),
    ])
    const total = Math.max(0, Number(avgRow?.total) || 0)
    const avgLatencyMs = total > 0 ? Math.round(Number(avgRow?.avg_ms) || 0) : null
    const lastProbeLatencyMs = Math.round(Number(lastRow?.last_ms) || 0) || null
    return { avgLatencyMs, lastProbeLatencyMs }
  } catch {
    return { avgLatencyMs: null, lastProbeLatencyMs: null }
  }
}

/** @deprecated 使用 fetchProbeLatencySummary */
export async function fetchRecentProbeLatencyMs(db, now = Date.now()) {
  const { avgLatencyMs, lastProbeLatencyMs } = await fetchProbeLatencySummary(db, now)
  return avgLatencyMs ?? lastProbeLatencyMs
}