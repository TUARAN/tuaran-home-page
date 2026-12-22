// 仅统计登记的处置。一次验收最多对应最后一次处置，不把分派当成操作。
export function reviewOperations(incidents) {
  const groups = new Map()
  for (const row of incidents) {
    const attempts = row.actions.filter(action => action.method)
    attempts.forEach(({ executor, method, recorded }, index) => {
      const key = JSON.stringify([executor, method])
      if (!groups.has(key)) groups.set(key, { key, executor, method, count: 0, verified: 0, pending: 0, response: [], recovery: [] })
      const group = groups.get(key)
      group.count++
      if (!index) group.response.push(recorded - row.detected)
      if (index !== attempts.length - 1) return
      if (!row.ended) group.pending++
      if (row.receipt > recorded) {
        group.verified++
        group.recovery.push(row.receipt - recorded)
      }
    })
  }
  return Array.from(groups.values())
}
