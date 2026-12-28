// Shared with the sender. Never export free-form text from the bridge.
const topics = [
  '芒果卡',
  '套餐',
  '资费',
  '月租',
  '流量',
  '通话',
  '权益',
  '会员',
  '余额',
  '升级',
  '办理',
  '退订',
  '资格',
  '激活',
  '充值',
  '优惠',
  '查询',
  '玩法',
  '推荐',
  '换一批',
  '上一个',
  '第一个',
  '第二个',
  '第三个',
  '这个',
  '详情',
  '怎么用',
  '多少钱',
  '介绍',
  '帮助',
  '你好',
  '谢谢',
  '滤镜',
  '风格画',
  '动作迁移',
  '高清修复',
  '背景',
  '演唱会',
  '会员日',
  '海龟汤',
  '周边',
  '画室',
  '视觉秀',
  '入镜',
  '物料',
  '包场',
  '芒盒',
  'AI写真',
  'AI换脸',
  '写真',
  '换脸',
  '视频',
  '图片',
  '生成',
  '下载',
  '体验',
  '天气',
  '时间',
  '新闻',
  '联网',
  '暂时',
  '重试',
  '稍后',
  '无法',
  '不支持',
  '官方渠道',
]
const hidden = '敏感内容已隐藏'
const other = '未提取到主题'
export function summarize(value, sensitive = false) {
  if (sensitive) return hidden
  if (!value || typeof value !== 'string') return null
  const text = value.normalize('NFKC').slice(0, 4096)
  if (/证件|身份|密码|口令|验证码|地址|电话|手机号码|银行卡|姓名|密钥|token|secret|@|\d{4}/i.test(text))
    return hidden
  const hits = topics.filter((t) => text.includes(t)).sort((a, b) => text.indexOf(a) - text.indexOf(b))
  return (
    hits
      .filter((t) => !hits.some((h) => h !== t && h.includes(t)))
      .slice(0, 6)
      .join(' · ') || other
  )
}

const hex = (x, n) => typeof x === 'string' && x.length === n && /^[a-f0-9]+$/.test(x)
export const actorId = (x) => hex(x, 32)
const preview = (x) =>
  x === null ||
  x === hidden ||
  x === other ||
  (typeof x === 'string' &&
    x.length <= 64 &&
    x.split(' · ').length <= 6 &&
    x.split(' · ').every((t) => topics.includes(t)))

export function validUser(u) {
  if (!u || !actorId(u.actor)) return false
  if (Object.keys(u).length === 1) return true
  return (
    Object.keys(u).length === 5 &&
    hex(u.lookup, 64) &&
    typeof u.mask === 'string' &&
    /^1[3-9]\d\*{4}\d{4}$/.test(u.mask) &&
    preview(u.incoming) &&
    preview(u.outgoing)
  )
}

export async function lookupActor(request, env, headers) {
  const stop = (status) => new Response(null, { status, headers })
  if (
    new URL(request.url).search ||
    request.headers.get('content-type') !== 'text/plain' ||
    Number(request.headers.get('content-length')) !== 11
  )
    return stop(400)
  const phone = await request.text()
  if (!/^1[3-9]\d{9}$/.test(phone)) return stop(400)
  const secret = env.MANGO_AUDIT_LOOKUP_KEY
  if (!hex(secret, 64)) return stop(503)
  const bytes = (s) => new TextEncoder().encode(s)
  const key = await crypto.subtle.importKey(
    'raw',
    bytes(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const digest = await crypto.subtle.sign('HMAC', key, bytes('mango-lookup-v1:' + phone))
  const token = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
  const [match] = await env.HEALTH.batch([
    env.HEALTH.prepare(
      "SELECT DISTINCT json_extract(data,'$.user.actor') actor FROM mango_audit WHERE json_extract(data,'$.user.lookup')=? AND created>=?",
    ).bind(token, Date.now() - 30 * 86400000),
  ])
  return Response.json({ actors: match.results.map((r) => r.actor) }, { headers })
}
