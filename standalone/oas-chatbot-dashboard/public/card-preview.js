const element = (tag, text = '', cls = '') => {
  const n = document.createElement(tag)
  n.textContent = text
  if (cls) n.className = cls
  return n
}
const categories = { communication: '通信服务', shows: '影视娱乐', creative: '创意互动', benefits: '会员权益' }
const reason = { exact: '专属封面', keyword: '关键词匹配', category: '分类兜底' }
const pictures = new Map()
function images(variant) {
  const path = variant ? '/card-images/' + variant + '.json' : '/card-images.json'
  if (!pictures.has(path)) {
    pictures.set(
      path,
      fetch(path, { redirect: 'error' })
        .then((r) => r.json())
        .catch(() => {
          pictures.delete(path)
          return {}
        }),
    )
  }
  return pictures.get(path)
}
export async function simulate(question, position, send = fetch) {
  const r = await send('/api/mango-trial', {
    method: 'POST',
    body: question,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(32000),
    headers: position ? { 'X-Preview-Button': position } : {},
  })
  if (!r.ok)
    throw Error(
      {
        400: '请检查问题，勿输入个人信息',
        401: '请重新登录',
        429: '已达测试频率上限，请稍后再试',
        422: '卡片数据未通过校验',
        504: '预览超时',
      }[r.status] || '预览暂不可用',
    )
  return r.json()
}
export function renderCards(parent, result) {
  if (!result.cards?.length) return
  if (!result.cardPlan) {
    parent.append(element('small', '当前版本仅返回卡名，未提供卡片内容。'))
    return
  }
  const wrap = element('div', '', 'co-view')
  const strip = element('div', '', 'co-strip')
  const floats = element('div', '', 'co-float')
  const status = element('div', '', 'co-next')
  status.setAttribute('role', 'status')
  function action(a, position) {
    const b = element('button', a.label)
    b.type = 'button'
    b.title = a.host ? '模拟打开 ' + a.host : '发送关键词 ' + a.keyword
    b.onclick = async () => {
      if (wrap.dataset.busy) return
      if (a.host) {
        status.textContent = '模拟打开 ' + a.host + ' · 未访问外部页面'
        return
      }
      wrap.dataset.busy = 'yes'
      status.textContent = '正在测试关键词「' + a.keyword + '」…'
      try {
        const v = await simulate(a.keyword, position)
        status.replaceChildren(
          element('small', '模拟回传 · ' + a.keyword + ' · ' + v.ms + ' ms'),
          element('p', v.text),
        )
        if (v.cards.length) status.append(element('small', '收到后续卡片 · ' + v.cards.join('、')))
      } catch (e) {
        status.textContent = e.message
      } finally {
        delete wrap.dataset.busy
      }
    }
    return b
  }
  for (const item of result.cardPlan.items) {
    const tile = element('div', '', 'co-tile')
    const img = element('img')
    img.alt = categories[item.category]
    const note = element(
      'small',
      reason[item.match] +
        (item.variant ? ' · 款式 ' + item.variant.split('-')[1] : '') +
        ' · ' +
        categories[item.category] +
        (item.copyMode === 'live' ? ' · 实时文案' : ' · 预制文案'),
    )
    images(item.variant).then((data) => {
      const image = data[item.variant || item.name]
      if (typeof image === 'string' && image.startsWith('data:image/jpeg;base64,')) img.src = image
      else img.hidden = true
      if (img.hidden) note.textContent += ' · 无预览图'
    })
    tile.append(
      img,
      element('b', item.title),
      element('p', item.body),
      action(item.button, 'card'),
      note,
      element(
        'small',
        '标题 ' +
          [...item.title].length +
          '/10 · 正文 ' +
          [...item.body].length +
          '/30 · ' +
          (item.button.host || '回传关键词'),
      ),
    )
    strip.append(tile)
  }
  for (const a of result.cardPlan.floats) floats.append(action(a, 'float'))
  wrap.append(strip, floats, status)
  parent.append(wrap)
}
const form = typeof document === 'undefined' ? null : document.getElementById('co-form')
if (form) {
  const out = document.getElementById('co-result')
  form.onsubmit = async (e) => {
    e.preventDefault()
    const text = form.elements.question.value.trim()
    if (!text || form.elements.run.disabled) return
    form.elements.run.disabled = true
    form.elements.question.readOnly = true
    out.textContent = '正在请求独立预览…'
    try {
      const v = await simulate(text)
      out.replaceChildren(
        element('small', v.route + ' · ' + v.ms + ' ms · ' + v.cards.length + ' 张卡片'),
        element('p', v.text),
      )
      renderCards(out, v)
    } catch (e) {
      out.textContent = e.message
    } finally {
      form.elements.run.disabled = false
      form.elements.question.readOnly = false
    }
  }
}
