// Only enumerated metadata crosses the audit boundary. Labels never come from callback text.
const sources = { text: '普通文字', menu: '底部菜单', card: '卡片按钮', float: '悬浮按钮', unknown: '来源未识别' }
const buttons = { reply: '建议回复', action: '建议操作', unknown: '类型未识别' }
const outcomes = {
  matched: '关键词匹配', action: '操作回传，不追加回复', retired: '旧菜单已停用',
  invalid: '回传格式异常', unknown: '未登记的关键词', detail: '仅返回详情',
}
const topics = [
  'AI视觉秀', 'AI滤镜', 'AI写真', 'AI风格画', 'AI背景', '物料机', 'AI动作迁移',
  'AI全身入镜', 'AI换脸', '视频高清修复', 'AI海龟汤', '芒果共创画室', '超级芒盒',
  '2026-2027跨年演唱会', '12月会员日·热浪同行季', '乘风2026官方周边', '美顺与长生云包场',
]
const keys = {
  none: '未记录', more: '换一批', plays: 'AI玩法', price: '芒果卡套餐多少钱',
  pack: '芒果包', help: '你好', benefits: '芒果卡有什么权益',
  bind: '绑定龙虾', unbind: '解绑龙虾', cloud: 'WB云端', computer: 'WB电脑', follow: '关注',
  ...Object.fromEntries(topics.map((name, i) => ['P' + (i + 1), name])),
}
const labels = { ...keys, detail: '问问详情', open: '去体验', cloud: '云端工作', computer: '连接电脑', follow: '关注/取消关注' }
export function validPostback(p, state) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).length !== 5) return false
  for (const [field, allowed] of Object.entries({ source: sources, type: buttons, result: outcomes, label: labels, key: keys })) {
    if (typeof p[field] !== 'string' || !Object.hasOwn(allowed, p[field])) return false
  }
  const routed = ['matched', 'detail'].includes(p.result)
  if (routed !== (state !== 'silent') || p.source === 'text') return false
  if (routed) return p.type === 'reply' && p.source !== 'unknown' && p.key !== 'none' &&
    !['bind','unbind','cloud','computer','follow'].includes(p.key) && (p.result !== 'detail' || p.key.startsWith('P'))
  if (p.result === 'action') return p.type === 'action'
  return p.result !== 'retired' || p.type === 'reply'
}
export function postbackText(p) {
  const keyword = (p.result === 'detail' ? '问问详情' : '') + keys[p.key]
  return { source: sources[p.source], detail: [buttons[p.type], '按钮 ' + labels[p.label],
    '关键词 ' + keyword, outcomes[p.result]].join(' · ') }
}
