const norm = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s，,。！？?!、·]/gu, '')
export function select(rows, input, offset = 0) {
  const q = norm(input)
  if (!q) return { text: '请输入玩法名称或选择示例。' }
  if (/还剩|余额|资格|已办|我的流量|验证码/.test(q))
    return { text: '个人业务请通过中国移动 App 或 10086 核实。' }
  if (/月租|资费|套餐|哪天|几号|怎么玩|规则|什么时候/.test(q))
    return { text: '转业务问答。模拟器不查询业务数据，也不调用大模型。' }
  if (/^(还有什么玩法|有什么好玩的|芒果卡有什么好玩的|更多玩法|menu|换一组)$/.test(q)) {
    const start = offset >= rows.length ? 0 : offset
    return { items: rows.slice(start, start + 5), start, reason: '推荐列表 · 按语料顺序' }
  }
  const scores = rows
    .map((row) => {
      const key = [row.name, ...row.words.split(/[,，]/)]
        .filter((k) => norm(k) && q.includes(norm(k)))
        .sort((a, b) => norm(b).length - norm(a).length)[0]
      return { row, key }
    })
    .filter((x) => x.key)
    .sort((a, b) => norm(b.key).length - norm(a.key).length)
  if (!scores.length) return { text: '未匹配玩法，保留文字回复。' }
  const { row, key } = scores[0]
  if (q.startsWith('问问详情')) return { text: row.name + ' · ' + row.description }
  return { items: [row], reason: '匹配词 · ' + key }
}
export function draft(items) {
  if (!items.length || items.length > 10) throw Error('Invalid card count')
  const pb = (k) => ({ data: JSON.stringify({ p: 'card', t: '<模板ID>', k }) })
  const cards = items.map(({ name, description, host }) => ({
    title: name,
    description,
    media: { mediaUrl: '<MaaP 素材地址>', thumbnailUrl: '<MaaP 缩略图>', height: 'MEDIUM_HEIGHT' },
    suggestions: [
      ...(host
        ? [
            {
              action: {
                displayText: '去体验',
                postback: pb('go:' + name),
                urlAction: { openUrl: { application: 'browser', url: '<已审核链接>' } },
              },
            },
          ]
        : []),
      { reply: { displayText: '问问详情', postback: pb('问问详情' + name) } },
    ],
  }))
  const single = cards.length === 1
  const message = single
    ? { generalPurposeCard: { layout: { cardOrientation: 'VERTICAL' }, content: cards[0] } }
    : { generalPurposeCardCarousel: { layout: { cardWidth: 'MEDIUM_WIDTH' }, content: cards } }
  return {
    contents: [{ contentType: 3, message }],
    suggestions: [
      {
        reply: {
          displayText: '还有什么玩法',
          postback: { data: JSON.stringify({ p: 'float', t: '<模板ID>', k: '还有什么玩法' }) },
        },
      },
    ],
  }
}
