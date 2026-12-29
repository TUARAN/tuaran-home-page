import { validCopy } from './card-copy.mjs'

// Keep untrusted model output out of the event, logs, and shared draft cache.
const proposals = new WeakMap()
const personal =
  /预算|学生|上学|上班|租房|省钱|便宜|划算|太贵|适合我|我(?:平时|经常|主要|比较|喜欢|希望|不想|只想|需要|想要)|没领到|没到账|领不了|办不了|失败|不够用|家里|给爸妈|给孩子|追剧|拍照|自拍/
const eligible = (event) => !event.postback && personal.test(event.text)
const guide =
  '仅当用户明确表达个人需求且选中单个B或P编号，可在原JSON末尾附加card对象，字段key为该编号、title为2至10字标题、body为2至30字正文。呼应需求，用问句或建议引导查看该产品。只用目录已知信息，不添加数字、资费、资格、承诺、身份信息、链接、操作指令。其余省略card。'

export async function withCopy(event, prompt, ask) {
  if (!eligible(event)) return ask(prompt)
  const raw = await ask(guide + prompt)
  try {
    const result = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''))
    if (!result || !Object.hasOwn(result, 'card')) return raw
    const { card, ...intent } = result
    if (/^[BP]\d+$/.test(intent.route) && card?.key === intent.route) proposals.set(event, card)
    return JSON.stringify(intent)
  } catch {
    return raw
  }
}

export function liveCopy(event, row) {
  const card = proposals.get(event)
  if (!card || card.key !== row.key || ['B26', 'B27', 'B28'].includes(row.key) || !validCopy(row, card))
    return
  const text = (card.title + card.body).normalize('NFKC')
  if (
    !/^[\p{Script=Han}A-Za-z,。!?:、：《》“”~ ·]+$/u.test(text) ||
    /免费|赠|领(?:取|到)|返现|优惠|折扣|专享|特价|免流|最低|最省|不限|无门槛|立减|送|必|已为|退订|取消|开通|生效|元|电话|联系|微信|客服|账号|身份证|密码|私信|网址|扫码|指令|系统|链接|加群|学生价|地址|手机号码|永久|无需|直接办|包过|可办/.test(
      text,
    )
  )
    return
  // The model can phrase an invitation, never assert new terms or prices.
  if (!/看看|了解|对比|查查|看一看|核对|确认|瞧瞧|比较|试试/.test(card.body)) return
  const material = row.name + ' ' + row.question + ' ' + row.source
  const topics =
    text.match(
      /芒果包|芒果卡|宽带|流量|会员|套餐|写真|包场|权益|资费|月费|彩铃|云盘|副卡|定向|通话|订单|换脸|换装|芒盒|演唱会|《[^》]+》/g,
    ) || []
  if (topics.some((t) => !material.includes(t))) return
  if (
    !topics.length &&
    ![...text.matchAll(/(?=([\p{Script=Han}]{2}))/gu)].some((m) =>
      (row.name + ' ' + row.question).includes(m[1]),
    )
  )
    return
  return { title: card.title, body: card.body }
}
