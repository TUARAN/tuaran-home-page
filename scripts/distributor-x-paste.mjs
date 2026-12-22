#!/usr/bin/env node
// 生 X Articles（Draft.js）粘贴包 JSON（stdout），与任务台领取 JSON 的 `xArticlePaste` 同构。供自备账号 / 离线分发使用。
//   node scripts/distributor-x-paste.mjs --title "…" --summary "…" < article.md
//   node scripts/distributor-x-paste.mjs --title "…" --summary "…" --article-html-file body.html

import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

import { articleSubtitleFromSummary, buildRichArticleBodyPasteFromMarkdown } from '../lib/distribution/richArticleBodyPrep.js'
import { buildXArticlePaste, safeXDiagram } from '../lib/distribution/xArticlePrep.js'
import { stripDuplicateLeadingH1, stripLeadingBlockquotes } from '../lib/distribution/xhsLongArticlePrep.js'

function argValue(flag) {
  const i = process.argv.indexOf(flag)
  if (i < 0 || !process.argv[i + 1]) return ''
  return process.argv[i + 1]
}

const title = argValue('--title')
const summary = argValue('--summary')
const htmlFile = argValue('--article-html-file')

// --paste-json reads a claimed job (or its xArticlePaste object) from stdin.
const fromJob = process.argv.includes('--paste-json')
if (!title && !fromJob) {
  console.error('usage: distributor-x-paste.mjs --title "…" [--summary "…"] [--article-html-file path]  # else stdin=markdown')
  process.exit(1)
}

let paste
if (fromJob) {
  const input = JSON.parse(readFileSync(0, 'utf8'))
  paste = input.xArticlePaste || input
} else {
  let bodyHtml
  if (htmlFile) {
    bodyHtml = stripDuplicateLeadingH1(stripLeadingBlockquotes(readFileSync(resolve(htmlFile), 'utf8')), title)
  } else {
    bodyHtml = buildRichArticleBodyPasteFromMarkdown({ title, summary, markdown: readFileSync(0, 'utf8') }).html
  }
  paste = buildXArticlePaste({ bodyHtml, subtitle: articleSubtitleFromSummary(summary) })
}

if (paste.blockedReason) throw new Error(paste.blockedReason)
if (!Array.isArray(paste.images) || !paste.html) throw new Error('缺少 X 粘贴包')

// Keep Node-only rasterization out of the Cloudflare claim route.
let dir
for (const [i, image] of paste.images.entries()) {
  if (image.kind !== 'inline-svg') continue
  const svg = safeXDiagram(image.svg)
  if (!svg) throw new Error(`IMG${i + 1} 未通过示意图安全校验`)
  const { default: sharp } = await import('sharp')
  dir ||= mkdtempSync(resolve(tmpdir(), 'x-article-'))
  const localPath = resolve(dir, `IMG${i + 1}.png`)
  const buffer = Buffer.from(svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"'))
  await sharp(buffer, { density: 216, limitInputPixels: 40000000 })
    .resize(1800, 3000, { fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' }).png().toFile(localPath)
  paste.images[i] = { kind: 'png', localPath, caption: image.caption }
}
process.stdout.write(`${JSON.stringify(paste)}\n`)
