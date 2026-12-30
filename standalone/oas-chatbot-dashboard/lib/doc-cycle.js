// Only signed, sanitized report fields enter a plan. Document bodies stay on the Mac.
const sources = {
  biz: [
    '业务问答',
    '逐条核对答案、资费、权益和办理入口，更新问答及关键词',
    '回归原问法、同义词、反例与不推卡场景',
  ],
  play: [
    '玩法知识',
    '核实活动时效、素材和入口，更新玩法匹配与卡片',
    '检查相关与无关问法、封面、按钮和跳转',
  ],
  requirements: [
    '对接需求',
    '逐项对照意图、上下文、回复与卡片策略，列出需改造的规则',
    '每条需求关联正反例，隔离验证后登记验收结论',
  ],
  tests: [
    '测评用例',
    '按前置条件、输入和预期核对覆盖，补齐缺失用例',
    '复跑业务和玩法用例，逐项记录失败原因',
  ],
}
const risks = {
  access: '访问受限',
  incomplete: '读取不完整',
  unstable: '两次读取不一致',
  schema: '结构变化',
  migration: '测评迁移未核验',
  terms: '业务规则或承诺',
  assets: '素材或目录变化',
  offline: '发布通道不可用',
  baseline: '首次采集待核对',
  rules: '回复策略变化',
  cases: '回归覆盖变化',
  check: '验证失败',
}
export function developmentPlan(run) {
  return Object.entries(sources).map(([key, [name, work, check]]) => {
    const row = run[key] || { state: 'absent' }
    const { state, version, base, reason } = row
    const changes = Array.isArray(row.changes) ? row.changes : []
    const id = [key, base || 'initial', version || run.started].join('/')
    const plan = { key, name, id, state, version, base, changes, work, check }
    const scope = changes.filter((text) => /^(?:UB|UA|B|P)\d+ /.test(text)).slice(0, 6)
    const task = scope.length ? '按 ' + scope.join('、') + ' 逐项处理。' + work : work
    const step = (risk, note, action) => ({ ...plan, risk, note, action })
    if (state === 'absent') return step('unknown', '未检查', '保留原基线，等待采集')
    if (state === 'failed')
      return step('blocked', risks[reason] || '读取失败', '恢复读取并核对完整性，保留原基线')
    if (state === 'same') return step('clear', '无差异', '无需开发')
    if (state === 'ignored') return step('clear', '无需改造', '保留评估记录')
    if (state === 'published') return step('clear', '已上线', '核对版本与回滚记录')
    if (state === 'verified') return step('clear', '已验收', '保留验收证据，发布单独记录')
    if (state === 'rejected') return step('blocked', '验证失败', '修复失败项，重新执行回归')
    if (state === 'pending')
      return step('blocked', risks[reason] || '待发布', '核对线上版本与回滚点，发布后复查')
    if (state === 'testing') return step('review', '待验证', check)
    if (state === 'working') return step('review', '改造中', task)
    if (reason === 'migration') {
      const extra = changes.some((s) => /影视资料|综艺资料/.test(s)) ? '核对新增资料和播出时效。' : ''
      return step('review', risks.migration, extra + '逐项比对迁出的反例与独立测评库，保留原有回归用例')
    }
    return step('review', risks[reason] || '待评估', task)
  })
}

export function releaseRecords(runs) {
  const records = new Map()
  for (const run of runs) {
    for (const item of developmentPlan(run)) {
      if (item.state !== 'published' || !['biz', 'play'].includes(item.key)) continue
      const release = run[item.key].release
      const valid =
        release &&
        typeof release.version === 'string' &&
        item.version &&
        /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(release.version) &&
        /^[a-f0-9]{64}$/.test(release.evidence) &&
        Number.isSafeInteger(release.at) &&
        release.at >= run.started &&
        release.snapshot === item.version
      const id = item.id + '/' + (valid ? release.version : run.started)
      if (!records.has(id))
        records.set(id, {
          started: run.started,
          key: item.key,
          name: item.name,
          snapshot: item.version,
          changes: item.changes,
          version: valid ? release.version : null,
          at: valid ? release.at : null,
          evidence: valid ? release.evidence.slice(0, 12) : null,
        })
    }
  }
  return [...records.values()].sort((a, b) => (b.at || b.started) - (a.at || a.started))
}
