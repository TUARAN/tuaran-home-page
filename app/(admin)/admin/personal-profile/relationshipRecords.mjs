export function groupRecords(notes) {
  const groups = new Map()
  for (const note of notes) {
    const match = /^关系原文｜([^｜]+)｜V([1-9]\d*)｜(\d{4}-\d{2}-\d{2})$/.exec(note.title)
    if (!match) continue
    const [, topic, version, date] = match
    if (!groups.has(topic)) groups.set(topic, [])
    groups.get(topic).push({ ...note, version: Number(version), date })
  }
  return Array.from(groups, ([topic, records]) => ({
    topic,
    records: records.sort((a, b) => b.version - a.version),
  }))
}
