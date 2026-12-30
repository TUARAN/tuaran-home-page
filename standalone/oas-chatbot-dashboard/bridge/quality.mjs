// Exact account navigation only. Real identifiers, quotas and account data stay behind guard().
export function planGuide(event) {
  if (
    event.postback ||
    !/^(?:我的套餐|我的手机套餐|查(?:一下|查)?我的套餐|我现在用的是什么套餐)[？?。！!]*$/u.test(
      event.text.trim(),
    )
  )
    return
  event.branch = 'help'
  event.decision = 'rule'
  return {
    text: '我查不到你号码当前用的套餐。你可以在中国移动 App 搜索“我的套餐”查看。想比较芒果卡的话，告诉我每月大概用多少流量、预算多少就行。',
  }
}

// Resolve only text supplied by the sender or a previously verified work.
// An optional category is validated separately and cannot replace the topic.
export function resolveQuery(args, question, history, currentTurn) {
  const index = args.turn ?? 0
  if (!Number.isInteger(index) || index < 0 || index > 5) return
  const prior = history.find((x) => currentTurn - x.turn === index)
  const text = index ? prior?.q : question
  const topic = args.topic?.trim().replace(/^《(.+)》$/u, '$1')
  if (!text || !topic) return
  const title = history.some((x) => x.titles.includes(topic))
  if (title || text.includes(topic)) return { source: title ? topic : text, topic }
  // Only recover a previously validated topic, never send the model's free-form paraphrase.
  const normalize = (s) => s.normalize('NFKC').toLowerCase().replace(/\s/g, '')
  const matches = history.filter(
    (x) =>
      x.subject &&
      (!index || currentTurn - x.turn === index) &&
      normalize(x.subject).length >= 2 &&
      normalize(topic).includes(normalize(x.subject)),
  )
  const known = matches[0]
  if (known && matches.every((x) => x.subject === known.subject))
    return { source: known.subject, topic: known.subject }
  // Recover an exact public span after punctuation changes or deletion of filler words.
  // Never transmit the ungrounded rewrite. Safety filters still check source and span.
  const q = text.normalize('NFKC').toLowerCase()
  const proposal = topic.normalize('NFKC').toLowerCase()
  if (q.includes(proposal)) return { source: text, topic: proposal }
  if (index && prior?.subject) return { source: prior.subject, topic: prior.subject }
  for (let i = 1; i <= proposal.length - 2; i++) {
    const suffix = proposal.slice(i)
    if (
      q.includes(suffix) &&
      (suffix.length >= Math.ceil(proposal.length / 2) || /^[a-z]{2,}$/i.test(suffix))
    )
      return { source: text, topic: suffix }
  }
  return
}
// Brand order is a tie-breaker for open discovery, never a popularity ranking.
function supportedBrand(text, ids, rows) {
  const brands = [/芒果\s*TV/iu, /湖南卫视/u]
  return brands.some(
    (brand) =>
      brand.test(text) &&
      ids.some((id) => {
        if (!Number.isInteger(id) || id < 1) return false
        const row = rows?.[id - 1]
        return row && (brand.test(row.title || '') || brand.test(row.body || ''))
      }),
  )
}

export function verifiedAnswer(raw, evidence, verify) {
  if (!evidence) return
  let parsed
  try {
    parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {}
  if (!Array.isArray(parsed?.facts)) return verify(raw, evidence)
  if (!parsed.facts.length || parsed.facts.length > 3) return
  const items = []
  const answers = [],
    sources = new Set()
  for (const fact of parsed.facts) {
    if (typeof fact?.answer !== 'string' || !Array.isArray(fact.ids)) continue
    const checked = verify(JSON.stringify({ answer: fact.answer, ids: fact.ids }), evidence)
    if (checked?.route !== 'net_search') continue
    const [text, source] = checked.text.split('\n来源：')
    if (!text || !source) continue
    const preferred = parsed.order === 'discovery' && supportedBrand(text, fact.ids, evidence.rows)
    items.push({ text, source, preferred })
  }
  items.sort((a, b) => Number(b.preferred) - Number(a.preferred))
  for (const { text, source } of items) {
    if (answers.includes(text) || [...answers, text].join('\n').length > 168) continue
    answers.push(text)
    for (const s of source.split('、')) sources.add(s)
  }
  if (!answers.length) return
  const partial = answers.length < parsed.facts.length
  return {
    route: 'net_search',
    partial,
    text: answers.join('\n') + (partial ? ' 其他信息暂未核实。' : '') + '\n来源：' + [...sources].join('、'),
  }
}
