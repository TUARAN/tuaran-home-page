export const MEMO_INDEX_KEY = 'briefing/memos/index.json'

export const MEMO_CATEGORIES = Object.freeze([
  { id: 'address', label: '住址与保险' },
  { id: 'people', label: '人员' },
  { id: 'notes', label: '纪要' },
  { id: 'briefing', label: '述职' },
  { id: 'review', label: '考核升岗' },
  { id: 'risk', label: '风险' },
  { id: 'purchase', label: '采购' },
  { id: 'study', label: '学习资料' },
  { id: 'policy', label: '制度' },
  { id: 'progress', label: '进度经营' },
  { id: 'ip', label: '专利奖项' },
  { id: 'index', label: '索引' },
  { id: 'memo', label: '备忘' },
])

const CATEGORY_RULES = Object.freeze([
  ['住址与保险', /住址|健康保险/],
  ['人员', /花名册|入职员工|新员工|部门分组|干系人|人员调整|组织结构|领导调整|领导人|中央委员会|专家|评委/],
  ['纪要', /会议纪要|实录/],
  ['述职', /述职/],
  ['考核升岗', /升岗|轮岗|调薪|绩效|考核|评分|-A/],
  ['风险', /风险/],
  ['采购', /采购|甄选|招募/],
  ['学习资料', /pmp|大模型|认知|苏轼|诗词|运营商新闻|解析能力/i],
  ['制度', /政策|规范|流程|能力库/],
  ['进度经营', /进度|备忘|台账|OKR|收入/],
  ['专利奖项', /专利|软著|软考|奖|荣誉|科创|革新|年金|专项|资质|授权/],
  ['索引', /导航/],
])

const ID_PATTERN = /^memo_[a-f0-9]{12}$/

export function memoCategory(title) {
  const name = String(title || '')
  for (const [label, pattern] of CATEGORY_RULES) {
    if (pattern.test(name)) return label
  }
  return '备忘'
}

export function isMemoId(id) {
  return ID_PATTERN.test(String(id || ''))
}

export function memoPreviewKey(id) {
  return `briefing/memos/${id}/preview.json`
}

export function memoSourceKey(id) {
  return `briefing/memos/${id}/source.xlsx`
}

export async function readMemoIndex(bucket) {
  const object = await bucket.get(MEMO_INDEX_KEY)
  if (!object) return []
  const data = await object.json()
  return Array.isArray(data?.items) ? data.items : []
}

export async function readMemoPreview(bucket, id) {
  if (!isMemoId(id)) return null
  const object = await bucket.get(memoPreviewKey(id))
  if (!object) return null
  return object.json()
}

export async function readMemoFile(bucket, id) {
  if (!isMemoId(id)) return null
  const object = await bucket.get(memoSourceKey(id))
  if (!object) return null
  const items = await readMemoIndex(bucket)
  const item = items.find((entry) => entry.id === id)
  return {
    body: object.body,
    size: object.size,
    fileName: item?.fileName || `${id}.xlsx`,
  }
}
