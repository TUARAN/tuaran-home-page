import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  FRONTEND_WEEKLY_PATH,
  HOME_FRONTEND_WEEKLY_LIMIT,
  homeFrontendWeeklyKicker,
  selectHomeFrontendWeeklyPreview,
} from '../../lib/home/homeFrontendWeekly.mjs'

function issue(id, sections) {
  return {
    id,
    title: `前端周刊第${id}期`,
    sections,
  }
}

test('homepage preview keeps the latest issue and at most five items', () => {
  const weekly = {
    issues: [
      issue(411, [{ title: '🧭 Web Dev', items: [{ title: '旧文', href: 'https://example.com/old', summary: '旧' }] }]),
      issue(476, [
        {
          title: '🧭 Web Dev',
          items: [
            { title: '  阅读报告  ', href: ' https://example.com/a ', summary: ' 摘要 A ' },
            { title: '缺链接', href: '', summary: '跳过' },
            { title: '', href: 'https://example.com/empty', summary: '跳过' },
          ],
        },
        {
          title: 'CSS',
          items: Array.from({ length: 6 }, (_, index) => ({
            title: `样式 ${index + 1}`,
            href: `https://example.com/css-${index + 1}`,
            summary: index === 0 ? '' : `说明 ${index + 1}`,
          })),
        },
      ]),
    ],
  }

  const preview = selectHomeFrontendWeeklyPreview(weekly)
  assert.equal(HOME_FRONTEND_WEEKLY_LIMIT, 5)
  assert.equal(preview.issueId, 476)
  assert.equal(preview.issueTitle, '前端周刊第476期')
  assert.equal(preview.items.length, 5)
  assert.deepEqual(preview.items[0], {
    title: '阅读报告',
    href: 'https://example.com/a',
    summary: '摘要 A',
    section: 'Web Dev',
  })
  assert.equal(preview.items[1].section, 'CSS')
  assert.equal(preview.items[1].summary, '')
  assert.equal(preview.items.at(-1).title, '样式 4')
  assert.deepEqual(homeFrontendWeeklyKicker(preview), { zh: '第476期', en: 'Issue 476' })
  assert.deepEqual(selectHomeFrontendWeeklyPreview({ issues: [] }), { issueId: null, issueTitle: '', items: [] })
  assert.deepEqual(selectHomeFrontendWeeklyPreview(null), { issueId: null, issueTitle: '', items: [] })
  assert.deepEqual(homeFrontendWeeklyKicker({ issueId: 12, issueTitle: '' }), { zh: '第12期', en: 'Issue 12' })
  assert.deepEqual(homeFrontendWeeklyKicker(null), { zh: '每周更新', en: 'Weekly' })
})

test('homepage hosts a compact frontend weekly section before GitHub trending', async () => {
  const [page, component, route] = await Promise.all([
    readFile(new URL('../../app/(site)/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/(site)/components/HomeFrontendWeekly.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../../app/api/frontend-weekly/route.js', import.meta.url), 'utf8'),
  ])
  const weeklyIndex = page.indexOf('<HomeFrontendWeekly')
  const trendingIndex = page.indexOf('<HomeGithubTrending')
  const asideIndex = page.indexOf('home-side-stack hidden lg:block')
  assert.ok(weeklyIndex >= 0 && trendingIndex > weeklyIndex)
  assert.ok(asideIndex > weeklyIndex)
  assert.match(page, /selectHomeFrontendWeeklyPreview\(getFrontendWeeklyData\(\)\.weekly\)/)
  assert.match(page, /<HomeFrontendWeekly initial=\{frontendWeeklyPreview\} \/>/)
  assert.doesNotMatch(page, /hidden lg:block[\s\S]*<HomeFrontendWeekly/)
  assert.match(component, /['"]use client['"]/)
  assert.match(component, /\/api\/frontend-weekly\?view=home/)
  assert.match(component, /查看全部前端周刊/)
  assert.match(component, /href=\{FRONTEND_WEEKLY_PATH\}/)
  assert.equal(FRONTEND_WEEKLY_PATH, '/frontend-weekly')
  assert.match(component, /className="home-masonry-item"/)
  assert.match(component, /section="frontendWeekly"/)
  assert.doesNotMatch(component, /hidden lg:block|home-side-stack|<button/)
  const homeBranch = route.slice(route.indexOf("=== 'home'"), route.indexOf('selectHomeFrontendWeeklyPreview(weekly)'))
  assert.match(homeBranch, /weeklyIndex/)
  assert.doesNotMatch(homeBranch, /dailyIndex|FRONTEND_WEEKLY_KEYS\.live/)
})
