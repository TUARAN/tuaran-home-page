// A province supplied by the sender is a constraint, never proof of eligibility.
const provinces = new Set(
  '北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(
    ' ',
  ),
)
const number =
  /^(?:那|如果)?(?:我是|我用的是|我的|我是用的|我这边是|我是说)?(?:手机号码?|号码|归属地)?(?:归属地)?(?:是|在|为)?([\p{Script=Han}]{2,3}?)(?:省|市)?(?:的)?(?:移动)?(?:的)?(?:手机号码?|号码|号)?(?:呢|啊|呀|可以吗|也有吗|能办吗)?[?？!！。]*$/u

export function numberProvince(text) {
  const province = number.exec(text.trim())?.[1]
  return provinces.has(province) && /号|归属地|移动/.test(text) ? province : undefined
}

export function regionReply(event, prior, contexts, user, topic) {
  if (event.postback || !prior || topic?.key !== prior.code || !['plan', 'rights'].includes(topic?.kind))
    return
  const turn = event.safety?.turn
  if (
    !Number.isInteger(turn) ||
    prior.turn !== turn - 1 ||
    turn - (prior.regionRoot ?? prior.root ?? prior.turn) > 5 ||
    !(prior.until > Date.now())
  )
    return
  const text = event.text.trim()
  const province = numberProvince(text)
  if (!province) return
  const rights = !text.includes('能办') && topic.kind === 'rights'
  const repeats =
    prior.region === province && prior.regionRights === rights ? (prior.regionRepeats ?? 0) + 1 : 0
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
    const question = rights
      ? '我的芒果卡能领芒果 TV 会员吗？在哪领？'
      : '我的号码能办哪款芒果卡？每月多少钱？'
    return {
      text:
        '想核实的话，可以直接问 10086：“我的号码归属地是' +
        province +
        '，' +
        question +
        '”不用在这里发手机号。',
    }
  }
  if (repeats === 1) {
    return {
      text:
        province +
        '在售的套餐和活动可能跟其他省不同。' +
        (rights
          ? '如果权益页没显示会员，可以请 10086 帮你核对。也可以把套餐名称发我，我帮你看看里面写了哪些权益。'
          : '如果页面上有几档可选，把月费和流量发我，我帮你比较一下。也可以请 10086 核实能办哪一档。'),
    }
  }
  return {
    text: rights
      ? province +
        '号码能领哪些芒果卡权益，要看你办的套餐。想看芒果 TV 会员怎么领，用这个号码登录中国移动 App，点「我的 → 我的权益 → 可领权益」。还没办卡的话，可以搜「芒果卡」看看当地有哪些套餐。'
      : province +
        '号码适用的芒果卡档位和权益，以当地套餐为准。登录中国移动 App，搜「芒果卡」看当地资费和办理条件。已经办了的话，点「我的 → 我的权益 → 可领权益」就能查看可领的会员权益。',
  }
}
