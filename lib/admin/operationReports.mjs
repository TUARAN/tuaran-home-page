// 私有台账沿用 site_settings。每个北京时间自然日最多追加一份，所有动作保留原始汇报时间。
export const T3_REPORT_PREFIX = 'private.operation-tasks.t3.v1.'
export const METHODS = ['启动 ego lite', '重启 ego lite', '重开窗口', '管理页签', '刷新执行页', '重载插件', '更新插件']

export function isOperation(method) {
  const name = typeof method === 'string' ? method.trim() : ''
  return !!name && !/^(?:心跳|检查心跳|心跳恢复|恢复心跳|在线|离线|巡检|例行巡检|仅观察|仅巡检|分派|heartbeat|sync|monitor|check)$/i.test(name)
}

function field(value, limit) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit ||
    /[\r\n\0]|https?:\/\/|cookie|token|password|bearer |api[_-]?key|密钥|口令|密码|心跳|heartbeat/i.test(value)) {
    throw new Error('只填写操作对象和结果，勿含监控数据、链接或凭据')
  }
  return value.trim()
}

export function reportActions(items, recorded) {
  if (!Array.isArray(items) || items.length > 40 || !Number.isSafeInteger(recorded) || recorded <= 0) {
    throw new Error('无效的操作汇报')
  }
  const seen = new Set()
  const actions = []
  for (const item of items) {
    if (!METHODS.includes(item?.method)) throw new Error('未知的操作类别')
    const target = field(item.target, 80)
    const note = field(item.note, 240)
    const key = JSON.stringify([item.method, target, note])
    if (seen.has(key)) continue
    seen.add(key)
    actions.push({ recorded, method: item.method, target, note })
  }
  return actions
}
