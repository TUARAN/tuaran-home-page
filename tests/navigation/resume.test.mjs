import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { OPENCLAW_ACHIEVEMENT_COUNT } from '../../lib/site/openClawAchievements.js'
import {
  editions,
  RESUME_DESCRIPTION,
  RESUME_PATH,
  resumeExperience,
  resumeMetrics,
  resumeProjects,
  resumeSkills,
  resumeOpenSource,
  resumeProfile,
  resumeSummary,
} from '../../lib/site/resume.js'
import { STATIC_PAGE_REGISTRY } from '../../lib/site/staticPageRegistry.mjs'
import { routeFromPageFile } from '../../scripts/audit-route-seo.mjs'

test('about page exposes a job resume entry that routes to the printable CV', async () => {
  const [about, resumePage, toolbar, nav] = await Promise.all([
    readFile(new URL('../../app/(site)/about/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/about/resume/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/about/resume/ResumeToolbar.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../lib/site/siteNav.js', import.meta.url), 'utf8'),
  ])

  assert.equal(RESUME_PATH, '/about/resume')
  assert.match(about, /href="\/about\/resume"/)
  assert.match(about, /求职简历/)
  assert.equal([...about.matchAll(/求职简历/g)].length, 1)
  assert.doesNotMatch(about, /求职简历[\s\S]{0,80}→/)
  const paper = await readFile(new URL('../../app/(site)/about/resume/Resume.jsx', import.meta.url), 'utf8')
  assert.match(resumePage, /edition="apply"/)
  assert.match(paper, /专业技能[\s\S]*工作经历[\s\S]*项目经历[\s\S]*教育背景与认证/)
  assert.match(resumePage, /application\/ld\+json/)
  assert.match(resumePage, /canonical: RESUME_PATH/)
  assert.doesNotMatch(resumePage, /next\/image|resume-portrait|resumeProfile\.avatar/)
  assert.doesNotMatch(resumePage, /创始人/)
  assert.match(toolbar, /window\.print\(\)/)
  assert.match(nav, /href: '\/about\/resume'/)
  assert.ok(STATIC_PAGE_REGISTRY.some((entry) => entry.path === RESUME_PATH && entry.sitemap && entry.indexable))
  assert.equal(routeFromPageFile('/repo/app/(site)/about/resume/page.jsx', '/repo'), RESUME_PATH)
})

test('resume content stays within public facts and does not invent employers', () => {
  assert.equal(resumeProfile.name, '涂阿燃')
  assert.match(resumeProfile.headline, /Agent 工程师/)
  assert.doesNotMatch(JSON.stringify([RESUME_DESCRIPTION, resumeProfile, resumeSummary]), /FDE|AI Agent|AI 应用工程师/)
  assert.equal(resumeExperience[0].org, '某大型央企')
  assert.equal(resumeExperience[0].period, '2021 — 至今')
  assert.equal(resumeExperience.filter(job => job.period.includes('至今')).length, 1)
  const content = JSON.stringify([RESUME_DESCRIPTION, resumeProfile, resumeExperience, resumeSkills, resumeProjects, resumeSummary])
  assert.doesNotMatch(content, /矩联科技|前端|Web 工程|React|Tailwind|Next\.js/)
  assert.doesNotMatch(
    [RESUME_DESCRIPTION, resumeProfile.headline, resumeSummary, ...resumeExperience.map((job) => job.title)].join('\n'),
    /矩联科技负责人|技术与产品负责人|现负责矩联科技/,
  )
  assert.ok(resumeExperience.every((job) => !/腾讯|阿里|字节|华为|百度/.test(job.org)))
  assert.equal(resumeOpenSource.items.length, OPENCLAW_ACHIEVEMENT_COUNT)
})

test('resume separates project evidence from employment and reports scoped counts', () => {
  assert.deepEqual(resumeProjects.map(project => project.name), ['大互动智能体', '芒果卡智能体', '结算智核官'])
  const [writing, mango, audit] = resumeProjects.map(project => project.bullets.join(' '))
  assert.match(writing, /7,000 字符.*4 步、45 秒.*95 个任务、232 条平台回报.*101 条标记为已发布/)
  assert.match(mango, /意图.*隔离子进程.*不加载短信投递进程.*10 道.*8 种/)
  assert.match(audit, /6 个任务归为 3 类 Skill.*缺少新合同记录/)
  assert.equal(resumeMetrics[0].value, String(OPENCLAW_ACHIEVEMENT_COUNT))
  assert.equal(resumeOpenSource.items.filter(item => item.featured).length, 4)
})

test('print editions and the full portfolio have independent links and PDFs', async () => {
  assert.deepEqual(Object.values(editions).map(item => item.path), [RESUME_PATH, RESUME_PATH + '/agent', RESUME_PATH + '/general'])
  for (const [key, { path }] of Object.entries(editions)) {
    assert.ok(STATIC_PAGE_REGISTRY.some(item => item.path === path && item.sitemap))
    const pdf = await readFile(new URL(`../../public/resumes/${key}.pdf`, import.meta.url))
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
    const page = await readFile(new URL(`../../app/(site)${path}/page.jsx`, import.meta.url), 'utf8')
    assert.ok(page.includes(`edition="${key}"`))
    if (key === 'general') assert.match(page, /resume-grid[\s\S]*写作与出版[\s\S]*webProject[\s\S]*OpenClaw/)
  }
  assert.match(editions.apply.projects[0].title, /结算/)
  assert.match(JSON.stringify(editions.agent), /7,000 字符.*10 道问答题.*#169537/)
})
