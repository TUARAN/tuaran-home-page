// A province supplied by the sender is a constraint, never proof of eligibility.
const provinces = new Set(
  '北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(
    ' ',
  ),
)
const number =
  /^(?:那|如果)?(?:我是|我用的是|我的|我是用的|我这边是|我是说)?(?:手机号码?|号码|归属地)?(?:归属地)?(?:是|在|为)?([\p{Script=Han}]{2,3}?)(?:省|市)?(?:的)?(?:移动)?(?:的)?(?:手机号码?|号码|号)?(?:呢|啊|呀|可以吗|也有吗|能办吗)?[?？!！。]*$/u

export function regionReply(event, prior, contexts, user) {
  if (event.postback || !prior || !/^B(?:[1-5]|10|11)$/.test(prior.code)) return
  const turn = event.safety?.turn
  if (
    !Number.isInteger(turn) ||
    prior.turn !== turn - 1 ||
    turn - (prior.regionRoot ?? prior.root ?? prior.turn) > 5 ||
    !(prior.until > Date.now())
  )
    return
  const text = event.text.trim()
  const province = number.exec(text)?.[1]
  if (!provinces.has(province) || !/号|归属地|移动/.test(text)) return
  const rights = !text.includes('能办') && (prior.code === 'B10' || prior.code === 'B11')
  const repeats =
    prior.region === province && prior.regionRights === rights ? (prior.regionRepeats ?? 0) + 1 : 0
  const again = repeats > 0
  const intro = again ? '我记得你说的是' + province + '号码。' : '你用的是' + province + '号码。'
  const answer = rights
    ? '芒果卡的会员等权益要看当地套餐，我查不到你号码的实际领取资格。已办理的话，用这个号码登录中国移动 App，打开「我的 → 我的权益 → 可领权益」查看芒果 TV 会员等权益。'
    : '芒果卡在各省的在售档位和活动可能不同。我查不到这个号码的可办档位，请用它登录中国移动 App 搜索「芒果卡」，查看当地资费和办理条件。'
  const tip = rights && !again ? '还没办卡的话，可以先在 App 搜索「芒果卡」查看当地套餐。' : ''
  contexts.set(user, {
    ...prior,
    turn,
    regionRoot: prior.regionRoot ?? prior.root ?? prior.turn,
    region: province,
    regionRights: rights,
    regionRepeats: repeats,
  })
  event.branch = 'business_static'
  event.decision = 'context'
  event.businessKey = prior.code
  if (event.safety) {
    event.safety.history = true
    event.safety.memory = { ...event.safety.memory, why: 'constraint', refs: [1] }
  }
  if (repeats >= 2) {
    const question = rights ? '我的套餐能领芒果 TV 会员吗？在哪领？' : '我能办哪些档位？每月多少钱？'
    return {
      text:
        '可以直接这样问 10086：“我是' +
        province +
        '号码用户，想了解芒果卡。' +
        question +
        '”这里不用发完整手机号。',
    }
  }
  return {
    text:
      intro +
      (again
        ? '如果 App 里没显示，可以拨打 10086，请客服核实该号码的芒果卡' +
          (rights ? '会员权益和领取条件。' : '可办档位和资费。')
        : answer + tip),
  }
}
