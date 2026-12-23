import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  AGENT_JOB_MODE_RULES,
  DISTRIBUTOR_SKILL_NAME,
  HARNESS_RULES,
  HARNESS_VERSION,
  PRIMARY_EXECUTION_PATH_RULES,
  SITE_ORIGIN,
} from '../lib/distribution/harness.js'
import {
  DISTRIBUTION_AGENT_PLATFORM_IDS,
  DISTRIBUTION_PLAYBOOKS,
  DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS,
  DISTRIBUTION_SHORT_PLAYBOOKS,
} from '../lib/distribution/playbooks.js'
import { DISTRIBUTION_PLATFORMS, distributionPlatformShortLabel, getDistributionPlatform } from '../lib/distribution/platforms.js'
import { buildDistributorSkill } from '../lib/distribution/skill.js'
import { buildDistributionTaskPrompt, buildGuestDistributionTaskPrompt } from '../lib/distribution/taskPrompt.js'

test('平台注册表 id 唯一，手册只覆盖已登记平台', () => {
  const ids = DISTRIBUTION_PLATFORMS.map((platform) => platform.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of DISTRIBUTION_AGENT_PLATFORM_IDS) assert.ok(getDistributionPlatform(id), id)
  assert.equal(distributionPlatformShortLabel('JUEJIN'), '掘金')
  assert.equal(getDistributionPlatform('unknown'), null)
})

test('短文手册字段完整', () => {
  assert.deepEqual(DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS, ['juejin', 'twitter', 'zhihu', 'weibo', 'toutiao'])
  for (const [id, playbook] of Object.entries(DISTRIBUTION_SHORT_PLAYBOOKS)) {
    assert.match(playbook.verifiedAt, /^\d{4}-\d{2}-\d{2}$/, id)
    assert.equal(playbook.mode, 'short', id)
    for (const key of ['entry', 'login', 'verify', 'success']) assert.ok(playbook[key], `${id}.${key}`)
    assert.ok(playbook.steps.length > 0, id)
  }
})

test('每条手册字段完整', () => {
  assert.deepEqual(DISTRIBUTION_AGENT_PLATFORM_IDS, [
    'juejin',
    'zhihu',
    'twitter',
    'wechat',
    'douyin-article',
    'weibo',
    'csdn',
    'xiaohongshu',
    'toutiao',
    '51cto',
    'segmentfault',
  ])
  for (const [id, playbook] of Object.entries(DISTRIBUTION_PLAYBOOKS)) {
    assert.match(playbook.verifiedAt, /^\d{4}-\d{2}-\d{2}$/, id)
    for (const key of ['entry', 'login', 'verify', 'success']) assert.ok(playbook[key], `${id}.${key}`)
    assert.ok(playbook.steps.length > 0, id)
    assert.ok(Array.isArray(playbook.snippets), id)
  }
})

test('抖音文章作者介绍放文末，正文在前', () => {
  const steps = DISTRIBUTION_PLAYBOOKS['douyin-article'].steps.join('\n')
  assert.match(steps, /richArticleBodyPaste\.html/)
  assert.match(steps, /authorIntroHtml/)
  assert.ok(steps.indexOf('richArticleBodyPaste.html') < steps.indexOf('authorIntroHtml'), '正文应在作者介绍之前')
  assert.match(steps, /分隔线/)
  assert.match(steps, /最末尾/)
  assert.match(steps, /「配乐」不要跳过/)
  assert.match(steps, /无人声轻音乐或科技感背景音乐/)
  assert.match(steps, /不静默无声发布/)
  const skill = buildDistributorSkill()
  assert.match(skill, /抖音文章例外/)
  assert.match(skill, /正文开头顺序（X、抖音文章除外）/)
})

test('skill 带版本、全部规则和手册', () => {
  const skill = buildDistributorSkill()
  assert.match(skill, new RegExp(`^---\\nname: ${DISTRIBUTOR_SKILL_NAME}\\n`))
  assert.ok(skill.includes(`version: "${HARNESS_VERSION}"`))
  assert.ok(skill.includes('调度电脑'))
  assert.ok(!skill.includes('profileId: "Profile 1"'))
  for (const section of HARNESS_RULES) {
    assert.ok(skill.includes(`## ${section.title}`))
    for (const rule of section.rules) assert.ok(skill.includes(rule), rule)
  }
  assert.ok(skill.includes("document.querySelector('.CodeMirror').CodeMirror.setValue(markdown)"))
  assert.ok(skill.includes('button.btn-b-red'))
  assert.ok(skill.includes('内容处理 · 观点帖'))
  assert.ok(skill.includes('### 观点帖手册'))
  assert.ok(skill.includes('沸点'))
  assert.ok(skill.includes('## 自备账号模式'))
  assert.ok(skill.includes('## 任务台模式'))
  for (const rule of AGENT_JOB_MODE_RULES) assert.ok(skill.includes(rule), rule)
  for (const rule of PRIMARY_EXECUTION_PATH_RULES) assert.ok(skill.includes(rule), rule)
  assert.ok(!skill.includes('建议换非快速档模型'))
})

test('提交的 SKILL.md 与生成结果一致（改了规则或手册要运行 npm run distributor:skill）', async () => {
  const committed = await readFile(new URL(`../codex-skills/${DISTRIBUTOR_SKILL_NAME}/SKILL.md`, import.meta.url), 'utf8')
  assert.equal(committed, buildDistributorSkill())
})

