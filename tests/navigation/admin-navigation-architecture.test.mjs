import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  ADMIN_CONSOLE_ITEMS,
  ADMIN_LEGACY_REDIRECTS,
  ADMIN_NAV_CHILD_ITEMS,
  ADMIN_NAV_GROUPS,
  getWorkspaceHubProps,
  isActiveAdminPath,
  listOperationsDirectory,
  listWorkspaceChildren,
  resolveAdminTrail,
} from '../../lib/admin/adminRoutes.js'

test('admin navigation exposes eight focused workspaces without duplicate dashboard entries', () => {
  assert.deepEqual(
    ADMIN_CONSOLE_ITEMS.map((item) => item.label),
    ['站点手册', '内容生产', '内容分发', '内容运营', '内容消费', '自动化中心', '站点维护', '个人空间']
  )
  assert.equal(new Set(ADMIN_CONSOLE_ITEMS.map((item) => item.href)).size, ADMIN_CONSOLE_ITEMS.length)
})

test('admin trails retain workspace context for deep routes', () => {
  assert.deepEqual(resolveAdminTrail('/admin/articles').map((item) => item.label), ['内容生产', '内容管理'])
  assert.deepEqual(resolveAdminTrail('/admin/articles/new').map((item) => item.label), ['内容生产', '内容管理'])
  assert.deepEqual(resolveAdminTrail('/admin/articles/research-import').map((item) => item.label), ['内容生产', '审批调研'])
  assert.deepEqual(resolveAdminTrail('/admin/a-share-research').map((item) => item.label), ['自动化中心', 'A 股研究'])
  assert.deepEqual(resolveAdminTrail('/admin/books/research-methods').map((item) => item.label), ['站点手册', '写作方法论'])
  assert.deepEqual(resolveAdminTrail('/admin/books/branch-rules').map((item) => item.label), ['站点手册', '分支规范'])
  assert.deepEqual(resolveAdminTrail('/admin/books/design').map((item) => item.label), ['站点手册', 'UI 设计'])
  assert.deepEqual(resolveAdminTrail('/admin/books/security-standards').map((item) => item.label), ['站点手册', '安全规范'])
  assert.deepEqual(resolveAdminTrail('/admin/books/architecture').map((item) => item.label), ['站点手册', '站点架构'])
  assert.deepEqual(resolveAdminTrail('/admin/books/memory').map((item) => item.label), ['站点手册', '站点记忆'])
  assert.deepEqual(resolveAdminTrail('/admin/content-taxonomy').map((item) => item.label), ['内容运营', '分类管理'])
  assert.deepEqual(resolveAdminTrail('/admin/content-weekly').map((item) => item.label), ['内容运营', '数据统计'])
  assert.deepEqual(resolveAdminTrail('/admin/db').map((item) => item.label), ['站点维护', '数据库管理'])
  assert.deepEqual(resolveAdminTrail('/admin/r2').map((item) => item.label), ['站点维护', '对象存储'])
  assert.deepEqual(resolveAdminTrail('/admin/supabase').map((item) => item.label), ['站点维护', 'Supabase'])
  assert.deepEqual(resolveAdminTrail('/admin/ops').map((item) => item.label), ['自动化中心', '东尼任务池'])
  assert.deepEqual(resolveAdminTrail('/admin/article-distribution').map((item) => item.label), ['自动化中心', '内容分发'])
  assert.deepEqual(resolveAdminTrail('/admin/engagement-bots').map((item) => item.label), ['自动化中心', '站内互动'])
  assert.deepEqual(resolveAdminTrail('/admin/operation-tasks').map((item) => item.label), ['自动化中心', '运营任务'])
  assert.deepEqual(resolveAdminTrail('/admin/community-actions').map((item) => item.label), ['内容消费', '社区动作'])
  assert.deepEqual(resolveAdminTrail('/admin/morning-greeting').map((item) => item.label), ['内容消费', '社区动作'])
  assert.deepEqual(resolveAdminTrail('/admin/x-replies').map((item) => item.label), ['内容消费', '社区动作'])
  assert.deepEqual(resolveAdminTrail('/admin/rss-feeds').map((item) => item.label), ['内容消费', '外部订阅'])
  assert.deepEqual(resolveAdminTrail('/admin/points').map((item) => item.label), ['内容运营', '燃币与权益'])
  assert.deepEqual(resolveAdminTrail('/admin/pay').map((item) => item.label), ['内容运营', '支付与交付'])
  assert.deepEqual(resolveAdminTrail('/admin/business/status').map((item) => item.label), ['内容运营', '业务现状'])
  assert.deepEqual(resolveAdminTrail('/admin/access/grants').map((item) => item.label), ['内容运营', '授权管理'])
  assert.deepEqual(resolveAdminTrail('/admin/security-self-check').map((item) => item.label), ['站点维护', '安全自查'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health').map((item) => item.label), ['站点维护', '异常监控'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=mac-guard').map((item) => item.label), ['站点维护', 'Mac 守护'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=probe').map((item) => item.label), ['站点维护', '可用性探测'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=incidents').map((item) => item.label), ['站点维护', '故障公告'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=usage').map((item) => item.label), ['站点维护', '用量监控'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=audit').map((item) => item.label), ['站点维护', '站点体检'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=unknown').map((item) => item.label), ['站点维护', '异常监控'])
  assert.deepEqual(resolveAdminTrail('/admin/autopilot-scans').map((item) => item.label), ['站点维护', '巡检看板'])
  assert.deepEqual(resolveAdminTrail('/admin/settings').map((item) => item.label), ['站点维护', '配置中心'])
  assert.deepEqual(resolveAdminTrail('/admin/seo').map((item) => item.label), ['内容分发', 'SEO / GEO 管理'])
  assert.deepEqual(resolveAdminTrail('/admin/short-links').map((item) => item.label), ['内容分发', '短链管理'])
  assert.deepEqual(resolveAdminTrail('/admin/wallpapers').map((item) => item.label), ['个人空间', '壁纸资源'])
  assert.deepEqual(resolveAdminTrail('/admin/patents').map((item) => item.label), ['个人空间', '专利管理'])
  assert.deepEqual(resolveAdminTrail('/admin/archives').map((item) => item.label), ['内容运营', '存档管理'])
  assert.deepEqual(resolveAdminTrail('/admin/personal-profile').map((item) => item.label), ['个人空间', '个人画像'])
  assert.deepEqual(resolveAdminTrail('/admin/contract-renewal').map((item) => item.label), ['个人空间', '工作汇报'])
  assert.deepEqual(resolveAdminTrail('/admin/contract-renewal/payroll').map((item) => item.label), ['个人空间', '薪资走势'])
  assert.deepEqual(resolveAdminTrail('/admin/personal/protal-resources').map((item) => item.label), ['个人空间', '门户资料'])
  assert.deepEqual(resolveAdminTrail('/admin/tony-scrape').map((item) => item.label), ['自动化中心', '东尼抓取'])
  assert.deepEqual(resolveAdminTrail('/admin/private-data/documents').map((item) => item.label), ['个人空间'])
  assert.deepEqual(resolveAdminTrail('/admin/self-regulation').map((item) => item.label), ['个人空间'])
  assert.deepEqual(resolveAdminTrail('/admin/person-strawberry').map((item) => item.label), ['个人空间'])
  assert.deepEqual(resolveAdminTrail('/admin/nsfw').map((item) => item.label), ['个人空间', '私密媒体'])
  assert.deepEqual(resolveAdminTrail('/admin/bookmark-nav').map((item) => item.label), ['个人空间', '书签导航'])
  assert.deepEqual(resolveAdminTrail('/admin/domains').map((item) => item.label), ['个人空间', '域名管理'])
  assert.deepEqual(resolveAdminTrail('/admin/personal').map((item) => item.label), ['个人空间'])
})

test('personal directory links match the sidebar, icons and active trails', () => {
  const personal = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/personal')
  const hub = getWorkspaceHubProps(personal.href)
  assert.deepEqual(hub.sections.map(s => [s.id, ...s.items.map(item => item.title)]), [
    ['profile', '个人画像', '信息金库', '软贴空间'],
    ['work', '工作汇报', '薪资走势', '门户资料', '专利管理'],
    ['private-assets', '交易分析', '域名管理', '模型订阅'],
    ['library', '书签导航', '私密媒体', '壁纸资源'],
  ])
  const children = hub.sections.flatMap(section => section.items)
  assert.equal(new Set(children.map(item => item.href)).size, 13)
  for (const item of children) {
    assert.equal(Array.from(item.title).length, 4)
    assert.ok(item.description && item.icon)
    assert.deepEqual(resolveAdminTrail(item.href).map(entry => entry.label), [personal.label, item.title])
    assert.equal(resolveAdminTrail(item.href).at(-1).icon, item.icon)
  }
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/life'], '/admin/personal')
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/private-data'], '/admin/personal')
})

test('engineering workspace groups each tool by responsibility without repeated section titles', () => {
  const projects = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/projects')
  const titles = projects.sections.flatMap((section) => section.items.map((item) => item.label))

  assert.deepEqual(titles, ['开发发布', '二级站点', '配置中心', '数据库管理', '对象存储', 'Supabase', '异常监控', '可用性探测', 'Mac 守护', '故障公告', '用量监控', '站点体检', '巡检看板', '安全自查', '逆向测试'])
  assert.deepEqual(projects.sections.map((section) => section.label), ['开发与配置', '数据存储', '现场运行', '检查与验证'])
  assert.deepEqual(
    projects.sections.filter((section) => section.items.length < 2).map((section) => section.label),
    [],
  )
  assert.equal(new Set(projects.sections.flatMap((section) => section.items.map((item) => item.href))).size, titles.length)
  assert.ok(projects.sections.every((section) => !section.items.some((item) => item.label === section.label)))
  assert.equal(
    projects.sections.find((section) => section.id === 'runtime').items.some((item) => item.href === '/admin/subsites'),
    false,
  )
})

test('operations directory separates live tools from review records', () => {
  const groups = listOperationsDirectory()

  assert.deepEqual(groups.map((group) => group.label), ['现场运行', '检查记录'])
  assert.deepEqual(groups[0].items.map((item) => item.label), ['异常监控', '可用性探测', 'Mac 守护', '故障公告', '用量监控'])
  assert.deepEqual(groups[1].items.map((item) => item.label), ['站点体检', '巡检看板', '安全自查'])
  assert.equal(groups.flatMap((group) => group.items).some((item) => item.href === '/admin/subsites'), false)
})

test('previously hidden admin routes have explicit child entries', () => {
  const hrefs = new Set(ADMIN_NAV_CHILD_ITEMS.map((item) => item.matchPath || item.href))
  for (const href of ['/admin/wallpapers', '/admin/personal-profile', '/admin/contract-renewal', '/admin/patents']) {
    assert.ok(hrefs.has(href), `${href} should be present in the admin navigation registry`)
  }
  assert.equal(hrefs.has('/admin/research-style'), false)
  assert.doesNotMatch(
    JSON.stringify(ADMIN_NAV_CHILD_ITEMS.map((item) => item.label)),
    /调研风格/
  )
})

test('merged admin tools redirect in middleware without dedicated edge pages', async () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(ADMIN_LEGACY_REDIRECTS).filter(([path]) => path.startsWith('/admin/'))),
    {
      '/admin/ai-workspace': '/admin/projects',
      '/admin/books/annual-review': '/changelog',
      '/admin/data': '/admin/operations',
      '/admin/access': '/admin/operations',
      '/admin/private-data': '/admin/personal',
      '/admin/life': '/admin/personal',
      '/admin/content-index': '/admin/articles',
      '/admin/model-dispatch': '/admin/planning?tab=dispatch',
      '/admin/person-strawberry': '/admin/soft-sticker?tab=strawberry',
      '/admin/self-regulation': '/admin/soft-sticker?tab=self-regulation',
      '/admin/long-compass': '/admin/soft-sticker?tab=notion',
      '/admin/system': '/admin/projects',
      '/admin/task-pool': '/admin/planning',
      '/admin/portfolio': '/admin/planning?tab=portfolio',
      '/admin/integrations': '/admin/settings?tab=integrations',
      '/admin/deepseek-tasks': '/admin/settings?tab=models',
      '/admin/site-status': '/admin/site-health?tab=incidents',
      '/admin/blogger-eye': '/admin/site-health?tab=probe',
      '/admin/logs': '/admin/ops?tab=runs',
      '/admin/quotes': '/admin/archives',
      '/admin/community-actions/monitor': '/admin/community-actions?tab=extension',
      '/admin/community-actions/x-monitor': '/admin/community-actions?tab=extension',
      '/admin/research-methods': '/admin/books/research-methods',
      '/admin/research-style': '/admin/books/research-methods?method=styles',
      '/admin/branch-rules': '/admin/books/branch-rules',
      '/admin/design': '/admin/books/design',
      '/admin/cloudflare-personal-site-map': '/admin/books/architecture',
      '/admin/context-memory': '/admin/books/memory',
      '/admin/private-data/documents': '/admin/contract-renewal',
      '/admin/share': '/admin/contract-renewal',
    }
  )
  const middlewareSource = await readFile(new URL('../../middleware.js', import.meta.url), 'utf8')
  assert.match(middlewareSource, /legacyAdminTarget\.split\('\?'\)/)
  assert.match(middlewareSource, /request\.nextUrl\.searchParams\.forEach/)
  assert.match(middlewareSource, /mergedSearch\.set\(key, value\)/)
  assert.match(middlewareSource, /pathname === '\/admin\/articles' && request\.nextUrl\.searchParams\.get\('panel'\) === 'import'/)
  assert.match(middlewareSource, /url\.pathname = '\/admin\/articles\/research-import'/)
})

