// Bind only catalog metadata to the guarded turn. Do not mutate businessKey:
// card selection and the audit log use it independently.
const staged = new WeakMap()
export function stageTopic(event, row) {
  if (!row?.name || !Number.isInteger(row.id) || row.id < 1) return
  const name = row.name
  const kind =
    /芒果包/.test(name) && !/芒果卡/.test(name)
      ? 'pack'
      : /权益|会员怎么领取/.test(name)
        ? 'rights'
        : /套餐|资费|流量版|宽带版|芒果卡是什么|芒果卡怎么办理|芒果卡和芒果包|芒果卡多少钱/.test(name)
          ? 'plan'
          : 'service'
  staged.set(event, { key: 'B' + row.id, name, kind })
}

export function catalogTopic(db, event) {
  if (staged.has(event) || !/^business_(static|model)$/.test(event.branch)) return
  stageTopic(
    event,
    db.business.find((row) => 'B' + row.id === event.businessKey),
  )
}

export function commitTopic(session, event) {
  const topic = /^business_(static|model)$/.test(event.branch) ? staged.get(event) : undefined
  staged.delete(event)
  if (topic) session.business = { ...topic, turn: event.safety.turn }
  else if (event.branch === 'ask' && session.business?.turn === event.safety.turn - 1)
    session.business.turn = event.safety.turn
  else delete session.business
  return topic
}

export function currentTopic(session, event) {
  const b = session?.business
  if (b && b.turn === event.safety?.turn - 1) return b
}

export function markFollow(event, turn) {
  event.decision = 'context'
  const safety = event.safety
  safety.history = true
  const distance = safety.turn - turn
  if (distance >= 1 && distance <= 5)
    safety.memory = { why: 'constraint', refs: [distance], us: safety.memory?.us ?? 0 }
}

const repair =
  /^(?:我)?(?:啥(?:啊|呀|意思)?|啊|什么(?:啊|意思)?|没(?:听|看)?懂|说人话|说简单点|怎么又问|你在说什么|不是这个意思|没明白)[?？!！。]*$/u
const request =
  /^(?:我想|我要|我想要|能不能|想|请|可以)?(?:帮我|给我)?(?:比一比|比比|比较|比|对比)(?:一下|下)?(?:手机|现在的|我的)?套餐(?:吗|吧|呀)?[?？!！。]*$/u
export const wantsComparison = (text) => request.test(text.trim())
// The model may choose a comparison FAQ when the user has not named the
// second product. Avoid silently substituting a bundle for the user's plan.
export function missingComparisonTarget(text, row) {
  const pair = row?.name?.match(/^(.{2,15})和(.{2,15})有什么区别$/u)
  return (
    !!pair &&
    /套餐/.test(text) &&
    /比|对照|哪个|哪种/.test(text) &&
    !text.includes(pair[2]) &&
    !/叠加包|两者|这两个|这俩/.test(text)
  )
}
export const needsExplanation = (text) => repair.test(text.trim())

// Only repeat a trusted catalog answer. Do not feed the previous model's free text back.
export function explainBusiness(session, event, db, byModel = false) {
  const topic = currentTopic(session, event)
  if (
    !topic ||
    event.postback ||
    (!byModel && !needsExplanation(event.text)) ||
    (session.plan?.active && session.plan.comparing)
  )
    return
  const row = db.business.find((r) => 'B' + r.id === topic.key)
  if (!row || !row.row?.[2]) return
  const sentence = row.row[2].split('。')[0]
  if (!sentence || sentence.length > 125 || /https?:|点击|下方卡片/.test(sentence)) {
    stageTopic(event, row)
    markFollow(event, topic.turn)
    event.branch = 'business_static'
    return { text: '刚才聊的是“' + row.name + '”。你想先了解使用条件，还是具体操作步骤？', source: row.name }
  }
  stageTopic(event, row)
  markFollow(event, topic.turn)
  event.branch = 'business_static'
  return {
    text: '刚才说的是“' + row.name + '”。简单说，' + sentence + '。',
    source: row.name + ' ' + row.row[2],
  }
}
