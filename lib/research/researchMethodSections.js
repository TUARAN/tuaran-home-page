import { listResearchMethodItems } from './researchMethodCatalog.js'

const DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']

function cnNum(n) {
  if (!Number.isInteger(n) || n < 1 || n > 99) return String(n)
  if (n < 10) return DIGITS[n]
  const tens = Math.floor(n / 10)
  const ones = n % 10
  return `${tens === 1 ? '' : DIGITS[tens]}十${ones ? DIGITS[ones] : ''}`
}

export const RESEARCH_METHOD_BOOK_TITLE = '写作方法论'

export function sectionDomId(sectionKey) {
  return `rm-${String(sectionKey).replace(/:/g, '-')}`
}

export function methodIdFromSection(sectionKey) {
  if (!sectionKey) return ''
  return String(sectionKey).split(':')[0]
}

function styleDetailSections(styleTemplates = []) {
  return styleTemplates.map((style, index) => ({
    id: `styles:detail:${style.id}`,
    title: `第${cnNum(index + 3)}节　${style.label}`,
  }))
}

export function sectionsForMethodItem(item, styleTemplates = []) {
  if (item.id === 'rules') {
    return [
      { id: 'rules:1', title: '第一节　规则的来源' },
      { id: 'rules:2', title: '第二节　通用禁语一览' },
      { id: 'rules:3', title: '第三节　存量处置' },
    ]
  }

  if (item.id === 'styles') {
    const sections = [
      { id: 'styles:order', title: '第一节　写作顺序' },
      { id: 'styles:list', title: '第二节　风格一览' },
      ...styleDetailSections(styleTemplates),
    ]
    sections.push({
      id: 'styles:translate',
      title: `第${cnNum(3 + styleTemplates.length)}节　翻译与去 AI 味`,
    })
    return sections
  }

  if (item.kind !== 'method') return []

  const sections = [
    { id: `${item.id}:source`, title: '第一节　出处与版本' },
    { id: `${item.id}:steps`, title: '第二节　现行步骤' },
  ]
  let next = 3
  if (item.platforms?.length) {
    sections.push({ id: `${item.id}:platforms`, title: `第${cnNum(next++)}节　要打开的平台` })
  }
  if (item.sections?.length) {
    sections.push({ id: `${item.id}:outline`, title: `第${cnNum(next++)}节　成稿章节` })
  }
  if (item.prompt) {
    sections.push({ id: `${item.id}:prompt`, title: `第${cnNum(next++)}节　提示词全文` })
  }
  return sections
}

export function listResearchMethodSectionIds(styleTemplates = []) {
  return listResearchMethodItems().flatMap((item) => sectionsForMethodItem(item, styleTemplates).map((section) => section.id))
}

export function isResearchMethodSectionId(sectionKey, styleTemplates = []) {
  return listResearchMethodSectionIds(styleTemplates).includes(sectionKey)
}

export function sectionsForResearchMethod(methodId, styleTemplates = []) {
  const item = listResearchMethodItems().find((entry) => entry.id === methodId)
  return item ? sectionsForMethodItem(item, styleTemplates) : []
}

export function enrichResearchMethodNav(groups, styleTemplates = []) {
  return groups.map((group) => ({
    ...group,
    items: group.items.map((item) => ({
      ...item,
      sections: sectionsForMethodItem(item, styleTemplates),
    })),
  }))
}