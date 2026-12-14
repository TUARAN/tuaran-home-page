export const BRIEFING_NAV = Object.freeze([
  {
    id: 'innovation',
    label: '科创',
    sections: [
      { id: 'innovation-policy', label: '科创工作总结' },
      { id: 'awards', label: '奖项申报' },
      { id: 'ip', label: '知识产权申报' },
      { id: 'honors', label: '荣誉档案' },
      { id: 'ip-archive', label: '知识产权档案' },
    ],
  },
  {
    id: 'process',
    label: '流程',
    sections: [
      { id: 'process-summary', label: '流程工作总结' },
      { id: 'rules', label: '管理办法' },
      { id: 'delivery', label: '实施' },
    ],
  },
  {
    id: 'party',
    label: '党团',
    sections: [
      { id: 'org', label: '组织' },
      { id: 'news', label: '新闻' },
    ],
  },
  {
    id: 'hr',
    label: '人力',
    sections: [
      { id: 'okr', label: 'OKR' },
      { id: 'promotion', label: '升岗' },
      { id: 'roster', label: '花名册' },
    ],
  },
  {
    id: 'other',
    label: '总结及其他',
    sections: [
      { id: 'study', label: '学习' },
      { id: 'personal', label: '保险与备忘' },
    ],
  },
  {
    id: 'writing',
    label: '私记',
    sections: [
      { id: 'writing', label: '私记' },
    ],
  },
  {
    id: 'briefing',
    label: '述职材料',
    sections: [
      { id: 'renewal', label: '续签答辩' },
      { id: 'period', label: '季度与年度' },
      { id: 'weekly', label: '周报' },
      { id: 'speech', label: '述职' },
      { id: 'salary', label: '调薪' },
    ],
  },
])

const SECTION_BY_ID = new Map(
  BRIEFING_NAV.flatMap((group) => group.sections.map((section) => [
    section.id,
    {
      groupId: group.id,
      group: group.label,
      sectionId: section.id,
      section: section.label,
    },
  ])),
)

function lookup(sectionId) {
  const found = SECTION_BY_ID.get(sectionId)
  if (!found) throw new Error(`unknown briefing section ${sectionId}`)
  return found
}

// 《导航》表本身就是这份目录：A 列是分组，B 列是小节，D 列是文件。
// 表不作为材料展示。表里没有点名的文件沿用小节，并在下面标明。
const TITLE_SECTION = Object.freeze({
  科创政策: 'innovation-policy',
  '24年公司颁奖': 'awards',
  '24科室所报奖': 'awards',
  '24公司申报奖项': 'awards',
  '24年公司科创布局': 'awards',
  '24年奖项申报': 'awards',
  '23年奖项申报': 'awards',
  '24重大专项名单': 'awards',
  '25年报奖': 'awards',
  // 《导航》把「公司政策」写在科创 / 奖项申报下面，不放进流程。
  公司政策: 'awards',
  '24通过评审专利': 'ip',
  '24优质专利': 'ip',
  '24官方授权专利': 'ip',
  '24年写专利': 'ip',
  '23年专利统计': 'ip',
  软著统计: 'ip',
  '部门统计专利-备份20240814': 'ip-archive',
  '部门统计软著-备份20240814': 'ip-archive',
  '部门统计软考-备份20240814': 'ip-archive',
  '部门荣誉档案-备份20250114': 'honors',
  甄选招募: 'rules',
  流程说明: 'rules',
  '采购评审（更新）': 'rules',
  考核问题: 'delivery',
  阅信考核: 'delivery',
  阅信解析能力授权: 'delivery',
  '能力库（更新）': 'delivery',
  技术规范: 'delivery',
  资质证书: 'delivery',
  台账备份: 'delivery',
  进度v1: 'delivery',
  进度v2: 'delivery',
  '进度V3-R1': 'delivery',
  风险登记册: 'delivery',
  '集成评分模板（更新）': 'delivery',
  组织结构: 'org',
  历届中央委员会: 'org',
  历届领导人: 'org',
  运营商新闻: 'news',
  收入OKR: 'okr',
  OKR: 'okr',
  融通专家: 'okr',
  融合新员工: 'okr',
  融合新员工24: 'okr',
  会议纪要: 'okr',
  BC收入备份: 'okr',
  '24升岗': 'promotion',
  '23升岗': 'promotion',
  '23升岗自评': 'promotion',
  '22升岗': 'promotion',
  '25轮岗': 'promotion',
  '24在岗技术革新': 'roster',
  '24卓越年金': 'roster',
  '24年度-A': 'roster',
  '24Q1-A': 'roster',
  '24Q2-A': 'roster',
  '24Q3-A': 'roster',
  '24Q4-A': 'roster',
  '24特别调薪': 'roster',
  '2408公司人员调整': 'roster',
  '23年绩效前50%': 'roster',
  '20230531融合花名册': 'roster',
  防疫住址: 'roster',
  '20210809融合花名册（含学校）': 'roster',
  刚入职部门分组情况: 'roster',
  '2020年9月入职员工名单': 'roster',
  干系人登记册: 'roster',
  领导调整: 'roster',
  融通评委库: 'roster',
  图解大模型: 'study',
  pmp学习: 'study',
  pmp考试: 'study',
  苏轼: 'study',
  诗词巅峰: 'study',
  认知: 'study',
  健康保险: 'personal',
  佳佳发气实录: 'personal',
  更早备忘: 'personal',
  '24年述职': 'speech',
})

