import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'

import { resolveAdminTrail } from '../lib/admin/adminRoutes.js'
import { DISTRIBUTION_AGENT_PLATFORM_IDS } from '../lib/distribution/playbooks.js'
import { nextDistributionPlanAt } from '../lib/distribution/planSchedule.js'
import { DISTRIBUTION_PLATFORMS } from '../lib/distribution/platforms.js'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('自动分发任务台入口在 内容分发，页面不再依赖浏览器插件', async () => {
  assert.deepEqual(resolveAdminTrail('/admin/article-distribution').map((item) => item.label), ['内容分发', '自动分发任务台'])
  const [page, routes] = await Promise.all([
    read('../app/(admin)/admin/article-distribution/ArticleDistributionClient.jsx'),
    read('../lib/admin/adminRoutes.js'),
  ])
  assert.match(routes, /href: '\/admin\/article-distribution', label: '自动分发任务台'/)
  assert.doesNotMatch(page, /\$cose|EXTENSION_VERSION|article-distributor-extension/)
  assert.match(page, /title="自动分发任务台"/)
  assert.match(page, /npm run distributor:skill:install/)
  assert.match(page, /action: 'create'/)
  assert.match(page, /buildDistributionClaimPrompt/)
  assert.match(page, /待支持/)
  assert.match(page, /<DistributionJobsPanel/)
  assert.match(page, /DistributionCatalogBoard/)
  assert.match(page, /观点来源/)
  assert.match(page, /distribution-short-sources/)
  assert.match(page, /PAGE_TABS/)
  assert.match(page, /环境与手册/)
  assert.match(page, /role="tablist"/)
  assert.match(page, /resolvePageTab/)
  assert.doesNotMatch(page, /0\. 内容形态/)
  const panel = await read('../app/(admin)/admin/article-distribution/DistributionJobsPanel.jsx')
  assert.match(panel, /JobsPagination/)
  assert.match(panel, /JOBS_PAGE_SIZE = 10/)
  assert.match(panel, /CONTENT_SHAPE_FILTER_OPTIONS/)
  assert.match(panel, /bodyPreview/)
  assert.match(panel, /cancel_batch/)
  assert.match(panel, /批量取消/)
  assert.match(panel, /JobRowActions/)
  assert.match(panel, /设置时间/)
  assert.match(panel, /'pause'/)
  assert.match(panel, /'resume'/)
  assert.match(panel, /delete_batch/)
  assert.match(panel, /批量删除/)
  assert.match(panel, /站长备注/)
  assert.match(panel, /set_admin_note/)
  assert.match(panel, /set_invoked_by/)
  assert.match(panel, /header: '计划时间'/)
  assert.match(panel, /北京时间/)
  assert.match(panel, /DISTRIBUTION_STATUS_FILTER_OPTIONS/)
  assert.match(panel, /distributionDisplayStatus/)
  assert.match(page, /建任务调用者/)
  assert.match(page, /createInvokedBy/)
  assert.match(page, /min-w-0 max-w-full/)
  assert.match(page, /pageTab === 'jobs'/)
})

test('任务台在窄屏收敛表格与工具条宽度', async () => {
  const [panel, table] = await Promise.all([
    read('../app/(admin)/admin/article-distribution/DistributionJobsPanel.jsx'),
    read('../app/(admin)/components/ui/DataTable.jsx'),
  ])
  assert.match(panel, /hideSm:\s*true/)
  assert.match(panel, /table-fixed/)
  assert.match(panel, /min-w-full/)
  assert.match(panel, /header: '内容'/)
  assert.match(panel, /tdClassName: 'min-w-0'/)
  assert.match(panel, /header: '操作'/)
  assert.match(table, /hideSm/)
  assert.match(table, /max-w-full overflow-x-auto/)
})

test('只有带实测手册的平台可以建任务', () => {
  const registered = new Set(DISTRIBUTION_PLATFORMS.map((platform) => platform.id))
  assert.ok(DISTRIBUTION_AGENT_PLATFORM_IDS.length > 0)
  for (const id of DISTRIBUTION_AGENT_PLATFORM_IDS) assert.ok(registered.has(id), `${id} 未登记在平台注册表`)
  assert.ok(DISTRIBUTION_PLATFORMS.every((platform) => !('articleDistribution' in platform)))
})