test('sidebar expands only the active workspace and restores the current item into view', async () => {
  const source = await readFile(
    new URL('../../app/(admin)/components/AdminSidebar.jsx', import.meta.url),
    'utf8'
  )
  assert.match(source, /!collapsed && active && sections\.length/)
  assert.match(source, /scrollIntoView\(\{ block: 'nearest' \}\)/)
  assert.match(source, /resolveAdminTrail\(pathname, search\)/)
  assert.match(source, /child === activeChild/)
  assert.match(source, /sections\.length > 1/)
  assert.doesNotMatch(source, /expandableSectionIds/)
  assert.doesNotMatch(source, /openSections/)
  assert.doesNotMatch(source, /sidebar !== false/)
})

test('every workspace child path keeps its parent workspace expanded', () => {
  const workspaces = ADMIN_NAV_GROUPS.find((group) => group.id === 'workspaces')?.items || []
  for (const workspace of workspaces) {
    for (const child of listWorkspaceChildren(workspace)) {
      assert.equal(
        resolveAdminTrail(...child.href.split('?'))[0],
        workspace,
        `${child.href} should activate ${workspace.href}`,
      )
    }
  }
})

test('handbook workspace groups writing, branch, design and site books', () => {
  const books = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/books')
  const hub = getWorkspaceHubProps('/admin/books')

  assert.deepEqual(
    listWorkspaceChildren(books).map((item) => item.href),
    [
      '/admin/books/research-methods',
      '/admin/books/branch-rules',
      '/admin/books/design',
      '/admin/books/security-standards',
      '/admin/books/architecture',
      '/admin/books/memory',
    ],
  )
  assert.deepEqual(books.sections.map((section) => section.label), ['现行规则', '站点认知'])
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    books.sections.map((section) => [section.label, section.items.map((item) => item.label)]),
  )
})

