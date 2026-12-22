import { CANONICAL_HOST } from './adminRoutes.js'
import { SECURITY_STANDARDS } from './securityStandards.js'

// 只从当前可见目录取公开标题与链接。选题表用于补充正文相关、标题未写明归属的资料。
const groups = [
  ['公司与组织', '先看集团业务，再看专业公司和组织变化。', [
    'china-mobile', 'china-mobile-org', 'china-mobile-internet',
    'china-mobile-token-office-ai-restructuring', 'rank-comparison-soe-civil-ming',
  ]],
  ['人物', '按人物串联任职经历与业务背景。', ['cheng-wei-cmic', 'hong-xiaoqin', 'zhang-dong']],
  ['产品与平台', '查 MobileWork、OAS 和科研平台的定位与使用场景。', [
    'china-mobile-mobilework', 'china-mobile-oas-agent-platform', 'oas-sms-agent-platform-design',
    'lingji-word-brand-communication-research',
  ]],
  ['消息业务', '从通道、码号和 5G 消息查到具体接入实例。', [
    'enterprise-sms-ip-messaging-code-numbers', 'ip-messaging-rcs-standoff', 'workbuddy-sms-rcs-channel',
    'workbuddy-5g-sms-acp-current-session', 'workbuddy-sms-personal-agent', 'workbuddy-skillhub-sms',
  ]],
  ['行业参考', '用于对照合作伙伴、云通信平台和行业技术路线。', [
    'montnets', 'cloopen', 'cpaas-industry-evolution', 'agent-platforms-tencent-alibaba-carrier',
    'ai-agent-communications-industry-report', '6g-network-frontier-technologies',
  ]],
]

const manuscripts = [
  ['companies/2026-12-22-china-mobile-org', '集团组织架构与领导班子'],
  ['people/2026-12-22-zhang-dong', '张冬人物资料'],
]

export const PROTAL_CATALOG_URL = `https://${CANONICAL_HOST}/api/content?view=knowledge`

// null 表示公开目录暂不可用，不能据此推断收录情况。
export function protalSections(items = null, unavailable = () => false) {
  const sections = groups.map(([title, guide]) => ({ title, guide, links: [] }))
  const lookup = new Map(groups.flatMap(([, , slugs], i) => slugs.map((slug) => [slug, i])))
  const seen = new Set()
  const catalogPaths = new Set(items?.map((item) => item?.href))
  const publicLinks = (links) => links.filter(({ href }) => !unavailable(href))
  for (const entry of items ?? []) {
    const { href, title, date, summary, kind, encrypted, status } = entry || {}
    if (typeof title !== 'string' || !title.trim() || encrypted || (status && status !== 'published')) continue
    if (typeof href !== 'string') continue
    const article = /^\/articles\/(?:research\/[a-z-]+\/)?[a-z0-9\u4e00-\u9fff-]+$/.test(href)
    if (!article && href !== '/ai-agent-communications-industry-report') continue
    if (seen.has(href) || unavailable(href)) continue
    let group = lookup.get(href.split('/').pop())
    if (group === undefined) {
      if (!/中国移动|中移互联|移动通信集团|\b(?:CMCC|CMIC|MobileWork)\b/i.test([title, summary].join(' '))) continue
      group = kind === 'people' ? 1 : kind === 'companies' ? 0 : 2
    }
    seen.add(href)
    sections[group].links.push({ href, title, date: typeof date === 'string' ? date : '' })
  }

  sections.push({
    title: '学习与工具',
    guide: '题库含集团与互联网公司相关内容。待办助手仅链接到说明页，使用前注意其提交功能。',
    links: publicLinks([
      { href: '/quiz', title: '党建知识题库 · 集团与互联网公司' },
      { href: '/products/new-message-phone', title: '新消息手机 · 消息应用与硬件平台' },
      { href: '/resources/protal-todo-assistant', title: 'protal 待办处理助手说明' },
    ]),
  }, {
    title: '企业规范',
    guide: '仅站长可见。查阅标准时先确认版本状态和适用范围。',
    links: SECURITY_STANDARDS.filter((doc) => doc.group === 'cmcc').map((doc) => ({
      href: '/admin/books/security-standards#' + doc.id, title: doc.title, note: [doc.code, doc.status].filter(Boolean).join(' · '),
    })),
  }, {
    title: '工作资料',
    guide: '原有工作汇报和书签保留在各自的权限范围内。独立看板需要单独登录。',
    links: [
      { href: '/admin/contract-renewal', title: '工作汇报', note: '按年份或项目名称找材料' },
      { href: '/admin/bookmark-nav', title: '书签导航', note: '按标题、域名或文件夹搜索' },
      { href: 'https://oas-chatbot-dashboard.pages.dev/', title: 'OAS × Chatbot 对接看板', note: '对接与服务巡检' },
    ],
  }, {
    title: '后台查稿',
    guide: '以下稿件未在当前公开目录中匹配到。可在站长后台核对稿件和发布状态。',
    links: items === null ? [] : manuscripts.flatMap(([key, title]) => {
      const href = '/articles/research/' + key.replace(/\/\d{4}-\d{2}-\d{2}-/, '/')
      if (catalogPaths.has(href) || unavailable(href)) return []
      return [{ title, href: '/admin/articles/research-import?path=' + encodeURIComponent('research/' + key + '.md') }]
    }),
  })
  return sections.filter((section) => section.links.length > 0).map((section) => ({
    ...section,
    links: section.links.map((link) => {
      if (link.href.startsWith('/admin/')) return { ...link, access: '站长后台' }
      if (link.href.startsWith('https://')) return { ...link, access: '独立登录' }
      return { ...link, access: '主站', href: `https://${CANONICAL_HOST}${link.href}` }
    }),
  }))
}

export const PROTAL_GUIDES = [
  ['查制度和原件', '09 制度目录.csv', '按名称、文号或生效日期查 424 条制度。54 项已保存原包，离线检索时搜“有附件”。'],
  ['查办理步骤', '01 操作手册附件.csv', '按“合同 归档”等组合词查 31 份原件。02 流程目录列出 84 个流程名称。'],
  ['找应用和服务', '05 应用中心.csv', '从 118 个应用入口、146 张服务卡片定位业务。03 常见问题和 06 服务问答收录了 57 条答复。'],
  ['核对下载', '08 软件包状态.csv', '17 项中有 12 项共 14 个包已保存，3 项仅提供手机入口。WPS 和 MobileWork 受沙箱空间限制未取得。'],
  ['查包内文件', '11 包内文件.csv', '按文件名、表格标题查 105 份 PDF 和 18 份工作簿，再按 10 制度附件中的原包名称取件。'],
]
