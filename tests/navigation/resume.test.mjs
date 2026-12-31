import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { OPENCLAW_ACHIEVEMENT_COUNT } from '../../lib/site/openClawAchievements.js'
import {
  RESUME_DESCRIPTION,
  RESUME_PATH,
  resumeExperience,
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
  assert.match(resumePage, /求职简历/)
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
  assert.match(resumeProfile.intent, /Agent 工程/)
  assert.doesNotMatch([RESUME_DESCRIPTION, resumeProfile.headline, resumeSummary, resumeProfile.intent].join('\n'), /FDE|AI Agent/)
  assert.ok(resumeExperience.some((job) => job.org === '矩联科技'))
  assert.doesNotMatch(
    [RESUME_DESCRIPTION, resumeProfile.headline, resumeSummary, ...resumeExperience.map((job) => job.title)].join('\n'),
    /矩联科技负责人|技术与产品负责人|现负责矩联科技/,
  )
  assert.ok(resumeExperience.every((job) => !/腾讯|阿里|字节|华为|百度/.test(job.org)))
  assert.equal(resumeOpenSource.items.length, OPENCLAW_ACHIEVEMENT_COUNT)
})
