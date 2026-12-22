import {
  GROKBOT_PLAYBOOK_VERSION,
  grokbotFollowFriendSignals,
  grokbotGrayRules,
  grokbotPostTypeSlots,
  grokbotQualityChecks,
  grokbotRetainRules,
  grokbotUnfollowRules,
} from './grokbotPlaybook.js'

/** @typedef {{ uf: string[], rt: string[], gz: string[], qc: string[] }} GrokbotRuleSelection */

/** @type {GrokbotRuleSelection} */
export const GROKBOT_DEFAULT_SELECTION = {
  uf: ['UF-01', 'UF-02', 'UF-03', 'UF-04'],
  rt: ['RT-01', 'RT-02', 'RT-03', 'RT-05'],
  gz: ['GZ-03', 'GZ-04'],
  qc: ['QC-01', 'QC-02', 'QC-03'],
}

/** @typedef {{ ff: string[] }} GrokbotFriendSelection */

/** @type {GrokbotFriendSelection} */
export const GROKBOT_DEFAULT_FRIEND_SELECTION = {
  ff: ['FF-01', 'FF-02', 'FF-03', 'FF-04', 'FF-05'],
}

export function grokbotFriendSelectionKey(id) {
  return `ff:${id}`
}

export function friendSelectionSetFromGroups(selection) {
  const set = new Set()
  for (const id of selection.ff || []) set.add(grokbotFriendSelectionKey(id))
  return set
}

export function friendSelectionFromSet(set) {
  /** @type {GrokbotFriendSelection} */
  const next = { ff: [] }
  for (const key of set) {
    const [, id] = key.split(':')
    if (id) next.ff.push(id)
  }
  next.ff.sort()
  return next
}

export function grokbotSelectionKey(group, id) {
  return `${group}:${id}`
}

export function selectionSetFromGroups(selection) {
  const set = new Set()
  for (const id of selection.uf || []) set.add(grokbotSelectionKey('uf', id))
  for (const id of selection.rt || []) set.add(grokbotSelectionKey('rt', id))
  for (const id of selection.gz || []) set.add(grokbotSelectionKey('gz', id))
  for (const id of selection.qc || []) set.add(grokbotSelectionKey('qc', id))
  return set
}

export function selectionFromSet(set) {
  /** @type {GrokbotRuleSelection} */
  const next = { uf: [], rt: [], gz: [], qc: [] }
  for (const key of set) {
    const [group, id] = key.split(':')
    if (group && id && Object.prototype.hasOwnProperty.call(next, group)) next[group].push(id)
  }
  for (const group of Object.keys(next)) next[group].sort()
  return next
}

function linesForRules(rows, selectedIds, formatter) {
  const wanted = new Set(selectedIds)
  return rows.filter((row) => wanted.has(row.id)).map(formatter)
}

/**
 * @param {{
 *   selection?: GrokbotRuleSelection,
 *   batchLimit?: number,
 *   whitelist?: string,
 *   listOnly?: boolean,
 * }} options
 */
export function buildGrokbotFollowingPrompt(options = {}) {
  const selection = options.selection || GROKBOT_DEFAULT_SELECTION
  const batchLimit = Number.isFinite(options.batchLimit) ? options.batchLimit : 50
  const whitelist = String(options.whitelist || '').trim()
  const listOnly = options.listOnly === true

  const retain = linesForRules(
    grokbotRetainRules,
    selection.rt,
    (r) => `- ${r.id} ${r.signal}：${r.threshold}。${r.action}`,
  )
  const unfollow = linesForRules(
    grokbotUnfollowRules,
    selection.uf,
    (r) => `- ${r.id} ${r.signal}：${r.threshold}。${r.action}`,
  )
  const gray = linesForRules(
    grokbotGrayRules,
    selection.gz,
    (r) => `- ${r.id} ${r.cue}：${r.condition} → ${r.resolution}`,
  )
  const qc = linesForRules(
    grokbotQualityChecks,
    selection.qc,
    (r) => `- ${r.id} ${r.item}：${r.pass}`,
  )

  const parts = [
    'Grokbot，请按下列规则治理我的 X following 列表，并连续执行取关（不要先只出名单等我确认）。',
    '',
    '【红线】',
    '- 仅处理 following，不动 followers。',
    '- 确认前不要代我发帖或发推。',
    '- 不要擅自扩大范围（只执行下列勾选的规则）。',
    listOnly
      ? '- 仅演练：本轮只复述规则与模拟输出，不实际取关。'
      : `- 按规则连续执行取关；单批上限 ${batchLimit}；已回关、命中保留、或证据不足则跳过。`,
    '- 候选若已锁定于快照时刻，快照之后新增的关注不纳入本轮。',
    '',
    '【保留规则 · 优先于取关】',
    retain.length ? retain.join('\n') : '-（未勾选保留规则，请先在页上勾选 RT）',
    '',
    '【取关规则】',
    unfollow.length ? unfollow.join('\n') : '-（未勾选取关规则）',
  ]

  if (gray.length) {
    parts.push('', '【灰区】', ...gray)
  }

  if (whitelist) {
    parts.push('', '【白名单 · 永不取关】', whitelist.split(/[\s,，、]+/).filter(Boolean).map((h) => `- @${h.replace(/^@+/, '')}`).join('\n'))
  }

  if (listOnly) {
    parts.push(
      '',
      '【演练输出】',
      '- 复述将采用的规则与单批上限，不执行取关。',
    )
  } else {
    parts.push(
      '',
      '【执行与回执】',
      '- 按规则连续取关；每账号记录 handle、规则编号、动作（取关/跳过）与一句理由。',
      '- 批次结束输出：成功数、跳过数、失败数；跳过须注明（已回关 / 证据不足 / 命中保留等）。',
      `- 本批执行上限：${batchLimit} 个取关动作。`,
    )
  }

  if (qc.length) {
    parts.push('', '【质检要求】', ...qc)
  }

  parts.push('', `（规则包版本 ${GROKBOT_PLAYBOOK_VERSION}，来源 x.2aran.com/grokbot）`)

  return parts.join('\n')
}

