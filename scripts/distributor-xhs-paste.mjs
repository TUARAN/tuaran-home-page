#!/usr/bin/env node
// 生小红书长文 tiptap 粘贴包 JSON（stdout）。供 ego-browser / 离线分发任务自动化使用。
//   node scripts/distributor-xhs-paste.mjs --title "…" --summary "…" < article.md
//   node scripts/distributor-xhs-paste.mjs --title "…" --summary "…" --article-html-file body.html

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import {
  buildXhsLongArticlePaste,
  buildXhsLongArticlePasteFromMarkdown,
} from '../lib/distribution/xhsLongArticlePrep.js'

function argValue(flag) {
  const i = process.argv.indexOf(flag)
  if (i < 0 || !process.argv[i + 1]) return ''
  return process.argv[i + 1]
}

const title = argValue('--title')
const summary = argValue('--summary')
const htmlFile = argValue('--article-html-file')

if (!title) {
  console.error('usage: distributor-xhs-paste.mjs --title "…" [--summary "…"] [--article-html-file path]  # else stdin=markdown')
  process.exit(1)
}

let paste
if (htmlFile) {
  const articleHtml = readFileSync(resolve(htmlFile), 'utf8')
  paste = buildXhsLongArticlePaste({ title, summary, articleHtml })
} else {
  const markdown = readFileSync(0, 'utf8')
  paste = buildXhsLongArticlePasteFromMarkdown({ title, summary, markdown })
}

const { html, text, lead } = paste
process.stdout.write(`${JSON.stringify({ html, text, lead })}\n`)