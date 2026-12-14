export const HOME_FRONTEND_WEEKLY_LIMIT = 5
export const FRONTEND_WEEKLY_PATH = '/frontend-weekly'

function issueId(issue) {
  const id = Number(issue?.id)
  return Number.isFinite(id) ? id : 0
}

function sectionLabel(title) {
  return String(title || '').replace(/^[^\p{L}\p{N}]+/u, '').trim()
}

export function selectLatestWeeklyIssue(weekly) {
  const issues = Array.isArray(weekly?.issues) ? weekly.issues : []
  let latest = null
  for (const issue of issues) {
    if (!issue || typeof issue !== 'object') continue
    if (!latest || issueId(issue) > issueId(latest)) latest = issue
  }
  return latest
}

export function selectHomeFrontendWeeklyPreview(weekly, limit = HOME_FRONTEND_WEEKLY_LIMIT) {
  const cap = Math.min(Math.max(Number(limit) || 0, 0), HOME_FRONTEND_WEEKLY_LIMIT)
  const issue = selectLatestWeeklyIssue(weekly)
  if (!issue || cap === 0) return { issueId: null, issueTitle: '', items: [] }

  const items = []
  const sections = Array.isArray(issue.sections) ? issue.sections : []
  for (const section of sections) {
    const label = sectionLabel(section?.title)
    const sectionItems = Array.isArray(section?.items) ? section.items : []
    for (const item of sectionItems) {
      const title = String(item?.title || '').trim()
      const href = String(item?.href || '').trim()
      if (!title || !href) continue
      items.push({
        title,
        href,
        summary: String(item?.summary || '').trim(),
        section: label,
      })
      if (items.length >= cap) break
    }
    if (items.length >= cap) break
  }

  return {
    issueId: issueId(issue) || null,
    issueTitle: String(issue.title || '').trim(),
    items,
  }
}

export function homeFrontendWeeklyKicker(preview) {
  const title = String(preview?.issueTitle || '')
  const matched = title.match(/第\s*(\d+)\s*期/)
  if (matched) return { zh: `第${matched[1]}期`, en: `Issue ${matched[1]}` }
  if (preview?.issueId) return { zh: `第${preview.issueId}期`, en: `Issue ${preview.issueId}` }
  return { zh: '每周更新', en: 'Weekly' }
}
