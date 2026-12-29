export const name = '个人通信智能体'
export const link = 'https://5gvas01.cmicmaap.com/ai-claw/#/login'
export const copy = { title: name, body: '想发消息、转发或提醒别人？先来开通吧。' }
export const intro =
  '想把消息捎给对方？可以试试个人通信智能体。点「立即开通」完成注册，再由你确认发给谁、发什么。这次还没发出消息。'
export const fallback =
  '个人通信智能体可以帮你发消息、转发和提醒。需要先注册开通，再确认收件人和内容。这次还没发出消息。'

// Run after the existing privacy screen. Do not echo recipients or message bodies.
export function communicationIntent(input) {
  const q = input.normalize('NFKC').replace(/\s/g, '')
  if (
    /发给我|转给我|提醒我|通知我|通知书|通知栏|提醒功能|提醒设置|提醒事项|消息给我|给我看看|不要再|别再|(?:别|不要|不用|不想|无需|禁止|停止|取消|拒绝).{0,8}(?:发|提醒|通知|转告|开通|推荐)|退订|投诉|验证码|密码|身份证|银行卡|查.{0,5}(?:记录|历史)|(?:代写|草拟|拟一|润色|翻译|改写|怎么写|如何写|写.{0,6}(?:消息|通知|提醒|短信|文案|话术))/.test(
      q,
    )
  )
    return false
  if (
    /^(?:请问|我想了解|介绍一下|什么是)?(?:个人)?通信智能体/.test(q) ||
    /(?:开通|注册|体验|使用|介绍|了解|试试|发我)(?:一下)?(?:个人)?通信智能体/.test(q)
  )
    return true
  if (
    /怎么(?:给|在|用|发)|如何(?:给|在|用|发)|为什么|发不出|收不到|没有收到|没收到|无法|失败|新闻|转发量|消息记录|系统通知|天气预警/.test(
      q,
    )
  )
    return false
  const action = q.replace(
    /^(?:你好[,!]?|麻烦你?|请问|请|你能不能|你能|可不可以|能否|能不能|可以|我想|我要|帮我|替我|给我|帮忙|代我|一下|现在|明天|今天|早上|晚上|下午|上午|[0-9一二三四五六七八九十]+[点时分]|[,。])+/u,
    '',
  )
  return (
    /^(?:发(?:送)?(?:一条|个|条)?(?:消息|短信|信息)(?:给|到|$|[吗吧呀呢?，,。])|(?:给|向|跟|和|对)[\p{L}·]{1,12}?(?:发(?:送)?(?:一条|条|个)?(?:消息|短信|信息)|说一声|说一下|捎个话|打个招呼)|(?:把|将).{1,60}(?:转发给|转给|发给|发送给)|(?:转发给|转给|发给|转告|通知|提醒|捎话给)[\p{L}]{1,12})/u.test(
      action,
    ) || /^(?:请|麻烦)?(?:帮我|替我|帮忙)(?:转发|提醒|通知|发消息)[吧吗呀?。!]*$/.test(q)
  )
}

export function checkPlaySnapshot(rows, installed) {
  const expected = rows.map((r) => r[0].trim())
  const actual = installed.map((r) => r[0].trim())
  if (
    new Set(expected).size !== expected.length ||
    expected.length !== actual.length ||
    expected.some((n, i) => n !== actual[i])
  )
    throw Error('玩法清单与文档不一致，请检查新增、删除或换序的条目')
}
