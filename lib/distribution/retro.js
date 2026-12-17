// 分发任务复盘（#743）：执行者收尾前提交本次执行情况与改进建议。
// 问题用固定分类，后台不调用大模型也能按分类、按执行者汇总；共性问题再由站长决定改代码、手册还是 harness。

import { normalizeExecutor } from './executors.js'

// 问题分类：新增分类时同步 harness「任务台模式」的复盘说明（由 RETRO_CATEGORY_HINT 生成）。
export const RETRO_ISSUE_CATEGORIES = {
  skipped_verify: '跳过或简化手册核对',
  non_final_url: '回报了编辑器 / 草稿等非成稿链接',
  duplicate_author_block: '作者介绍或标题重复',
  image_not_uploaded: '图片未转存、裂图或占位未清',
  parallel_platforms: '多平台并行、赶进度',
  login_handoff: '登录态或交接站长',
  selector_stale: '选择器失效或页面改版',
  misread_task_json: '误读任务 JSON 或规则',
  overwrote_editor: '覆盖了编辑器已有内容',
  rights_or_type: '权利声明或文章类型选择',
  title_summary_tags: '标题、摘要或标签填写',
  tooling: '浏览器工具或脚本调用出错',
  other: '其他',
}

// 归因：区分执行者自身问题和手册、平台、环境问题，前者进执行者备注，后者改手册或系统。
export const RETRO_CAUSES = {
  self: '执行者自身',
  playbook: '手册或规则不清',
  platform: '平台变化或风控',
  environment: '环境（浏览器、网络、登录态）',
}

export const RETRO_CATEGORY_HINT = Object.keys(RETRO_ISSUE_CATEGORIES).map((key) => `\`${key}\``).join('、')
export const RETRO_CAUSE_HINT = Object.keys(RETRO_CAUSES).map((key) => `\`${key}\``).join('、')

const MAX_ISSUES = 20

function text(value, max) {
  return String(value ?? '').trim().slice(0, max)
}

function line(value, max) {
  return text(value, max * 2).replace(/\s+/g, ' ').slice(0, max)
}

export function normalizeDistributionRetro(raw, { platformIds = [] } = {}) {
  const rawAgent = line(raw?.agent, 60)
  const rawModel = line(raw?.model, 100)
  if (!rawAgent) throw new RangeError('AGENT_REQUIRED')
  if (!rawModel) throw new RangeError('MODEL_REQUIRED')
  const { agent, model } = normalizeExecutor({ agent: rawAgent, model: rawModel })
  const summary = text(raw?.summary, 2000)
  if (!summary) throw new RangeError('RETRO_SUMMARY_REQUIRED')
  if (raw?.issues != null && !Array.isArray(raw.issues)) throw new RangeError('INVALID_RETRO_ISSUES')
  const issues = (raw?.issues || []).slice(0, MAX_ISSUES).map((issue) => {
    const category = String(issue?.category || '')
    if (!RETRO_ISSUE_CATEGORIES[category]) throw new RangeError(`INVALID_RETRO_CATEGORY:${category || 'empty'}`)
    const cause = String(issue?.cause || '')
    if (!RETRO_CAUSES[cause]) throw new RangeError(`INVALID_RETRO_CAUSE:${cause || 'empty'}`)
    const platformId = String(issue?.platformId || '')
    if (platformId && !platformIds.includes(platformId)) throw new RangeError('PLATFORM_NOT_IN_JOB')
    const detail = text(issue?.detail, 1000)
    if (!detail) throw new RangeError('RETRO_ISSUE_DETAIL_REQUIRED')
    return { category, cause, platformId, detail }
  })
  const suggestions = {
    forSelf: text(raw?.suggestions?.forSelf, 1000),
    forPlaybook: text(raw?.suggestions?.forPlaybook, 1000),
    forHarness: text(raw?.suggestions?.forHarness, 1000),
  }
  // P2 下发执行者备注后，复盘里逐条反馈；P1 先原样收下。
  const noteFeedback = (Array.isArray(raw?.noteFeedback) ? raw.noteFeedback : []).slice(0, 20).map((item) => ({
    noteId: line(item?.noteId, 60),
    applied: Boolean(item?.applied),
    helped: item?.helped == null ? null : Boolean(item.helped),
    comment: text(item?.comment, 500),
  }))
  return { agent, model, summary, issues, suggestions, noteFeedback }
}

// 客观信号：被接口拒绝过、有平台回报多次、有平台未成功时，复盘不能报「无问题」。
export function retroSignals({ results = [], events = [], successStatuses = [] } = {}) {
  const signals = []
  const retried = results.filter((result) => (Number(result.attempts) || 1) > 1).map((result) => result.platformId)
  if (retried.length) signals.push(`retried:${retried.join(',')}`)
  // 跳过（本轮不执行）不算未成功，原因已写在回报 notes 里（#897）。
  const failed = results
    .filter((result) => !successStatuses.includes(result.status) && result.status !== 'skipped')
    .map((result) => result.platformId)
  if (failed.length) signals.push(`not_succeeded:${failed.join(',')}`)
  if (events.length) signals.push(`rejected:${events.length}`)
  return signals
}