const TITLE_RULES = Object.freeze([
  [/年中总结|年度总结|季度述职|季度总结|绩效计划/, 'period'],
  [/调薪|奖金信息|年度奖金/, 'salary'],
  [/实施方案/, 'delivery'],
  [/培训笔记/, 'study'],
])

const LANE_SECTION = Object.freeze({
  续签答辩: 'renewal',
  季度与年度: 'period',
  周报: 'weekly',
  述职: 'speech',
  调薪: 'salary',
  备忘: 'personal',
})

const CATALOG_TITLE = '导航'

export function isBriefingCatalogTitle(title) {
  return String(title || '').trim() === CATALOG_TITLE
}

const GENERIC_RULES = Object.freeze([
  [/科创政策/, 'innovation-policy'],
  [/专利|软著|软考/, 'ip'],
  [/荣誉/, 'honors'],
  [/奖项|报奖|专项|科创/, 'awards'],
  [/甄选|招募|采购|流程/, 'rules'],
  [/风险|台账|进度|考核|评分|能力库|规范|资质|解析能力/, 'delivery'],
  [/中央委员会|领导人|组织结构/, 'org'],
  [/新闻/, 'news'],
  [/OKR|会议纪要/, 'okr'],
  [/升岗|轮岗/, 'promotion'],
  [/花名册|入职|新员工|部门分组|人员调整|绩效|年金|革新|干系人|评委|专家|住址/, 'roster'],
  [/pmp|大模型|认知|苏轼|诗词|培训/i, 'study'],
  [/保险|备忘|实录/, 'personal'],
  [/述职/, 'speech'],
])

export function placeBriefing({ title, lane, kind } = {}) {
  if (kind === 'note' || kind === 'shared') return lookup('writing')
  const name = String(title || '').trim()
  if (isBriefingCatalogTitle(name)) return null
  if (TITLE_SECTION[name]) return lookup(TITLE_SECTION[name])
  const specific = TITLE_RULES.find(([pattern]) => pattern.test(name))
  if (specific) return lookup(specific[1])
  if (lane && LANE_SECTION[lane]) return lookup(LANE_SECTION[lane])
  const generic = GENERIC_RULES.find(([pattern]) => pattern.test(name))
  if (generic) return lookup(generic[1])
  return lookup('personal')
}

export const BRIEFING_MEMO_TITLES = Object.freeze(Object.keys(TITLE_SECTION))
