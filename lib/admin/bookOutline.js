const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']
const NUMBERED_SECTION = /^第[零一二三四五六七八九十百]+节/

/** 1–99 的中文数字：1 → 一，12 → 十二，20 → 二十。 */
export function cnNum(n) {
  if (!Number.isInteger(n) || n < 1 || n > 99) return String(n)
  if (n < 10) return DIGITS[n]
  const tens = Math.floor(n / 10)
  const ones = n % 10
  return `${tens === 1 ? '' : DIGITS[tens]}十${ones ? DIGITS[ones] : ''}`
}

export function chapterNumber(index) {
  return cnNum(index + 1)
}

export function partLabel(index, label) {
  return `第${cnNum(index + 1)}篇 · ${label}`
}

/** 章内编号器：节 / 表 / 图各自从「一」起连续计数。 */
export function createNumbering() {
  const counts = { section: 0, table: 0, figure: 0 }
  return {
    section: () => `第${cnNum(++counts.section)}节`,
    table: () => `表${cnNum(++counts.table)}`,
    figure: () => `图${cnNum(++counts.figure)}`,
  }
}

export function folioFor(index) {
  return String(6 + index * 8).padStart(2, '0')
}

export function chapterLabel(index, title) {
  return `第${chapterNumber(index)}章 · ${title}`
}

function numberSections(sections) {
  if (!sections?.length) return undefined
  return sections.map((section, index) => {
    if (NUMBERED_SECTION.test(section.title || '')) {
      const num = section.title.match(NUMBERED_SECTION)[0]
      return {
        ...section,
        num,
        heading: section.title.slice(num.length).replace(/^[　\s]+/, ''),
      }
    }
    const num = `第${cnNum(index + 1)}节`
    return { ...section, heading: section.title, num, title: `${num}　${section.title}` }
  })
}

/**
 * 把手册目录编成「序 / 篇 / 章 / 节」。
 * preface 组不计入篇、章。章在全书内连续编号，节在章内从「一」起。
 * 返回项的 title 给目录，heading 给书页标题，chapter 给书页眉题。
 */
export function outlineBook(groups) {
  let chapter = 0
  let part = 0
  return groups.map((group) => {
    const preface = Boolean(group.preface)
    const label = preface || !group.label ? (group.label || '') : partLabel(part++, group.label)
    return {
      id: group.id,
      label,
      items: group.items.map((item) => {
        const heading = item.title
        const sections = numberSections(item.sections)
        if (preface || item.preface) {
          return { ...item, heading, chapter: group.label || '序', title: heading, sections }
        }
        const chapterName = `第${chapterNumber(chapter++)}章`
        return { ...item, heading, chapter: chapterName, title: `${chapterName}　${heading}`, sections }
      }),
    }
  })
}

/** 把 Markdown 拆成开篇、二级章节，以及章内的三级节。代码块里的标题不算。 */
export function splitMarkdownBlocks(markdown) {
  const lines = String(markdown || '').replace(/^# .+\r?\n/, '').split(/\r?\n/)
  let fence = false
  const intro = []
  const sections = []
  let current = null
  let bucket = intro

  for (const line of lines) {
    if (/^```/.test(line.trim())) fence = !fence
    if (!fence && /^## /.test(line)) {
      current = { title: line.replace(/^## /, '').trim(), lead: [], sections: [] }
      sections.push(current)
      bucket = current.lead
      continue
    }
    if (!fence && current && /^### /.test(line)) {
      const sub = { title: line.replace(/^### /, '').trim(), body: [] }
      current.sections.push(sub)
      bucket = sub.body
      continue
    }
    bucket.push(line)
  }

  const join = (rows) => rows.join('\n').trim()
  return {
    intro: join(intro),
    sections: sections.map((section) => ({
      title: section.title,
      lead: join(section.lead),
      sections: section.sections.map((sub) => ({ title: sub.title, body: join(sub.body) })),
    })),
  }
}
