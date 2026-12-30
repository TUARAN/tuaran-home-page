import { commitTopic, markFollow, needsExplanation, wantsComparison } from './business-context.mjs'
// Only typed, user-provided constraints survive the short window. No transcripts,
// phone numbers, model-generated prices or inferred account entitlements.
import { numberProvince } from './region.mjs'

export const idleMs = 30 * 60_000
const topic = /芒果卡|手机套餐|刚才的套餐|之前的套餐|回到套餐/
// Unambiguous short comparisons can skip the model. Leave open-ended wording to Agent.
const compare =
  /^(?:(?:那|所以|回到套餐,?|你觉得|我|到底|现在|有必要|要不要|适合|值得|建议|该不该|还|更|要|换成|换|办|转|芒果卡|套餐|怎么选|划算|吗|呢|啊|呀|好|合适))+[?!.。]*$/
const unsafe =
  /\d{5}|验证码|手机号是|身份证|密码|银行卡|别人|朋友|家人|如果|假设|比如|举例|帮他|帮她|代查|投诉|订单|退订|取消|办理进度|天气|电影|翻译|写一/
const clean = (text) => text.normalize('NFKC').replace(/\s/g, '')
const pending = new WeakMap()

export function benefitQuestion(text) {
  return /^(?:请问)?(?:动感地带)?芒果卡(?:的|有什么|有哪些|有啥)?(?:优势|好处|福利|权益)[?。!]*$/u.test(
    clean(text),
  )
    ? '芒果卡有什么权益'
    : text
}

export function declaredPrice(session, text) {
  return (
    !!session?.plan?.active &&
    /^我(?:现在|目前)?(?:的)?(?:套餐|月费|月租)(?:是|为)?[1-9]\d{0,2}(?:元|块)[。!！]?$/.test(clean(text))
  )
}

function extract(text) {
  const fields = {}
  // Do not treat a plan description, a hypothetical or somebody else's data as the user's bill.
  const province = numberProvince(text)
  if (province) fields.province = province
  if (/别人|朋友|同事|家人|他用|她用|帮他|帮她|假如|打算|如果|比如|是否|[?？]|[吗么]$/.test(text))
    return fields
  // Explicit corrections replace just the named field. Never infer price from a proposed plan.
  const q = text.split(/更正为|改为|改成|说错了[,，]?|其实是|不是.+?是/).at(-1)
  const usage = [...q.matchAll(/(?<![\d.])(\d{1,3})[gG][bB]?(?![\d.])/g)]
  if (
    usage.length === 1 &&
    /我.*用|每月|每个月|^\d|改成|说错|^流量|^不是|^用/.test(text) &&
    !/定向|通用|硬盘|云盘|套餐含/.test(text)
  )
    fields.gb = Number(usage[0][1])
  const money = [...q.matchAll(/(?<![\d.])(\d{1,3})(?:元|块)/g)]
  if (money.length === 1 && !/芒果卡\d|那款|那档|想办|想换|推荐|优惠|含多少|多少钱/.test(text)) {
    if (/预算|最多|不超过|上限/.test(text)) fields.budget = Number(money[0][1])
    else if (
      /我(?:现在|目前)?的?(?:套餐|月租|月费)|现有套餐|原套餐|^月租|^月费|每月话费|每月花|每个月花/.test(text)
    )
      fields.price = Number(money[0][1])
  }
  if (/芒果TV/i.test(text) && /喜欢|常看|爱看|不看|不需要|不爱看/.test(text))
    fields.tv = !/不喜欢|不看|不需要|不爱看/.test(text)
  return fields
}

function merge(state) {
  return Object.assign({}, state?.base, ...(state?.recent || []).map((x) => x.fields))
}

export function remember(session, event, reply) {
  const staged = pending.get(event)
  pending.delete(event)
  const prior = session.plan
  if (event.branch === 'help' && /比比套餐|比较套餐|对比套餐/.test(reply?.text || ''))
    session.offeredComparison = event.safety.turn
  const context = commitTopic(session, event)
  const valid = context?.kind === 'plan' || context?.kind === 'rights'
  const opening = staged?.opening
  if (session.publicLabels) session.publicLabels.until = session.end
  if (!valid && !staged) {
    if (prior && !(event.branch === 'ask' && prior.active && prior.lastTurn === event.safety.turn - 1))
      prior.active = false
    return
  }
  const state = prior ?? { base: {}, recent: [] }
  state.active = true
  if (opening) state.code = undefined
  else if (valid) state.code = context.key
  state.comparing = !!(
    opening ||
    staged?.comparing ||
    (valid && context.kind === 'plan' && /比较|对比|区别/.test(context.name))
  )
  state.lastTurn = event.safety.turn
  const fields =
    staged?.fields ?? (event.postback || unsafe.test(clean(event.text)) ? {} : extract(clean(event.text)))
  const turn = event.safety.turn
  state.recent.push({ turn, fields })
  while (state.recent.length && turn - state.recent[0].turn >= 5) {
    Object.assign(state.base, state.recent.shift().fields)
  }
  session.plan = state
}

