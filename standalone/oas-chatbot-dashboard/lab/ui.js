const $ = (s) => document.querySelector(s)
const el = (type, text) => {
  const e = document.createElement(type)
  e.textContent = text
  return e
}
function button(text, fn) {
  const b = el('button', text)
  b.type = 'button'
  b.onclick = fn
  return b
}
function show(input, offset = 0) {
  $('input').value = input
  $('#query').textContent = input
  const { items, text, reason, start } = select(rows, input, offset)
  const track = $('#track')
  for (const id of ['#track', '#tools', '#notice', '#assets', 'pre']) $(id).replaceChildren()
  $('details').hidden = !items
  $('#mode').textContent = items
    ? items.length === 1
      ? '单卡片'
      : '横滑多卡 · ' + items.length + ' 张'
    : '文字回复'
  $('#reason').textContent = reason || '本地分流示意'
  if (!items) {
    track.append(el('p', text))
    return
  }
  for (const row of items) {
    const card = el('article', '')
    if (row.image) {
      const img = el('img', '')
      img.alt = row.name + '预览封面'
      img.src = row.image
      card.append(img)
    }
    card.append(el('h3', row.name), el('p', row.description))
    if (row.host)
      card.append(
        button('去体验 ↗', () => {
          $('#notice').textContent = '模拟跳转 · ' + row.name + ' → ' + row.host
        }),
      )
    card.append(button('问问详情', () => show('问问详情' + row.name)))
    track.append(card)
    const line = el('div', row.name)
    line.append(
      el(
        'span',
        (row.image ? '有封面' : '缺封面') + ' / ' + (row.host ? '有链接' : '缺链接') + ' / 未核验',
      ),
    )
    $('#assets').append(line)
  }
  track.scrollLeft = 0
  if (items.length > 1) {
    for (const [label, dir] of [
      ['上一张', -1],
      ['下一张', 1],
    ])
      $('#tools').append(
        button(label, () => track.scrollBy({ left: dir * (track.firstChild.offsetWidth + 12) })),
      )
  }
  $('#tools').append(
    button('还有什么玩法', () => show('还有什么玩法', start === undefined ? 0 : start + items.length)),
  )
  $('#notice').textContent =
    start === undefined
      ? ''
      : '第 ' + (start + 1) + '–' + (start + items.length) + ' 项，共 ' + rows.length + ' 项'
  $('pre').textContent = JSON.stringify(draft(items), null, 2)
}
$('form').onsubmit = (e) => {
  e.preventDefault()
  show($('input').value.trim())
}
if (rows.length) {
  for (const q of ['AI写真', '有什么好玩的', '会员日', '芒果卡月租多少'])
    $('nav').append(button(q, () => show(q)))
  show(rows.find((r) => r.name === 'AI写真')?.name || rows[0].name)
} else {
  $('form').hidden = true
  $('details').hidden = true
  $('#mode').textContent = '尚未导入预览语料'
}
