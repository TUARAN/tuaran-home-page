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

  const ts = Object.values(data.tables)
  if (
    ts.length !== 8 ||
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
    cases: ts[5],
    history: ts[7],
    headers: [ts[4][0], ts[6][0]],
    notes: data.notes.filter((x) => x && x.length < 3000),
  }
}