test('content workspace hub and sidebar share the same grouped entries', () => {
  const content = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/content')
  const hub = getWorkspaceHubProps('/admin/content')

  assert.deepEqual(
    listWorkspaceChildren(content).map((item) => item.label),
    ['内容管理', '审批调研']
  )
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    content.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
  assert.ok(listWorkspaceChildren(content).every((item) => item.sidebar !== false))
})

test('consumption workspace holds external ingest and outbound platform interaction', () => {
  const consumption = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/consumption')
  const hub = getWorkspaceHubProps('/admin/consumption')

  assert.deepEqual(
    listWorkspaceChildren(consumption).map((item) => item.label),
    ['外部订阅', '社区动作']
  )
  assert.deepEqual(consumption.sections.map((section) => section.label), ['外部内容', '平台互动'])
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    consumption.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
})

test('distribution workspace holds the task desk and outbound channels', () => {
  const distribution = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/distribution')
  const hub = getWorkspaceHubProps('/admin/distribution')

  assert.deepEqual(
    listWorkspaceChildren(distribution).map((item) => item.label),
    ['SEO / GEO 管理', '短链管理']
  )
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    distribution.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
})

test('operations workspace groups users, data, governance and business', async () => {
  const operations = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/operations')
  const hub = getWorkspaceHubProps('/admin/operations')
  const source = await readFile(new URL('../../app/(admin)/admin/operations/page.jsx', import.meta.url), 'utf8')
  const oldSiteHealth = await readFile(new URL('../../app/(admin)/admin/site-health/page.jsx', import.meta.url), 'utf8')

  assert.match(source, /getWorkspaceHubProps\('\/admin\/operations'\)/)
  assert.deepEqual(
    listWorkspaceChildren(operations).map((item) => item.label),
    ['账号与身份', '授权管理', '燃币与权益', '签到礼物', '菜单可见性', '数据统计', '业务现状', '转化漏斗', '经营研判', '支付与交付', '分类管理', '推荐管理', '节日横幅', '存档管理', '内容下架']
  )
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    operations.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
  assert.match(oldSiteHealth, /params\?\.tab === 'data'\) redirect\('\/admin\/db'\)/)
})

