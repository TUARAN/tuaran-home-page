import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const root = new URL('..', import.meta.url)

test('content compliance audit blocks hard terms and reports review terms', () => {
  const output = execFileSync(process.execPath, ['scripts/audit-content-compliance.mjs'], {
    cwd: root,
    encoding: 'utf8',
  })
  assert.match(output, /\[content-compliance\] blocked terms: 0/)
  assert.match(output, /\[content-compliance\] checked \d+ files/)
  assert.match(output, /\[content-compliance\] review hits: \d+ files/)
})

test('political bookmark sections and ccporg entry stay removed', async () => {
  const youtube = await readFile(new URL('app/(site)/bookmarks/youtube/page.jsx', root), 'utf8')
  const twitter = await readFile(new URL('app/(site)/bookmarks/twitter/page.jsx', root), 'utf8')
  const toolItems = await readFile(new URL('lib/site/toolItems.js', root), 'utf8')
  const maintenance = await readFile(new URL('lib/content/maintenanceContent.js', root), 'utf8')
  const chinaPolitics = await readFile(new URL('app/(site)/china-politics/page.jsx', root), 'utf8')
  const quiz = await readFile(new URL('app/(site)/quiz/QuizClient.jsx', root), 'utf8')

  assert.doesNotMatch(youtube, /politics-economy|leadership-2027|中共党内派系|王沪宁纪录片|统治者与被统治者|新威权主义/)
  assert.doesNotMatch(twitter, /人渣、魔鬼的集中营/)
  assert.doesNotMatch(toolItems, /ccporg-organization-plaza/)
  assert.match(maintenance, /'topics\/ccporg-organization-plaza'/)
  assert.match(chinaPolitics, /合规提示/)
  assert.match(quiz, /仅用于学习自测/)
})