// Deterministic comparison uses only the existing fee catalog. Do not add directed
// traffic to general traffic, or assume that the local province sells a tier.
function advice(f, source, correction = false) {
  const location = f.province ? f.province + '在售档位以当地页面为准。' : '具体档位以当地页面为准。'
  if (f.gb == null) return '你每月大概用多少 GB 流量？知道用量后，我可以帮你比较芒果卡和现在的套餐。'
  const tiers = [...source.matchAll(/(\d+)元含[^，。；]*?[、,](\d+)GB通用流量/g)].map((m) => ({
    cost: +m[1],
    gb: +m[2],
  }))
  const options = tiers.filter((t) => f.budget == null || t.cost <= f.budget)
  const tier = options.find((t) => t.gb >= f.gb) ?? options.at(-1)
  const intro =
    (correction ? '好的，改按每月' : '每月用') +
    f.gb +
    'GB' +
    (f.price != null ? '、现在月费' + f.price + '元' : '') +
    (f.budget != null ? '、预算' + f.budget + '元' : '') +
    '，'
  if (!tier)
    return (
      intro +
      (tiers.length ? '这几档流量版都超预算，先别急着换。' : '还要对照当地套餐的通用流量再决定。') +
      location
    )
  const gap = Math.max(0, f.gb - tier.gb)
  const caution = gap ? '如果都用通用流量，还差' + gap + 'GB。' : ''
  const tip = f.tv
    ? '常看芒果 TV，可以对照账单看看有多少属于定向流量。'
    : '定向流量有使用范围，不能都当通用流量算。'
  const lead = gap || (f.price != null && tier.cost >= f.price) ? '先别急着换。' : '可以先比较芒果卡流量版。'
  return intro + lead + tier.cost + '元档含' + tier.gb + 'GB通用流量。' + caution + tip + location
}