test('任务提示词只带任务：版本、平台、绝对链接、安全的代码围栏', () => {
  const prompt = buildDistributionTaskPrompt({
    title: '  标题\n测试 ',
    url: `${SITE_ORIGIN}/articles/demo`,
    summary: '摘要',
    tags: ['AI', ' ', 'Cloudflare'],
    markdown: '![图](/images/a.png)\n\n[外链](https://example.com)\n\n````js\ncode\n````',
    platformIds: ['csdn', 'unknown'],
  })
  assert.ok(prompt.startsWith(`用 \`${DISTRIBUTOR_SKILL_NAME}\` skill`))
  assert.ok(prompt.includes(`harness ${HARNESS_VERSION}`))
  assert.ok(prompt.includes('npm run distributor:skill:install'))
  assert.ok(prompt.includes('- CSDN（`csdn`）'))
  assert.ok(!prompt.includes('unknown'))
  assert.ok(!prompt.includes('掘金'))
  assert.ok(prompt.includes('- 标题：标题 测试'))
  assert.ok(prompt.includes('- 站内标签：AI、Cloudflare'))
  assert.ok(prompt.includes(`](${SITE_ORIGIN}/images/a.png)`))
  assert.ok(prompt.includes('](https://example.com)'))
  assert.ok(prompt.includes('`````markdown\n'))
  assert.ok(!prompt.includes('安全规则'), '规则在 skill 里，任务不重复')
})

test('离线任务含小红书时说明 xhs 粘贴脚本', () => {
  const prompt = buildDistributionTaskPrompt({
    title: '标题',
    url: `${SITE_ORIGIN}/articles/demo`,
    summary: '摘要句',
    markdown: '## 一节\n\n段落',
    platformIds: ['xiaohongshu'],
  })
  assert.ok(prompt.includes('distributor-xhs-paste.mjs'))
  assert.ok(prompt.includes('不要'))
})

test('自备账号任务不含全文 Markdown、含 profile 与原文链', () => {
  const prompt = buildGuestDistributionTaskPrompt({
    title: '公开文',
    url: `${SITE_ORIGIN}/articles/demo`,
    summary: '摘要',
    tags: ['AI'],
  })
  assert.ok(prompt.includes('自备账号（guest）'))
  assert.ok(prompt.includes('SyncBlog'))
  assert.ok(prompt.includes('防全文镜像'))
  assert.ok(prompt.includes('/tools/aran-distributor/install.md'))
  assert.ok(!prompt.includes('## Markdown 原文'))
  assert.ok(prompt.includes('不要带 Bearer token'))
})

test('任务提示词默认覆盖全部有手册的平台', () => {
  const prompt = buildDistributionTaskPrompt({ title: 't', url: 'u', markdown: 'body' })
  assert.ok(prompt.includes('- 掘金（`juejin`）'))
  assert.ok(prompt.includes('- CSDN（`csdn`）'))
  assert.ok(prompt.includes('- X（`twitter`）'))
  assert.ok(prompt.includes('- 小红书（`xiaohongshu`）'))
  assert.ok(prompt.includes('- 知乎（`zhihu`）'))
  assert.ok(prompt.includes('- 头条（`toutiao`）'))
  assert.ok(prompt.includes('- 51CTO（`51cto`）'))
  assert.ok(prompt.includes('- 思否（`segmentfault`）'))
  assert.ok(prompt.includes('- 公众号（`wechat`）'))
  assert.ok(prompt.includes('- 抖音（`douyin-article`）'))
  assert.ok(prompt.includes('- 微博（`weibo`）'))
  const x = prompt.indexOf('- X（`twitter`）')
  const wx = prompt.indexOf('- 公众号（`wechat`）')
  const dy = prompt.indexOf('- 抖音（`douyin-article`）')
  assert.ok(x < wx && wx < dy && dy < prompt.indexOf('- 微博（`weibo`）'), '公众号、抖音文章应排在 X 之后')
  const sf = prompt.indexOf('- 思否（`segmentfault`）')
  assert.ok(sf > prompt.indexOf('- 51CTO（`51cto`）'))
  assert.match(prompt, /```markdown\n> ✨ 涂阿燃 ·[\s\S]*\nbody\n```/)
  assert.ok(prompt.includes('## 作者介绍 HTML（除 X 外，富文本平台先粘这段，再粘站内正文）'))
})

test('离线任务去掉与标题重复的首条 H1', () => {
  const prompt = buildDistributionTaskPrompt({
    title: 't',
    url: `${SITE_ORIGIN}/articles/x`,
    markdown: '# t\n\nbody',
  })
  assert.match(prompt, /```markdown\n> ✨ 涂阿燃 ·[\s\S]*\nbody\n```/)
})

test('harness changelog starts with the current HARNESS_VERSION', async () => {
  const { HARNESS_VERSION } = await import('../lib/distribution/harness.js')
  const { HARNESS_CHANGELOG } = await import('../lib/distribution/harnessChangelog.js')
  assert.equal(HARNESS_CHANGELOG[0].version, HARNESS_VERSION)
  const versions = HARNESS_CHANGELOG.map((entry) => entry.version)
  assert.equal(new Set(versions).size, versions.length)
  for (const entry of HARNESS_CHANGELOG) {
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/)
    assert.ok(entry.title && entry.changes.length > 0, entry.version)
  }
})
