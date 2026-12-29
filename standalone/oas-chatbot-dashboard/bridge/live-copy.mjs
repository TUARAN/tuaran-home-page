import { validCopy } from './card-copy.mjs'

// Keep untrusted model output out of the event, logs, and shared draft cache.
const proposals = new WeakMap()
const personal =
  /预算|学生|上学|上班|租房|省钱|便宜|划算|太贵|适合我|我(?:平时|经常|主要|比较|喜欢|希望|不想|只想|需要|想要)|没领到|没到账|领不了|办不了|失败|不够用|家里|给爸妈|给孩子|追剧|拍照|自拍/
const eligible = (event) =>
  !event.postback && personal.test(event.text) && !/只发文字|只要文字|不要.{0,3}卡片/.test(event.text)
const guide =
  '输出补充规则：先按目录分类。用户按预算或学生身份想挑省钱的芒果卡、未指定版本时选主套餐资费B3，不据身份推断有专属套餐。明确有个人需求且路由为单个B或P编号时，同时写card。示例 {"route":"B3","card":{"key":"B3","title":"按预算选套餐","body":"想省点月费？先对比流量版和宽带版吧"}}。key同route，标题2至10字，正文2至30字，贴合个人需求，用看看、对比或了解引导查看对应产品，不写数字、资费承诺、身份信息或链接。其他路由省略card。'

export async function withCopy(event, prompt, ask) {
  if (!eligible(event)) return ask(prompt)
  const boundary = prompt.indexOf('输入：{')
  const raw = await ask(
    boundary < 0 ? prompt + guide : prompt.slice(0, boundary) + guide + prompt.slice(boundary),
  )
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
  const aliases = row.key === 'B3' && row.question.includes('多少钱一个月') ? ' 套餐 月费 资费' : ''
  const material = row.name + ' ' + row.question + ' ' + row.source + aliases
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
