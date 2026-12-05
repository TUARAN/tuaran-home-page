import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8')

test('东尼分发 Skill 公开页与文章访客按钮', async () => {
  const [landing, guestButton, published] = await Promise.all([
    read('../app/(site)/tools/aran-distributor/page.jsx'),
    read('../app/(site)/components/ArticleGuestDistributeButton.jsx'),
    read('../app/(site)/articles/[slug]/PublishedArticle.jsx'),
  ])
  assert.match(landing, /东尼分发 Skill/)
  assert.match(landing, /\/skill-center\/2aran-distributor/)
  assert.match(landing, /legacy-plugin/)
  assert.match(landing, /openGraph/)
  assert.match(landing, /<JsonLd data=/)
  assert.match(guestButton, /buildGuestDistributionTaskPrompt/)
  assert.match(guestButton, /role="dialog"/)
  assert.match(guestButton, /复制任务指令/)
  assert.match(guestButton, /setOpen\(true\)/)
  assert.doesNotMatch(guestButton, /onClick={handleClick}/)
  assert.match(published, /ArticleGuestDistributeButton/)
  assert.match(published, /readerActions=\{\(/)
  const ownerToolsBlock = published.match(/readerActions=\{[\s\S]*?\}\s*>\s*([\s\S]*?)<\/ArticleHeaderActions>/)?.[1] || ''
  assert.doesNotMatch(ownerToolsBlock, /ArticleGuestDistributeButton/)
})

test('公开 SKILL 下载 API 从 harness 构建正文', async () => {
  const route = await read('../app/api/resources/aran-distributor-skill/route.js')
  assert.match(route, /buildDistributorSkill/)
  assert.match(route, /GET/)
})
test('install guide lists supported agents, ego lite downloads and the skill download', async () => {
  const { buildDistributorInstallGuide, INSTALL_GUIDE_PATH, INSTALL_PROMPT, SUPPORTED_AGENTS } = await import(
    '../lib/distribution/installGuide.js'
  )
  const guide = buildDistributorInstallGuide()
  assert.equal(INSTALL_GUIDE_PATH, '/tools/aran-distributor/install.md')
  assert.deepEqual(
    SUPPORTED_AGENTS.map((agent) => agent.name),
    ['Claude Code', 'Codex', 'Cursor', 'WorkBuddy', '豆包办公'],
  )
  for (const agent of SUPPORTED_AGENTS) assert.ok(guide.includes(`${agent.skillsDir}/2aran-distributor/SKILL.md`))
  assert.match(guide, /https:\/\/lite\.ego\.app\//)
  assert.match(guide, /https:\/\/2aran\.com\/api\/resources\/aran-distributor-skill/)
  assert.match(guide, /ego-browser skill/)
  assert.match(guide, /调度电脑/)
  assert.match(INSTALL_PROMPT, /install\.md/)

  const route = await read('../app/(site)/tools/aran-distributor/install.md/route.js')
  assert.match(route, /buildDistributorInstallGuide/)
  const landing = await read('../app/(site)/tools/aran-distributor/page.jsx')
  assert.match(landing, /INSTALL_PROMPT/)
  assert.match(landing, /EGO_LITE_DOWNLOADS/)
})
