import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { getWorkspaceHubProps } from '../../lib/admin/adminRoutes.js'
import { PROTAL_TASK, TONY_SCRAPE_TASKS } from '../../lib/admin/tonyScrapeTasks.js'
import { PROTAL_CATALOG_URL, PROTAL_GUIDES, protalSections } from '../../lib/admin/protalResources.js'
import { SECURITY_STANDARDS } from '../../lib/admin/securityStandards.js'

const groupLinks = (sections, title) => sections.find((group) => group.title === title)?.links ?? []
const read = (path) => readFile(new URL('../../' + path, import.meta.url), 'utf8')

test('one Protal capture links to the named personal directory without changing the payroll capture', () => {
  assert.equal(PROTAL_TASK.title, 'Protal资源抓取')
  assert.equal(PROTAL_TASK.boardHref, '/admin/personal/protal-resources')
  assert.equal(PROTAL_TASK.archive, '业务资料整理-20261222-1446')
  assert.equal(PROTAL_TASK.resultLabel, '879 条索引')
  assert.equal(TONY_SCRAPE_TASKS.filter((row) => row.id === PROTAL_TASK.id).length, 1)
  assert.ok(TONY_SCRAPE_TASKS.some((row) => row.id === '2026-12-10-ihr-payroll' && row.captures === 47))
  const entries = getWorkspaceHubProps('/admin/personal').sections.flatMap((section) => section.items)
  assert.deepEqual(entries.filter((e) => e.href === PROTAL_TASK.boardHref).map((e) => e.title), ['门户资料'])
  assert.deepEqual(PROTAL_GUIDES.map(([, file]) => file), [
    '09 制度目录.csv', '01 操作手册附件.csv', '05 应用中心.csv', '08 软件包状态.csv', '11 包内文件.csv',
  ])
  assert.doesNotMatch(JSON.stringify([PROTAL_TASK, PROTAL_GUIDES]), /\/Users\/|\/home\/|smb:|https?:|SAML|密码/i)
})

test('catalog projects only matching published articles and respects maintenance, encryption and origin', () => {
  const group = { title: '集团观察', href: '/articles/research/companies/china-mobile', date: '2026-12-16' }
  const sections = protalSections([
    group, group, null,
    { title: '新文章', summary: 'CMCC 业务', href: '/articles/新文章', body: 'private field' },
    { title: '接入方式', href: '/articles/research/topics/enterprise-sms-ip-messaging-code-numbers' },
    { title: '行业分析', href: '/ai-agent-communications-industry-report' },
    { title: '中国移动草稿', href: '/articles/draft', status: 'draft' },
    { title: '中国移动私密资料', href: '/articles/secret', encrypted: true },
    { title: '中国移动维护中', href: '/articles/hidden' },
    { title: '无关', href: '/articles/other' },
    ...['/api/china-mobile', '/admin/china-mobile', '/unexpected/china-mobile', 'https://example.org/china-mobile',
      '//example.org/china-mobile', '/articles/../china-mobile', '/articles/china-mobile?token=x', 'javascript:void(0)']
      .map((href) => ({ title: '中国移动', href })),
  ], (href) => ['/quiz', '/articles/hidden'].includes(href))
  assert.equal(PROTAL_CATALOG_URL, 'https://2aran.com/api/content?view=knowledge')
  assert.deepEqual(groupLinks(sections, '公司与组织'), [{ ...group, href: 'https://2aran.com' + group.href, access: '主站' }])
  assert.deepEqual(groupLinks(sections, '产品与平台').map((x) => x.title), ['新文章'])
  assert.equal(groupLinks(sections, '消息业务').length, 1)
  assert.equal(groupLinks(sections, '行业参考').length, 1)
  assert.equal(groupLinks(sections, '学习与工具').length, 2)
  assert.doesNotMatch(JSON.stringify(sections), /example\.org|private field|维护中|私密资料|草稿|javascript:|\?token=|无关/)
})

test('draft shortcuts never substitute for hidden or published items, or a failed catalog read', () => {
  const href = '/articles/research/people/zhang-dong'
  const draftLinks = groupLinks(protalSections([]), '后台查稿')
  assert.equal(draftLinks.length, 2)
  assert.ok(draftLinks.every((link) => link.href.startsWith('/admin/articles/research-import?path=research%2F')))
  const published = protalSections([{ title: '人物观察', href }])
  assert.equal(groupLinks(published, '人物')[0].href, 'https://2aran.com' + href)
  assert.doesNotMatch(JSON.stringify(groupLinks(published, '后台查稿')), /zhang-dong/)
  assert.doesNotMatch(JSON.stringify(protalSections([], (path) => path === href)), /zhang-dong/)
  assert.doesNotMatch(JSON.stringify(protalSections([{ href, title: '受限', encrypted: true }])), /zhang-dong|受限/)
  assert.equal(groupLinks(protalSections(null), '后台查稿').length, 0)
  assert.equal(groupLinks(protalSections(null), '工作资料').length, 3)
})

test('the directory links to the existing private standards and never copies their source URLs', () => {
  const standards = SECURITY_STANDARDS.filter((doc) => doc.group === 'cmcc')
  const links = groupLinks(protalSections([]), '企业规范')
  assert.equal(links.length, 4)
  assert.deepEqual(links.map((item) => item.href), standards.map((doc) => '/admin/books/security-standards#' + doc.id))
  assert.ok(links.every((link) => link.access === '站长后台' && !link.summary && !link.links))
})

test('owner-only Edge page keeps search local and is covered by the admin build verifier', async () => {
  const path = 'app/(admin)' + PROTAL_TASK.boardHref
  const page = await read(path + '/page.jsx')
  const directory = await read(path + '/ProtalDirectory.jsx')
  const verifier = await read('scripts/verify-admin-pages-build.cjs')
  assert.match(page, /个人文件夹 → \{PROTAL_TASK.title\}/)
  assert.match(page, /<AdminPageGate/)
  assert.match(page, /index: false, follow: false/)
  assert.match(page, /readMaintenanceMatcher\(\)/)
  assert.match(page, /credentials: 'omit'/)
  assert.match(page, /业务资料检索\.html/)
  assert.match(page, /href="\/admin\/tony-scrape"/)
  assert.match(page, /export const runtime = 'edge'/)
  assert.equal(verifier.split("'" + PROTAL_TASK.boardHref + "'").length, 3)
  assert.doesNotMatch(directory, /fetch\(|localStorage|dangerouslySetInnerHTML/)
  assert.match(directory, /rel="noreferrer"/)
})
