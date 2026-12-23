export function writingDayFiles(queue, date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return []
  const pending = new Map(queue.pending.map(item => [item.sourcePath, item]))
  return queue.files.filter(item => item.filename.startsWith(date + '-')).map(file => {
    const review = pending.get(file.sourcePath)
    return {
      sourcePath: file.sourcePath,
      title: review?.title || file.title || file.slug,
      reason: review ? review.reason || 'new' : 'published',
    }
  })
}

export function weeklyEdition(index, requestedId) {
  const issues = (index?.issues || []).filter(item => Number(item?.id) > 0).sort((a, b) => b.id - a.id)
  const issue = requestedId ? issues.find(item => String(item.id) === requestedId) : issues[0]
  return {
    updatedAt: index?.updatedAt || null,
    editions: issues.map(({ id, title }) => ({ id, title })),
    issue: issue || null,
  }
}