export function continuePlan(session, event, source, modelComparison = false, unspecifiedPair = false) {
  const prior = session?.plan
  if (!session || event.postback) return
  const text = clean(event.text)
  const opening = wantsComparison(text) || unspecifiedPair
  if (opening) {
    const known = merge(prior)
    if (prior?.active || session.offeredComparison === event.safety.turn - 1)
      markFollow(event, event.safety.turn - 1)
    else event.decision = 'rule'
    event.branch = 'business_static'
    pending.set(event, { opening: true, fields: {} })
    return {
      text:
        known.gb != null && known.price != null
          ? '你想拿现在的套餐和芒果卡比，还是比较芒果卡的不同档位？'
          : '可以呀。你想比芒果卡的不同档位，还是跟现在的套餐比？如果是后者，告诉我现在每月花多少钱就行。',
      source: '',
    }
  }
  if (!prior) return
  if ((!prior.active && !topic.test(text)) || unsafe.test(text) || text.length > 60) return
  const clarify = prior.active && prior.comparing && needsExplanation(text)
  const fields = extract(text)
  if (fields.budget != null && !/^(?:我|我的)?(?:手机|套餐|每月|每个月|芒果卡)?预算|^最多|^不超过/.test(text))
    return
  const ask = modelComparison || (compare.test(text) && /换|划算|值得|怎么选|要不要|有必要/.test(text))
  if (!ask && !clarify && !Object.keys(fields).length) return
  if (!ask && !clarify && /[?？]|怎么办|什么|怎么|能否|能不能|多少|可以吗|也有吗|能办吗/.test(text)) return
  const previous = merge(prior)
  const facts = { ...previous, ...fields }
  const catalog = source()
  let reply
  if (clarify) {
    const region = facts.province ? '你这个' + facts.province + '号' : '你现在'
    reply =
      '我刚才没说清楚。' +
      (facts.price == null && facts.gb == null
        ? '我想帮你算算换套餐能不能省钱。' + region + '一个月交多少钱？'
        : facts.gb == null
          ? '月费我知道了，还想了解你每个月大约用多少 GB 流量。'
          : facts.price == null
            ? '流量用量已经有了，你现在一个月交多少钱？'
            : advice(facts, catalog))
  } else if (fields.province && prior.active && prior.comparing) {
    reply =
      '好的，按' +
      fields.province +
      '号码来比。' +
      (facts.price == null && facts.gb == null
        ? '你现在每月花多少钱，大概用多少 GB 流量？我帮你算算换芒果卡值不值。'
        : facts.gb == null
          ? '你每月大概用多少 GB 流量？'
          : facts.price == null
            ? '你现在一个月的月费是多少？'
            : advice(facts, catalog))
  } else if (ask) reply = advice(facts, catalog)
  else if (fields.province)
    reply =
      fields.province +
      '的具体档位要看当地套餐。已办卡可以在中国移动 App「我的 → 我的权益 → 可领权益」查看会员权益。'
  else if (fields.tv != null)
    reply = fields.tv
      ? '常看芒果 TV 的话，会员和定向流量都值得比较。直播、广告等可能仍走通用流量，算月费时要把这部分也算上。'
      : '那就先不把视频会员算作省下的钱，主要看月费和通用流量够不够。'
  else if (fields.gb != null && previous.gb != null && fields.gb !== previous.gb && facts.price != null)
    reply = advice(facts, catalog, true)
  else if (fields.price != null && facts.gb != null)
    reply =
      '你现在每月花' +
      facts.price +
      '元、用' +
      facts.gb +
      'GB。平时流量主要用来看视频，还是开热点、刷网页？这会影响哪档更划算。'
  else if (facts.gb == null) reply = '你每月大概用多少 GB 流量？我帮你看看哪档更合适。'
  else if (facts.price == null && facts.budget == null)
    reply = '每月用' + facts.gb + 'GB，得分开看通用和定向流量。你现在每月花多少钱？'
  else reply = advice(facts, catalog)
  pending.set(event, {
    fields,
    comparing: prior.comparing || ask || fields.gb != null || fields.price != null,
  })
  if (prior.code && prior.active) event.businessKey = prior.code
  markFollow(event, prior.lastTurn)
  event.branch = 'business_static'
  event.decision = 'context'
  event.safety.history = true
  // Guard validates pricing against the catalog and explicitly supplied numbers only.
  const inputs = [facts.price, facts.budget].filter(Number.isFinite).map((x) => x + '元')
  if (facts.gb != null) {
    inputs.push(facts.gb + 'GB')
    for (const [, gb] of catalog.matchAll(/(\d+)GB通用流量/g))
      inputs.push(Math.max(0, facts.gb - Number(gb)) + 'GB')
  }
  return { text: reply, source: [catalog, ...inputs].join(' ') }
}

// Retain only verified labels from accepted public answers, never private prompts or URLs.
// A summary can resolve a reference; it cannot stand in for fresh search evidence.
export function publicMemory(session, turn, now) {
  const saved = session.publicLabels
  if (!saved || saved.until <= now || !saved.items.some((x) => turn - x.turn > 5)) return []
  return saved.items.filter((x) => turn - x.turn > 5).map(({ type, name }) => ({ type, name }))
}

export function rememberPublic(session, entry, now) {
  if (!entry || entry.unresolved) return
  const labels = [...(entry.entities ?? []), ...(entry.titles ?? []).map((name) => ({ type: 'work', name }))]
  const prior = session.publicLabels
  const items = prior?.until > now ? prior.items.slice() : []
  for (const { type, name } of labels) {
    if (
      !['person', 'work', 'event', 'place'].includes(type) ||
      typeof name !== 'string' ||
      !/^[\p{L}· ]{2,30}$/u.test(name)
    )
      continue
    const old = items.findIndex((x) => x.name === name)
    if (old >= 0) items.splice(old, 1)
    items.push({ type, name, turn: entry.turn })
  }
  if (items.length) session.publicLabels = { items: items.slice(-6), until: now + idleMs }
}

export function planHint(session) {
  if (!session.plan?.active) return
  const facts = merge(session.plan)
  if (session.plan.comparing || Object.keys(facts).length)
    return { topic: '芒果卡套餐比较', conditions: Object.keys(facts) }
}
