/**
 * 今日登录人数。
 * 账号目录的 last_seen_at 只在登录握手时更新，会话最长 7 天。
 * 只看目录会漏掉今天仍在登录态里阅读的人，所以再并上今日有效阅读里的登录用户。
 * 同一个人只计一次。今日注册不在这里算。
 */
export function countLoginsToday(users, activeReaderIds, todayStart) {
  const start = Number(todayStart) || 0
  const ids = new Set()

  for (const user of users || []) {
    const id = String(user?.id || '').trim()
    if (!id || Number(user.lastSeenAt) < start) continue
    ids.add(id)
  }

  for (const raw of activeReaderIds || []) {
    const id = String(raw || '').trim()
    if (id) ids.add(id)
  }

  return ids.size
}
