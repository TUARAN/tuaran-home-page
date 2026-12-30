import { createHash } from 'node:crypto'

const headers = {
  biz: ['问题', '关键词', '答案', '卡片封面（URL 地址）', 'H5链接'],
  play: ['玩法名称', '触发关键词', '文字回答', '卡片封面（URL 地址）', '简介', 'H5链接'],
  common: ['编号', '风格', '封面标题与副标题', '封面URL', '适用场景'],
}
function normalize(input, kind) {
  const rows = Array.isArray(input) ? input : input?.rows
  const meta = {}
  if (!Array.isArray(input)) {
    const external = input?.externalCases === true
    const { cases, history, headers: extra, notes } = input || {}
    if (
      !Array.isArray(notes) ||
      !notes.length ||
      !notes.every((v) => typeof v === 'string' && v.trim()) ||
      !Array.isArray(extra) ||
      extra.length !== (external ? 1 : 2) ||
      (external
        ? cases !== undefined || !history?.some?.((r) => /Badcase.*迁移.*测评/i.test(r?.[1]))
        : extra[0]?.[0] !== '序号') ||
      extra.at(-1)?.[0] !== '日期'
    )
      throw Error('schema')
    for (const [i, list] of (external ? [history] : [cases, history]).entries()) {
      if (
        !Array.isArray(list) ||
        !list.length ||
        list.some(
          (r, j) =>
            !Array.isArray(r) ||
            r.length !== extra[i].length ||
            r.some((x) => typeof x !== 'string' || !x.trim()) ||
            (!external && !i && r[0] !== String(j + 1)),
        )
      )
        throw Error('incomplete')
    }
    if (input.media !== undefined) {
      const fields = [
        ['节目名称', '内容简介', '参与嘉宾', '类型与当前状态', '热梗与出圈看点'],
        ['剧名', '内容简介', '主演（主创）', '类型与播出信息', '热梗与出圈看点'],
      ]
      if (kind !== 'play' || input.media.length !== 4) throw Error('schema')
      for (const [i, key] of ['shows', 'dramas'].entries()) {
        const [head, body] = input.media.slice(i * 2, i * 2 + 2)
        if (JSON.stringify(head) !== JSON.stringify([fields[i]])) throw Error('schema')
        if (
          !body.length ||
          body.some((row) => row.length !== 5 || row.some((v) => !v.trim())) ||
          new Set(body.map((r) => r[0])).size !== body.length
        )
          throw Error('incomplete')
        meta[key] = body
      }
    }
    if (external) meta.externalCases = true
    Object.assign(meta, { cases, history, extra, notes })
  }
  let order, commonWidth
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
      const expected = headers[i ? 'common' : kind]
      const required = i ? expected.slice(0, 4) : expected
      if (
        common ||
        values[0] !== expected[0] ||
        new Set(values).size !== values.length ||
        !required.every((v) => values.includes(v)) ||
        values.some((v) => !expected.includes(v))
      )
        throw Error('schema')
      order = expected.filter((v) => values.includes(v)).map((v) => values.indexOf(v))
      if (i) commonWidth = order.length
      common = !!i
      continue
    }
    const fields = headers[common ? 'common' : kind]
    if (!key || values.length !== order.length || values.some((v) => !v || v === '?') || map.has(key))
      throw Error('incomplete')
    if (common && !/^U[AB]\d+$/.test(key)) throw Error('schema')
    map.set(key, {
      values: order.map((i) => values[i]),
      fields: fields.slice(0, order.length),
      ref: common ? 'U' + prefix + ++covers : prefix + ++count,
      common,
    })
  }
  if (!count || !covers) throw Error('incomplete')
  return {
    map,
    meta,
    commonWidth,
    count,
    covers,
    version: createHash('sha256')
      .update(
        JSON.stringify(
          [...map.values()].map((x) => x.values).concat(Object.keys(meta).length ? [meta] : []),
        ),
      )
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
  for (const [key, label] of [
    ['shows', '综艺'],
    ['dramas', '影视'],
  ]) {
    const a = prev.meta[key] || [],
      b = cur.meta[key] || []
    if (JSON.stringify(a) !== JSON.stringify(b))
      changes.push(
        label + '资料 ' + a.length + ' → ' + b.length + ' 条，独立于玩法，待核对内容及播出时效',
      )
  }
  if (prev.commonWidth !== cur.commonWidth) changes.push('通用封面适用场景列变化')
  for (const [field, label] of Object.entries({
    cases: '反例',
    history: '更新说明',
    extra: '附表结构',
    notes: '维护说明',
  })) {
    const a = prev.meta[field] || [],
      b = cur.meta[field] || []
    if (JSON.stringify(a) === JSON.stringify(b)) continue
    if (field === 'cases' && cur.meta.externalCases) {
      changes.push('原 ' + a.length + ' 条反例迁至独立测评库，待核验覆盖')
    } else if (field === 'cases') {
      for (let i = 0; i < Math.max(a.length, b.length); i++)
        if (JSON.stringify(a[i]) !== JSON.stringify(b[i]))
          changes.push(
            label + ' ' + (i + 1) + (a[i] ? (b[i] ? ' 修改' : ' 删除') : ' 新增') + '，待核对测试',
          )
    } else changes.push(label + '有变化')
  }
  if (changes.length) review = true
  let copyOnly = true
  const clean = (value) => value.normalize('NFKC').replace(/[，。！？、,!?\s]/g, '')
  const sensitive =
    /[0-9@:/]|资费|收费|套餐|免费|权益|开通|办理|承诺|保证|取消|有效期|隐私|认证|密码|号码|验证码|身份|支付|链接|https?/i
  for (const [key, row] of cur.map) {
    const before = prev.map.get(key)
    if (!before) {
      added++
      review = true
      changes.push(row.ref + ' 新增')
      continue
    }
    const fields = row.fields.filter(
      (_, i) => i < before.values.length && before.values[i] !== row.values[i],
    )
    if (before.ref !== row.ref) fields.push('顺序')
    if (!fields.length) continue
    for (const field of fields) {
      const i = row.fields.indexOf(field)
      if (i < 0) continue
      const a = before.values[i],
        b = row.values[i]
      if (sensitive.test(a) || sensitive.test(b)) review = true
      if (!field.includes('关键词') && clean(a) !== clean(b)) copyOnly = false
    }
    edited++
    if (
      row.common ||
      fields.some((f) => !['关键词', '触发关键词', '文字回答', '简介', '答案'].includes(f))
    )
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
    ...(cur.meta.externalCases && !prev.meta.externalCases ? { reason: 'migration' } : {}),
    ...(!review && changes.length && copyOnly ? { copyOnly: true } : {}),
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
