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

test('admin navigation exposes seven focused workspaces without duplicate dashboard entries', () => {
  assert.deepEqual(
    ADMIN_CONSOLE_ITEMS.map((item) => item.label),
    ['手册', '内容', '数据', '自动化', '工程与运维', '用户与权限', '私密数据']
  )
  assert.equal(new Set(ADMIN_CONSOLE_ITEMS.map((item) => item.href)).size, ADMIN_CONSOLE_ITEMS.length)
})

test('admin trails retain workspace context for deep routes', () => {
  assert.deepEqual(resolveAdminTrail('/admin/articles').map((item) => item.label), ['内容', '内容管理'])
  assert.deepEqual(resolveAdminTrail('/admin/articles/new').map((item) => item.label), ['内容', '内容管理'])
  assert.deepEqual(resolveAdminTrail('/admin/articles/research-import').map((item) => item.label), ['内容', '审批调研'])
  assert.deepEqual(resolveAdminTrail('/admin/books/research-methods').map((item) => item.label), ['手册', '写作方法论'])
  assert.deepEqual(resolveAdminTrail('/admin/books/branch-rules').map((item) => item.label), ['手册', '分支规范'])
  assert.deepEqual(resolveAdminTrail('/admin/books/design').map((item) => item.label), ['手册', 'UI 设计'])
  assert.deepEqual(resolveAdminTrail('/admin/books/architecture').map((item) => item.label), ['手册', '站点架构'])
  assert.deepEqual(resolveAdminTrail('/admin/books/memory').map((item) => item.label), ['手册', '站点记忆'])
  assert.deepEqual(resolveAdminTrail('/admin/content-taxonomy').map((item) => item.label), ['内容', '分类管理'])
  assert.deepEqual(resolveAdminTrail('/admin/content-weekly').map((item) => item.label), ['数据', '数据统计'])
  assert.deepEqual(resolveAdminTrail('/admin/db').map((item) => item.label), ['数据', '数据库管理'])
  assert.deepEqual(resolveAdminTrail('/admin/ops').map((item) => item.label), ['自动化', '任务中心'])
  assert.deepEqual(resolveAdminTrail('/admin/article-distribution').map((item) => item.label), ['内容', '分发任务台'])
  assert.deepEqual(resolveAdminTrail('/admin/engagement-bots').map((item) => item.label), ['自动化', '站内互动'])
  assert.deepEqual(resolveAdminTrail('/admin/community-actions').map((item) => item.label), ['自动化', '社区动作'])
  assert.deepEqual(resolveAdminTrail('/admin/morning-greeting').map((item) => item.label), ['自动化', '社区动作'])
  assert.deepEqual(resolveAdminTrail('/admin/x-replies').map((item) => item.label), ['自动化', '社区动作'])
  assert.deepEqual(resolveAdminTrail('/admin/points').map((item) => item.label), ['用户与权限', '燃币与权益'])
  assert.deepEqual(resolveAdminTrail('/admin/pay').map((item) => item.label), ['用户与权限', '支付订单'])
  assert.deepEqual(resolveAdminTrail('/admin/access/grants').map((item) => item.label), ['用户与权限', '授权管理'])
  assert.deepEqual(resolveAdminTrail('/admin/security-self-check').map((item) => item.label), ['工程与运维', '安全自查'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health').map((item) => item.label), ['工程与运维', '异常监控'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=probe').map((item) => item.label), ['工程与运维', '可用性探测'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=incidents').map((item) => item.label), ['工程与运维', '故障公告'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=usage').map((item) => item.label), ['工程与运维', '用量监控'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=audit').map((item) => item.label), ['工程与运维', '站点体检'])
  assert.deepEqual(resolveAdminTrail('/admin/site-health', 'tab=unknown').map((item) => item.label), ['工程与运维', '异常监控'])
  assert.deepEqual(resolveAdminTrail('/admin/autopilot-scans').map((item) => item.label), ['工程与运维', '巡检看板'])
  assert.deepEqual(resolveAdminTrail('/admin/settings').map((item) => item.label), ['工程与运维', '配置中心'])
  assert.deepEqual(resolveAdminTrail('/admin/seo').map((item) => item.label), ['内容', 'SEO 管理'])
  assert.deepEqual(resolveAdminTrail('/admin/short-links').map((item) => item.label), ['内容', '短链管理'])
  assert.deepEqual(resolveAdminTrail('/admin/wallpapers').map((item) => item.label), ['私密数据', '壁纸资源'])
  assert.deepEqual(resolveAdminTrail('/admin/archives').map((item) => item.label), ['内容', '存档管理'])
  assert.deepEqual(resolveAdminTrail('/admin/personal-profile').map((item) => item.label), ['私密数据', '个人画像'])
  assert.deepEqual(resolveAdminTrail('/admin/contract-renewal').map((item) => item.label), ['私密数据', '续签述职'])
  assert.deepEqual(resolveAdminTrail('/admin/private-data/documents').map((item) => item.label), ['私密数据', '文档分享'])
  assert.deepEqual(resolveAdminTrail('/admin/self-regulation').map((item) => item.label), ['私密数据'])
  assert.deepEqual(resolveAdminTrail('/admin/person-strawberry').map((item) => item.label), ['私密数据'])
  assert.deepEqual(resolveAdminTrail('/admin/nsfw').map((item) => item.label), ['私密数据', '私密媒体'])
  assert.deepEqual(resolveAdminTrail('/admin/bookmark-nav').map((item) => item.label), ['私密数据', '书签导航'])
})

test('private data navigation titles use four Chinese characters', () => {
  const privateData = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/private-data')
  const titles = privateData.sections.flatMap((section) => section.items.map((item) => item.label))

  assert.deepEqual(titles, ['个人画像', '续签述职', '信息金库', '软贴空间', '交易分析', '私密媒体', '文档分享', '书签导航', '壁纸资源'])
  assert.ok(titles.every((title) => Array.from(title).length === 4))
  assert.equal(ADMIN_LEGACY_REDIRECTS['/admin/life'], '/admin/private-data')
})

test('engineering workspace groups each tool by responsibility without repeated section titles', () => {
  const projects = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/projects')
  const titles = projects.sections.flatMap((section) => section.items.map((item) => item.label))

  assert.deepEqual(titles, ['项目管理', '开发发布', '二级站点', '配置中心', '异常监控', '可用性探测', '故障公告', '用量监控', '站点体检', '巡检看板', '安全自查', '逆向测试'])
  assert.deepEqual(projects.sections.map((section) => section.label), ['规划与交付', '站点与配置', '现场运行', '检查与验证'])
  assert.ok(projects.sections.every((section) => section.items.length >= 2))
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
  assert.deepEqual(groups[0].items.map((item) => item.label), ['异常监控', '可用性探测', '故障公告', '用量监控'])
  assert.deepEqual(groups[1].items.map((item) => item.label), ['站点体检', '巡检看板', '安全自查'])
  assert.equal(groups.flatMap((group) => group.items).some((item) => item.href === '/admin/subsites'), false)
})

test('previously hidden admin routes have explicit child entries', () => {
  const hrefs = new Set(ADMIN_NAV_CHILD_ITEMS.map((item) => item.matchPath || item.href))
  for (const href of ['/admin/private-data/documents', '/admin/wallpapers', '/admin/personal-profile', '/admin/contract-renewal']) {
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
      '/admin/ai-workspace': '/admin/automation',
      '/admin/content-index': '/admin/articles',
      '/admin/model-dispatch': '/admin/planning?tab=dispatch',
      '/admin/person-strawberry': '/admin/soft-sticker?tab=strawberry',
      '/admin/self-regulation': '/admin/soft-sticker?tab=self-regulation',
      '/admin/long-compass': '/admin/soft-sticker?tab=notion',
      '/admin/system': '/admin/projects',
      '/admin/portfolio': '/admin/planning?tab=portfolio',
      '/admin/integrations': '/admin/settings?tab=integrations',
      '/admin/deepseek-tasks': '/admin/settings?tab=models',
      '/admin/site-status': '/admin/site-health?tab=incidents',
      '/admin/blogger-eye': '/admin/site-health?tab=probe',
      '/admin/logs': '/admin/ops?tab=runs',
      '/admin/quotes': '/admin/archives',
      '/admin/life': '/admin/private-data',
      '/admin/community-actions/monitor': '/admin/community-actions?tab=extension',
      '/admin/community-actions/x-monitor': '/admin/community-actions?tab=extension',
      '/admin/research-methods': '/admin/books/research-methods',
      '/admin/research-style': '/admin/books/research-methods?method=styles',
      '/admin/branch-rules': '/admin/books/branch-rules',
      '/admin/design': '/admin/books/design',
      '/admin/cloudflare-personal-site-map': '/admin/books/architecture',
      '/admin/context-memory': '/admin/books/memory',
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
  assert.match(source, /resolveActiveAdminChild\(pathname, search\)/)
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
        isActiveAdminPath(child.matchPath || child.href, workspace.href, workspace.activePaths),
        true,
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
    ['内容管理', '审批调研', '分类管理', '推荐管理', '节日横幅', '分发任务台', 'SEO 管理', '短链管理', 'RSS 与分发', '存档管理', '内容下架']
  )
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    content.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
  assert.ok(listWorkspaceChildren(content).every((item) => item.sidebar !== false))
})

test('data workspace groups statistics and database management', async () => {
  const data = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/data')
  assert.deepEqual(listWorkspaceChildren(data).map((item) => item.href), ['/admin/content-weekly', '/admin/db'])
  assert.deepEqual(getWorkspaceHubProps('/admin/data').sections.map((section) => section.title), ['数据分析', '数据存储'])
  const oldSiteHealth = await readFile(new URL('../../app/(admin)/admin/site-health/page.jsx', import.meta.url), 'utf8')
  assert.match(oldSiteHealth, /params\?\.tab === 'data'\) redirect\('\/admin\/db'\)/)
})

test('automation workspace hub and sidebar expose one task center plus focused pipelines', () => {
  const automation = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/automation')
  const hub = getWorkspaceHubProps('/admin/automation')

  assert.deepEqual(
    listWorkspaceChildren(automation).map((item) => item.label),
    ['任务中心', 'A 股研究自动化', '加密调研自动化', '社区动作', '站内互动']
  )
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    automation.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
  assert.deepEqual(
    hub.sections[0].items.map((item) => item.href),
    ['/admin/ops']
  )
})

test('access workspace hub and sidebar share the same grouped entries', async () => {
  const access = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/access')
  const hub = getWorkspaceHubProps('/admin/access')
  const source = await readFile(new URL('../../app/(admin)/admin/access/AccessWorkspace.jsx', import.meta.url), 'utf8')

  assert.match(source, /getWorkspaceHubProps\('\/admin\/access'\)/)
  assert.deepEqual(
    listWorkspaceChildren(access).map((item) => item.label),
    ['账号与身份', '授权管理', '燃币与权益', '签到礼物', '支付订单', '菜单可见性']
  )
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    access.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
})

test('private data workspace hub and sidebar share the same grouped entries', async () => {
  const privateData = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/private-data')
  const hub = getWorkspaceHubProps('/admin/private-data')
  const source = await readFile(
    new URL('../../app/(admin)/admin/private-data/PrivateDataWorkspace.jsx', import.meta.url),
    'utf8'
  )

  assert.match(source, /getWorkspaceHubProps\('\/admin\/private-data'\)/)
  assert.deepEqual(
    hub.sections.map((section) => [section.title, section.items.map((item) => item.title)]),
    privateData.sections.map((section) => [section.label, section.items.map((item) => item.label)])
  )
})
