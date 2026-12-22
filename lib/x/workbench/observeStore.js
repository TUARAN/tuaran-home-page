import { latestObservedReportUpload, loadObservedActions } from '../../interaction/dailyTop/ownActivity.js'
import { OBSERVED_AGENTS, agentFootnote, blankActions, statReportDate } from './observeCore.js'
import { blankOutcomeMetrics, loadXOutcomeMetrics } from '../actionOutcomes.js'
import { loadPoolPersonas } from './poolPersonas.js'
import { accountKey } from './workbenchCore.js'

function missingTable(error) {
  return /no such table/i.test(String(error?.message || error))
}

/** 公开首页展示账号池里每个自有智能体的当日动作，不混第三方热榜或账号榜。 */
export async function observeHome(db, _options = {}, now = Date.now()) {
  const reportDate = statReportDate(now)
  const gaps = []
  let reportsUnavailable = false

  const poolHandles = OBSERVED_AGENTS.map((agent) => agent.handle)
  let actionsByHandle = new Map()
  let lastUploadedAt = null
  try {
    actionsByHandle = await loadObservedActions(db, { handles: poolHandles, reportDate })
    lastUploadedAt = await latestObservedReportUpload(db, { handles: poolHandles, reportDate })
  } catch (error) {
    if (!missingTable(error)) throw error
    reportsUnavailable = true
    gaps.push('插件日报暂时读不到，动作次数显示未采集。')
  }

  // 动作效果三项（#939）。0159 未执行时整块显示未采集，不影响动作次数。
  let outcomes = { unavailable: true, metrics: new Map() }
  try {
    outcomes = await loadXOutcomeMetrics(db, { handles: poolHandles, now })
  } catch (error) {
    if (!missingTable(error)) throw error
  }
  if (outcomes.unavailable) gaps.push('动作效果数据暂时读不到，三项指标显示未采集。')

  let personasByHandle = {}
  try {
    personasByHandle = await loadPoolPersonas(db)
  } catch (error) {
    if (!missingTable(error)) throw error
  }

  return {
    ok: true,
    reportDate,
    lastUploadedAt,
    gaps,
    reportsUnavailable,
    agents: OBSERVED_AGENTS.map((agent) => {
      const key = agent.handle.toLowerCase()
      const personaRow = personasByHandle[accountKey(agent.handle)] || null
      return {
        name: agent.name,
        handle: agent.handle,
        market: agent.market,
        persona: personaRow?.persona || { role: '', goal: '', tone: '' },
        personaSource: personaRow?.source || 'default',
        actions: reportsUnavailable ? blankActions() : (actionsByHandle.get(key) || blankActions()),
        audience: outcomes.audiences?.get(key) || null,
        outcomes: outcomes.metrics.get(key) || blankOutcomeMetrics(),
      }
    }),
    footnote: agentFootnote({ reportDate, lastUploadedAt }),
  }
}