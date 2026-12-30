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

// Resolve only text supplied by the sender or a previously verified public reference.
// An optional category is validated separately and cannot replace the topic.
export function resolveQuery(args, question, history, currentTurn) {
  const index = args.turn ?? 0
  if (!Number.isInteger(index) || index < 0 || index > 5) return
  const prior = history.find((x) => currentTurn - x.turn === index)
  const text = index ? prior?.q : question
  if (!text || typeof args.topic !== 'string') return
  const topic = args.topic.trim().replace(/^《(.+)》$/u, '$1')
  if (!topic) return
  const eligible = index ? [prior] : history
  const known = (name) =>
    eligible.some(
      (x) =>
        x.titles?.includes(name) ||
        x.entities?.some((e) => e.name === name) ||
        (!x.unresolved && x.subject === name),
    )
  if (args.anchor !== undefined) {
    if (typeof args.anchor !== 'string' || topic.length > 32) return
    const anchor = args.anchor.trim()
    if (anchor.length < 2) return
    if (known(anchor)) return { source: anchor, topic: anchor, expansion: topic }
    if (text.includes(anchor)) return { source: text, topic: anchor, expansion: topic }
    return
  }
  if (known(topic)) return { source: topic, topic }
  if (text.includes(topic)) return { source: text, topic }
  // A historical turn is not permission to substitute its old topic for a new one.
  if (index) return
  // Recover an exact public span after punctuation changes or deletion of filler words.
  // Never transmit the ungrounded rewrite. Safety filters still check source and span.
  const q = text.normalize('NFKC').toLowerCase()
  const proposal = topic.normalize('NFKC').toLowerCase()
  if (q.includes(proposal)) return { source: text, topic: proposal }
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
// A missing citation structure can be repaired without fetching the same facts.
// An explicit lack of evidence or a rejected factual claim still needs research.
export function needsFormatting(raw) {
  if (!raw) return false
  let value
  try {
    value = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {
    return true
  }
  if (value?.reason === 'insufficient') return false
  const facts = Array.isArray(value?.facts) ? value.facts : [value]
  return !facts.some(
    (x) => typeof x?.answer === 'string' && x.answer.trim() && Array.isArray(x.ids) && x.ids.length > 0,
  )
}

// Keep only public labels present in both the accepted sentence and its cited rows.
// Never index a raw model answer, a user profile or an unverified search excerpt.
function references(labels, text, ids, evidence) {
  if (!Array.isArray(labels) || !Array.isArray(ids)) return []
  return labels.slice(0, 8).flatMap((item) => {
    const { type, name } = item ?? {}
    if (
      !['person', 'work', 'place', 'event'].includes(type) ||
      typeof name !== 'string' ||
      !/^[\p{L}·][\p{L}· ]{1,29}$/u.test(name) ||
      !text.includes(name)
    )
      return []
    const cited = ids.some((id) => {
      if (!Number.isInteger(id) || id < 1) return false
      const row = evidence.rows?.[id - 1]
      return row && (row.title?.includes(name) || row.body?.includes(name))
    })
    return cited ? [{ type, name }] : []
  })
}

export function verifiedAnswer(raw, evidence, verify) {
  if (!evidence) return
  let parsed
  try {
    parsed = JSON.parse(raw.replace(/^```(?:json)?\s*|\s*```$/g, ''))
  } catch {}
  if (!Array.isArray(parsed?.facts)) {
    if (!Array.isArray(parsed?.entities)) return verify(raw, evidence)
    const { entities, ...payload } = parsed
    const result = verify(JSON.stringify(payload), evidence)
    if (result?.route !== 'net_search') return result
    return {
      ...result,
      entities: references(entities, result.text.split('\n来源：')[0], parsed.ids, evidence),
    }
  }
  if (!parsed.facts.length || parsed.facts.length > 3) return
  const entities = new Map()
  const answers = [],
    sources = new Set()
  for (const fact of parsed.facts) {
    if (typeof fact?.answer !== 'string' || !Array.isArray(fact.ids)) continue
    const checked = verify(JSON.stringify({ answer: fact.answer, ids: fact.ids }), evidence)
    if (checked?.route !== 'net_search') continue
    const [text, source] = checked.text.split('\n来源：')
    if (!text || !source || answers.includes(text) || answers.join('\n').length + text.length > 168) continue
    answers.push(text)
    for (const e of references(fact.entities ?? parsed.entities, text, fact.ids, evidence))
      entities.set(e.name, e)

    for (const s of source.split('、')) sources.add(s)
  }
  if (!answers.length) return
  const partial = answers.length < parsed.facts.length
  return {
    route: 'net_search',
    partial,
    entities: [...entities.values()].slice(0, 6),
    text: answers.join('\n') + (partial ? ' 其他信息暂未核实。' : '') + '\n来源：' + [...sources].join('、'),
  }
}

// Preserve authoritative menu/list actions. Only ambiguous play vs. conversation
// turns need both the prior card name and the bounded native conversation.
export function previousPlay(prev, session, turn, plays, now = Date.now()) {
  const match = /^(?:P|DETAIL)(\d+)$/.exec(prev?.code)
  if (
    !match ||
    prev.list?.length ||
    !session?.dialog?.some((x) => x.until > now && turn > x.turn && turn - x.turn <= 5)
  )
    return
  return plays[Number(match[1]) - 1]
}

// Only inspect RPC errors. Never expose provider diagnostics or search document text.
export function searchResult(raw) {
  const { error, result } = JSON.parse(raw)
  if (!error && result && !result.isError) return result
  const reason = JSON.stringify(error ?? result?.content ?? '').slice(0, 4096)
  if (
    error?.code === 429 ||
    /quota|rate[ _-]?limit|too many requests|usage[ _-]?limit|credits|限流|限频|额度/i.test(reason)
  )
    throw Object.assign(Error('provider'), { status: 429 })
  throw Error('provider')
}
