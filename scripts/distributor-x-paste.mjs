#!/usr/bin/env node
// 生 X Articles（Draft.js）粘贴包 JSON（stdout），与任务台领取 JSON 的 `xArticlePaste` 同构。供自备账号 / 离线分发使用。
//   node scripts/distributor-x-paste.mjs --title "…" --summary "…" < article.md
//   node scripts/distributor-x-paste.mjs --title "…" --summary "…" --article-html-file body.html

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { articleSubtitleFromSummary, buildRichArticleBodyPasteFromMarkdown } from '../lib/distribution/richArticleBodyPrep.js'
import { buildXArticlePaste } from '../lib/distribution/xArticlePrep.js'
import { stripDuplicateLeadingH1, stripLeadingBlockquotes } from '../lib/distribution/xhsLongArticlePrep.js'

function argValue(flag) {
  const i = process.argv.indexOf(flag)
  if (i < 0 || !process.argv[i + 1]) return ''
  return process.argv[i + 1]
}

const title = argValue('--title')
const summary = argValue('--summary')
const htmlFile = argValue('--article-html-file')

if (!title) {
  console.error('usage: distributor-x-paste.mjs --title "…" [--summary "…"] [--article-html-file path]  # else stdin=markdown')
  process.exit(1)
}

let bodyHtml
if (htmlFile) {
  bodyHtml = stripDuplicateLeadingH1(stripLeadingBlockquotes(readFileSync(resolve(htmlFile), 'utf8')), title)
} else {
  bodyHtml = buildRichArticleBodyPasteFromMarkdown({ title, summary, markdown: readFileSync(0, 'utf8') }).html
}

const paste = buildXArticlePaste({ bodyHtml, subtitle: articleSubtitleFromSummary(summary) })
process.stdout.write(`${JSON.stringify(paste)}\n`)
