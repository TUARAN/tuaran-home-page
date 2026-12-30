// Called by the private scheduled runner twice, in independent page loads.
// Virtual documents detach earlier tables as later sections enter the viewport.
export async function collect(p) {
  await p.waitForFunction(
    () =>
      document.querySelector('.bear-web-x-container') &&
      [...document.querySelectorAll('table')].some(
        (t) =>
          t.rows.length > 1 &&
          t.rows[0].cells[0].innerText.trim().length > 3 &&
          !/问题|玩法名称/.test(t.rows[0].cells[0].innerText),
      ),
    null,
    { timeout: 18000 },
  )
  const data = await p.evaluate(async () => {
    const s = document.querySelector('.bear-web-x-container'),
      tables = {},
      notes = new Set()
    for (let y = 0; y < s.scrollHeight + 500 && y < 100000; y += 450) {
      s.scrollTop = y
      await new Promise((r) => setTimeout(r, 160))
      for (const t of document.querySelectorAll('table')) {
        const key = t.closest('[data-block-id]')?.dataset.blockId + '-' + t.rows.length
        const rows = (tables[key] ??= [])
        Array.from(t.rows).forEach((r, i) => {
          let a = Array.from(r.cells, (c) => c.innerText.replaceAll('\u200b', '').trim())
          if (!rows[i] || a.join('').length > rows[i].join('').length) rows[i] = a
        })
      }
      for (const el of document.querySelectorAll('[data-block-id]'))
        if (!el.closest('table') && !el.querySelector('table') && el.innerText?.trim())
          notes.add(el.innerText.replaceAll('\u200b', '').trim())
    }
    return { tables, notes: [...notes] }
  })

  return parseKnowledge(data)
}

export function parseKnowledge(data) {
  const ts = Object.values(data.tables)
  if (
    ![6, 8].includes(ts.length) ||
    ts.some((rows, i) =>
      i % 2 === 0
        ? rows.length !== 1
        : !rows.length ||
          Array.from(rows).some((r) => !r || r.length !== ts[i - 1][0].length || r.some((c) => !c)),
    )
  )
    throw Error('schema')
  if (
    ts[1].some(
      (r) =>
        r[ts[0][0].indexOf('卡片封面（URL 地址）')]?.includes('https:') &&
        r[ts[0][0].indexOf('卡片封面（URL 地址）')].split('https:').length !== 6,
    )
  )
    throw Error('incomplete')
  return {
    rows: ts.slice(0, 4).flat(),
    ...(ts.length === 8 ? { cases: ts[5] } : { externalCases: true }),
    history: ts.at(-1),
    headers: ts.length === 8 ? [ts[4][0], ts[6][0]] : [ts[4][0]],
    notes: data.notes.filter((x) => x && x.length < 3000),
  }
}

// Reference documents can contain prose, tables or both. Never import them as answers.
export async function collectReference(p) {
  await p.waitForFunction(
    () =>
      document.querySelector('.bear-web-x-container [data-block-id]') ||
      /没有访问权限|没有权限访问/.test(document.body.innerText),
    null,
    { timeout: 15000 },
  )
  const data = await p.evaluate(async () => {
    const root = document.querySelector('.bear-web-x-container')
    if (!root) return { error: 'access' }
    const blocks = new Map()
    for (let y = 0; y < root.scrollHeight + 480; y += 400) {
      if (y > 100000) return { error: 'incomplete' }
      root.scrollTop = y
      await new Promise((r) => setTimeout(r, 230))
      for (const el of root.querySelectorAll('[data-block-id]')) {
        if (el.querySelector('[data-block-id]') || el.closest('table')) continue
        const value = el.innerText?.replaceAll('\u200b', '').trim()
        if (value) blocks.set(el.dataset.blockId, value)
      }
      for (const table of root.querySelectorAll('table')) {
        const id = table.closest('[data-block-id]')?.dataset.blockId
        if (!id) return { error: 'schema' }
        Array.from(table.rows).forEach((r, i) => {
          const k = id + '-' + table.rows.length + '-' + i
          const v = Array.from(r.cells, (c) => c.innerText.replaceAll('\u200b', '').trim()).join('\t')
          if (!blocks.has(k) || blocks.get(k).length < v.length) blocks.set(k, v)
        })
      }
    }
    return { title: document.title, blocks: [...blocks.values()] }
  })
  if (data.error) throw Error(data.error)
  if (!/芒果卡/.test(data.title)) throw Error('schema')
  const key = /测评|测试|Badcase/i.test(data.title)
    ? 'tests'
    : /需求/.test(data.title)
      ? 'requirements'
      : null
  if (!key) throw Error('schema')
  if (data.blocks.length < 2 || data.blocks.some((x) => !x.trim())) throw Error('incomplete')
  return { key, blocks: data.blocks }
}
