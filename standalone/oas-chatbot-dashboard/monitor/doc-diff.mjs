import { createHash } from 'node:crypto'

const headers = {
  biz: ['问题', '关键词', '答案', '卡片封面（URL 地址）', 'H5链接'],
  play: ['玩法名称', '触发关键词', '文字回答', '卡片封面（URL 地址）', '简介', 'H5链接'],
  common: ['编号', '风格', '封面标题与副标题', '封面URL', '适用场景'],
}
function normalize(rows, kind) {
  const map = new Map()
  const prefix = kind === 'biz' ? 'B' : 'P'
  let common = false,
    count = 0,
    covers = 0
  if (!Array.isArray(rows)) throw Error('schema')
  for (const [i, row] of rows.entries()) {
    if (!Array.isArray(row) || !row.every((x) => typeof x === 'string')) throw Error('schema')
    const values = row.map((v) => v.replace(/\r\n?/g, '\n').trim())
    const key = values[0]
    if (!i || key === '编号') {
      if (common || JSON.stringify(values) !== JSON.stringify(headers[i ? 'common' : kind]))
        throw Error('schema')
      common = !!i
      continue
    }
    const fields = headers[common ? 'common' : kind]
    if (!key || values.length !== fields.length || values.some((v) => !v || v === '?') || map.has(key))
      throw Error('incomplete')
    if (common && !/^U[AB]\d+$/.test(key)) throw Error('schema')
    map.set(key, { values, fields, ref: common ? 'U' + prefix + ++covers : prefix + ++count, common })
  }
  if (!count || !covers) throw Error('incomplete')
  return {
    map,
    count,
    covers,
    version: createHash('sha256')
      .update(JSON.stringify([...map.values()].map((x) => x.values)))
      .digest('hex')
      .slice(0, 16),
  }
}

// A baseline is the last verified source snapshot. Never advance it on read alone.
export function compare(kind, base, latest) {
  const prev = normalize(base, kind),
    cur = normalize(latest, kind)
  const changes = []
  let added = 0,
    removed = 0,
    edited = 0,
    review = false
  for (const [key, row] of cur.map) {
    const before = prev.map.get(key)
    if (!before) {
      added++
      review = true
      changes.push(row.ref + ' 新增')
      continue
    }
    const fields = row.fields.filter((_, i) => before.values[i] !== row.values[i])
    if (before.ref !== row.ref) fields.push('顺序')
    if (!fields.length) continue
    edited++
    if (row.common || fields.some((f) => !['关键词', '触发关键词', '文字回答', '简介', '答案'].includes(f)))
      review = true
    changes.push(row.ref + ' ' + fields.map((f) => (f.includes('封面') ? '封面' : f)).join('、'))
  }
  for (const [key, row] of prev.map)
    if (!cur.map.has(key)) {
      removed++
      review = true
      changes.push(row.ref + ' 删除')
    }
  return {
    count: cur.count,
    covers: cur.covers,
    base: prev.version,
    version: cur.version,
    added,
    removed,
    edited,
    changes,
    state: review ? 'review' : changes.length ? 'assess' : 'same',
  }
}