test('storage pages only highlight the maintenance workspace', () => {
  for (const path of ['/admin/db', '/admin/r2', '/admin/supabase']) {
    const active = ADMIN_CONSOLE_ITEMS.filter(item => isActiveAdminPath(path, item.href, item.activePaths))
    assert.deepEqual(active.map(item => item.href), ['/admin/projects'])
  }
})

test('maintenance hub stays on site operations', async () => {
  const maintenance = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/projects')
  const hub = getWorkspaceHubProps('/admin/projects')
  const source = await readFile(
    new URL('../../app/(admin)/admin/projects/page.jsx', import.meta.url),
    'utf8'
  )

  assert.match(source, /ProjectWorkspace/)
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    maintenance.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
  assert.equal(maintenance.sections.some((section) => section.id === 'schedule'), false)
  assert.equal(maintenance.sections.some((section) => section.id === 'vaults'), false)
})

test('personal workspace holds private data away from site operations', async () => {
  const personal = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/personal')
  const hub = getWorkspaceHubProps('/admin/personal')
  const source = await readFile(
    new URL('../../app/(admin)/admin/personal/page.jsx', import.meta.url),
    'utf8'
  )
  const workspace = await readFile(
    new URL('../../app/(admin)/admin/private-data/PrivateDataWorkspace.jsx', import.meta.url),
    'utf8'
  )

  assert.match(source, /PrivateDataWorkspace/)
  assert.match(workspace, /getWorkspaceHubProps\('\/admin\/personal'\)/)
  assert.deepEqual(personal.sections.map((section) => section.label), ['个人档案', '工作资料', '资产管理', '资源收藏'])
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    personal.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
  assert.deepEqual(
    listWorkspaceChildren(personal).map(item => item.href),
    hub.sections.flatMap(section => section.items.map(item => item.href))
  )
})

