import { getOptionalRequestContext } from '@cloudflare/next-on-pages'
import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { weeklyEdition } from '../../../../lib/admin/creationDesks'
import { AUTOMATION_GITHUB_WORKFLOWS, fetchGitHubWorkflowRuns } from '../../../../lib/automation/automationRunStats'
import { FRONTEND_WEEKLY_KEYS, readR2Json } from '../../../../lib/page-data/frontendWeeklyData'
import { githubResearchToken } from '../../../../lib/research/researchGitHubQueue'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

async function loadIndex(bucket) {
  const index = await readR2Json(bucket, FRONTEND_WEEKLY_KEYS.weeklyIndex).catch(() => null)
  if (Array.isArray(index?.issues)) return index
  const response = await fetch('https://2aran.com/api/frontend-weekly', { signal: AbortSignal.timeout(6000) })
  if (!response.ok) return null
  return (await response.json()).weekly
}

export async function GET(request) {
  const guard = await getOwnerOrReject(request)
  if (!guard.ok) return guard.response
  const env = getOptionalRequestContext()?.env || {}
  const key = 'frontend-weekly-sync'
  const [index, history] = await Promise.all([
    loadIndex(env.CONTENT_FEED).catch(() => null),
    fetchGitHubWorkflowRuns({ [key]: AUTOMATION_GITHUB_WORKFLOWS[key] }, { token: githubResearchToken(env) }),
  ])
  return Response.json({
    ...weeklyEdition(index, new URL(request.url).searchParams.get('issue')),
    available: Array.isArray(index?.issues),
    runs: (history[key] || []).slice(0, 5),
  }, { headers: { 'Cache-Control': 'no-store' } })
}
