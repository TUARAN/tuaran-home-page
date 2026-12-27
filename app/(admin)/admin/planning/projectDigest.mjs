const order = ['blocked', 'active', 'planned', 'completed', 'cancelled']

export function projectGroups(snapshot) {
  const groups = new Map()
  const catalog = new Map(snapshot.projectCatalog.map(item => [item.id, item]))
  const directions = new Map(snapshot.directions.map(item => [item.id, item.title]))
  const profiles = [...snapshot.projects]
  const known = new Set(profiles.map(profile => profile.projectId))
  for (const item of catalog.values()) {
    if (!known.has(item.id) && !snapshot.hierarchy?.projects.some(p => p.projectId === item.id)) {
      profiles.push({ projectId: item.id })
    }
  }
  for (const profile of profiles) {
    const info = catalog.get(profile.projectId)
    const group = profile.directionId || 'other'
    if (!groups.has(group)) groups.set(group, { id: group, title: directions.get(group) || '未分组', rows: [] })
    const steps = snapshot.milestones
      .filter(m => m.projectId === profile.projectId && m.directionId === profile.directionId)
      .map(m => {
        const tasks = snapshot.tasks.filter(t => t.milestoneId === m.id)
        const blocked = tasks.some(t => t.status === 'blocked')
        const rank = blocked ? 0 : order.indexOf(m.status)
        return { ...m, entityType: 'milestone', tasks, blocked, rank }
      })
      .sort((a, b) => a.rank - b.rank || (a.targetAt ?? Infinity) - (b.targetAt ?? Infinity))
    groups.get(group).rows.push({
      id: profile.projectId, name: info?.name || profile.name || profile.projectId,
      paused: profile.planningStatus === 'paused', steps,
      next: steps.length ? null : info?.next || profile.next || profile.summary,
    })
  }
  for (const group of groups.values()) {
    group.rows.sort((a, b) => (a.steps[0]?.rank ?? 5) - (b.steps[0]?.rank ?? 5))
  }
  return Array.from(groups.values())
}

export function stepAction(step) {
  if (step.status === 'planned') return ['开始', 'active']
  if (step.status === 'active' && step.tasks.every(t => ['done', 'cancelled'].includes(t.status))) return ['完成', 'completed']
  if (step.status === 'completed') return ['重新打开', 'active']
  if (step.status === 'blocked' && !step.blocked) return ['恢复', 'active']
  return null
}