test('automation groups task desks and preserves shared pages and tab filters', () => {
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/automation'], undefined)
  const hub = getWorkspaceHubProps('/admin/automation')
  assert.deepEqual(hub.sections.map(({ title, items }) => [title, ...items.map(item => item.title)]), [
    ['任务总览', '东尼任务池'],
    ['自动采集', '东尼抓取'],
    ['自动创作', 'A 股研究', '加密资产研究', '每日生文', '前端周刊'],
    ['自动分发', '内容分发', 'X 自动发布'],
    ['自动运营', '运营任务', '站内互动'],
  ])
  for (const [url, parent, child] of [
    ['/admin/planning?tab=todo', '自动化中心', '东尼任务池'],
    ['/admin/daily-writing', '自动化中心', '每日生文'],
    ['/admin/frontend-weekly', '自动化中心', '前端周刊'],
    ['/admin/ops?tab=calls&provider=deepseek', '自动化中心', '东尼任务池'],
    ['/admin/ops?tab=runs&task=frontend-weekly-sync', '自动化中心', '东尼任务池'],
    ['/admin/ops?task=frontend-weekly-sync', '自动化中心', '东尼任务池'],
    ['/admin/ops?task=frontend-weekly-medium-translate', '自动化中心', '东尼任务池'],
    ['/admin/ops?task=grokbot-daily-writing', '自动化中心', '东尼任务池'],
    ['/admin/ops?task=other', '自动化中心', '东尼任务池'],
    ['/admin/community-actions?tab=cloud&panel=x-publish', '自动化中心', 'X 自动发布'],
    ['/admin/article-distribution?contentKey=abc', '自动化中心', '内容分发'],
    ['/admin/books/research-methods?method=styles', '站点手册', '写作方法论'],
  ]) {
    assert.deepEqual(resolveAdminTrail(...url.split('?')).map(item => item.label), [parent, child], url)
  }
})