test('后台任务台接口支持站长建任务，读取文章页接口只接受 /articles/ 路径', async () => {
  const [jobsRoute, articleRoute] = await Promise.all([
    read('../app/api/admin/distribution-jobs/route.js'),
    read('../app/api/admin/article-distribution/article/route.js'),
  ])
  assert.match(jobsRoute, /searchParams\.get\('page'\)/)
  assert.match(jobsRoute, /searchParams\.get\('pageSize'\)/)
  assert.match(jobsRoute, /getOwnerOrReject/)
  assert.match(jobsRoute, /action === 'create'/)
  assert.match(jobsRoute, /cancel_batch/)
  assert.match(jobsRoute, /delete_batch/)
  assert.match(jobsRoute, /pauseDistributionJob/)
  assert.match(jobsRoute, /resumeDistributionJob/)
  assert.match(jobsRoute, /action === 'pause'/)
  assert.match(jobsRoute, /action === 'resume'/)
  assert.match(jobsRoute, /set_admin_note/)
  assert.match(jobsRoute, /set_invoked_by/)
  assert.match(jobsRoute, /createDistributionJob\(db, body/)
  assert.match(jobsRoute, /requirePlannedAt:\s*true/)
  assert.match(jobsRoute, /status: 201/)
  assert.match(articleRoute, /getOwnerOrReject/)
  assert.match(articleRoute, /\^\\\/articles\\\//)
})

test('公开文章页站长工具只有一个合并后的文章分发按钮', async () => {
  const [articlePage, researchPage, published] = await Promise.all([
    read('../app/(site)/articles/[slug]/page.jsx'),
    read('../app/(site)/articles/research/[category]/[slug]/page.jsx'),
    read('../app/(site)/articles/[slug]/PublishedArticle.jsx'),
  ])
  for (const source of [articlePage, researchPage, published]) {
    assert.match(source, /ArticleDistributeButton/)
    assert.doesNotMatch(source, /EgoPublishButton/)
    assert.doesNotMatch(source, /DistributeContentButton|DistributeMarkdownButton/)
  }
})

test('文章转 Markdown 输出 GFM 表格并保留代码语言', async () => {
  const source = await read('../app/(admin)/admin/article-distribution/articleMarkdown.js')
  assert.match(source, /Array\(width\)\.fill\('---'\)/)
  assert.match(source, /language-\(\[\\w\+#-\]\+\)/)
  assert.doesNotMatch(source, /' ｜ '/)
})

test('社区动作不再列站内文章分发插件，浏览器插件统一归档并引导自动分发任务台', async () => {
  const communityActions = await read('../app/(admin)/admin/community-actions/CommunityActionsClient.jsx')
  assert.doesNotMatch(communityActions, /站内文章分发插件/)
  assert.doesNotMatch(communityActions, /id: 'article-distribution'/)
  assert.match(communityActions, /archived: true/)
  assert.doesNotMatch(communityActions, /<ExtensionPackagePanel/)
  assert.match(communityActions, /agentHref: '\/admin\/article-distribution'/)
  assert.match(communityActions, /href="\/admin\/article-distribution"/)
})

test('文章页文章分发默认排入下一 06:30/14:30 时段并由 T3 承接', async () => {
  assert.equal(nextDistributionPlanAt(Date.parse('2026-12-21T21:00:00Z')), Date.parse('2026-12-21T22:30:00Z'))
  assert.equal(nextDistributionPlanAt(Date.parse('2026-12-21T22:30:00Z')), Date.parse('2026-12-22T06:30:00Z'))
  assert.equal(nextDistributionPlanAt(Date.parse('2026-12-22T06:30:00Z')), Date.parse('2026-12-22T22:30:00Z'))
  const [button, route] = await Promise.all([
    read('../app/(site)/components/ArticleDistributeButton.jsx'),
    read('../app/api/distribution/jobs/route.js'),
  ])
  assert.match(button, /nextDistributionPlanAt\(\)/)
  assert.match(button, /invokedBy:\s*'t3_schedule'/)
  assert.doesNotMatch(button, /buildDistributionClaimPrompt|buildDistributionTaskPrompt|copyPlainText/)
  assert.match(route, /nextDistributionPlanAt\(\)/)
  assert.match(route, /'t3_schedule'/)
})
