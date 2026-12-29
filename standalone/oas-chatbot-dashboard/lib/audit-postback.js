// Only enumerated metadata crosses the audit boundary. Labels never come from callback text.
const sources = { text: '普通文字', menu: '底部菜单', card: '卡片按钮', float: '悬浮按钮', unknown: '来源未识别' }
const buttons = { reply: '建议回复', action: '建议操作', unknown: '类型未识别' }
const outcomes = {
  matched: '关键词匹配', action: '操作回传，不追加回复', retired: '旧菜单已停用',
  semantic: '新菜单转智能问答', clarify: '新菜单请求澄清',
  invalid: '回传格式异常', unknown: '未登记的关键词', detail: '仅返回详情',
}
const topics = [
  'AI视觉秀', 'AI滤镜', 'AI写真', 'AI风格画', 'AI背景', '物料机', 'AI动作迁移',
  'AI全身入镜', 'AI换脸', '视频高清修复', 'AI海龟汤', '芒果共创画室', '超级芒盒',
  '2026-2027跨年演唱会', '12月会员日·热浪同行季', '乘风2026官方周边', '美顺与长生云包场',
]
const businessTopics = ['芒果卡介绍','如何办理','套餐资费','流量版详情','宽带版详情','定向流量','套餐外资费','芒果包资费','套餐区别','有哪些权益','会员怎么领','会员服务','权益有效期','星动权益','星动语音','视频秘书','芒盒怎么玩','副卡与亲情网','校园芒果卡','线下活动','会员日时间','权益专区','星动视频彩铃','星动动态通知','芒果卡俱乐部',null,'绑定手机号','订单查询','芒果包办理','芒果包会员','芒果包退订','芒果包流量','芒果包限制','芒果包有效期']
const keys = {
  ...Object.fromEntries(businessTopics.flatMap((name,i)=>name?[[('B'+(i+1)),name]]:[])),
  none: '未记录', more: '换一批', plays: 'AI玩法', price: '芒果卡套餐多少钱',
  pack: '芒果包', help: '你好', benefits: '芒果卡有什么权益',
  bind: '绑定龙虾', unbind: '解绑龙虾', cloud: 'WB云端', computer: 'WB电脑', follow: '关注',
  ...Object.fromEntries(topics.map((name, i) => ['P' + (i + 1), name])),
}
// Stable audit codes. Never infer the clicked title from the keyword alone.
export const menuRoutes = [
  ['AI 整活现场', 'AI视觉秀', 'P1'],
  ['一起开芒盒', '超级芒盒', 'P13'],
  ['一键游同款', 'AI背景', 'P5'],
  ['万物皆可画', 'AI风格画', 'P4'],
  ['滤镜⬆️', 'AI滤镜', 'P2'],
  ['来个芒果包', '动感地带芒果包', 'B8', 'B29'],
  ['搭子集合地', '芒果卡俱乐部', 'B25', 'B25'],
  ['权益薅羊毛', '权益专区', 'B22', 'B22'],
  ['绑定手机号', '绑定手机号', 'B27'],
  ['订单查询', '订单查询', 'B28', 'B28'],
].map(([title, keyword, key, card]) => ({ title, keyword, key, card }))
const menuLabels = Object.fromEntries(menuRoutes.map(r => ['menu' + r.key, r.title]))
const labels = { ...keys, ...menuLabels, detail: '问问详情', open: '去体验', cloud: '云端工作', computer: '连接电脑', follow: '关注/取消关注' }
export function validPostback(p, state) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || Object.keys(p).length !== 5) return false
  for (const [field, allowed] of Object.entries({ source: sources, type: buttons, result: outcomes, label: labels, key: keys })) {
    if (typeof p[field] !== 'string' || !Object.hasOwn(allowed, p[field])) return false
  }
  if (p.label.startsWith('menu') && (p.source !== 'menu' || p.label !== 'menu' + p.key || p.result !== 'matched')) return false
  if (['semantic', 'clarify'].includes(p.result))
    return state !== 'silent' && p.source === 'menu' && p.type === 'reply' && p.key === 'none' && p.label === 'none'
  const routed = ['matched', 'detail'].includes(p.result)
  if (routed !== (state !== 'silent') || p.source === 'text') return false
  if (routed) return p.type === 'reply' && p.source !== 'unknown' && p.key !== 'none' &&
    !['bind','unbind','cloud','computer','follow'].includes(p.key) && (p.result !== 'detail' || p.key.startsWith('P'))
  if (p.result === 'action') return p.type === 'action'
  return p.result !== 'retired' || p.type === 'reply'
}
export function postbackText(p) {
  const route = p.source === 'menu' && p.result === 'matched' && menuRoutes.find(r => r.key === p.key)
  const keyword = route ? route.keyword : (p.result === 'detail' ? '问问详情' : '') + keys[p.key]
  return { source: sources[p.source], detail: [buttons[p.type], '按钮 ' + labels[p.label],
    '关键词 ' + keyword, outcomes[p.result]].join(' · ') }
}