/**
 * @param {{
 *   selection?: GrokbotFriendSelection,
 *   listLimit?: number,
 *   exclude?: string,
 * }} options
 */
export function buildGrokbotFollowFriendPrompt(options = {}) {
  const selection = options.selection || GROKBOT_DEFAULT_FRIEND_SELECTION
  const listLimit = Number.isFinite(options.listLimit) ? options.listLimit : 30
  const exclude = String(options.exclude || '').trim()

  const signals = linesForRules(
    grokbotFollowFriendSignals,
    selection.ff,
    (r) => `- ${r.id} ${r.signal}：${r.threshold}。${r.action}`,
  )

  const parts = [
    'Grokbot，请按下列信号从我的 X 关系里筛出「更可能回关、愿意交朋友」的账号清单。',
    '',
    '【红线】',
    '- 本轮只出清单，不要代我关注或取关任何人。',
    '- 仅用 following / followers 的可见关系与公开信号；不要扩大范围。',
    '- 确认前不要代我发帖或发推。',
    `- 清单上限 ${listLimit} 个账号；按优先级排序后输出。`,
    '',
    '【入选信号】',
    signals.length ? signals.join('\n') : '-（未勾选信号，请先在页上勾选 FF）',
  ]

  if (exclude) {
    parts.push(
      '',
      '【排除】',
      exclude.split(/[\s,，、]+/).filter(Boolean).map((h) => `- @${h.replace(/^@+/, '')}`).join('\n'),
    )
  }

  parts.push(
    '',
    '【输出格式】',
    '- 每行：handle、入选信号编号、一句理由。',
    '- 清单交给站长人工回关；你不要执行关注动作，也不要自动批量关注。',
    '',
    `（规则包版本 ${GROKBOT_PLAYBOOK_VERSION}，来源 x.2aran.com/grokbot · 关注类）`,
  )

  return parts.join('\n')
}

/**
 * @param {{
 *   postTypeId?: string,
 *   paraphraseDraft?: string,
 *   channel?: string,
 * }} options
 */
export function buildGrokbotPostPrompt(options = {}) {
  const postTypeId = options.postTypeId || 'elon-watch'
  const slot = grokbotPostTypeSlots.find((row) => row.id === postTypeId)
  if (!slot || slot.status !== 'active') {
    return `（发帖类型「${postTypeId}」尚未开放；请在页上选用已激活的实验槽。）`
  }

  const paraphraseDraft = String(options.paraphraseDraft || '').trim()
  const channel = String(options.channel || slot.channels?.[0] || '掘金沸点').trim()

  const scheduleLines = (slot.schedule || []).map(
    (row) => `- ${row.slot}（${row.zone}）：${row.focus}`,
  )

  const parts = [
    `Grokbot，请执行发帖类实验「${slot.title}」（${postTypeId}）。`,
    '',
    '【红线】',
    '- 确认前不要代我在 X 或第三方平台发帖。',
    '- 只整理公开可核对的观察与转述草稿；不编造未出现的言论。',
    '- 草稿确认后由站长在自动分发任务台领取发布；你不要擅自点击发布。',
    '',
    '【观察节奏】',
    ...scheduleLines,
    '',
    '【目标渠道（本稿侧重）】',
    `- ${channel}（同批实验亦可能改编为：${(slot.channels || []).join('、')}）`,
    '',
    '【转述要求】',
    slot.paraphraseHint || '- 中文转述要点，短句可分段。',
  ]

  if (paraphraseDraft) {
    parts.push('', '【站长预填转述要点（可改）】', paraphraseDraft)
  } else {
    parts.push(
      '',
      '【输出】',
      '- 当日观察要点（3～5 条 bullet）。',
      '- 一篇适合上述渠道的转述短文草稿（不含未核实推测）。',
      '- 若信息不足，写明缺口，不要凑字数。',
    )
  }

  parts.push('', `（规则包版本 ${GROKBOT_PLAYBOOK_VERSION}，来源 x.2aran.com/grokbot · 发帖类）`)

  return parts.join('\n')
}