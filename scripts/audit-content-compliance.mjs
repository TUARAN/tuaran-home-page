#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const targets = [
  'research/companies',
  'research/topics',
  'research/people',
  'content',
  'public/data/research-archive',
  'app/(site)/bookmarks',
  'app/(site)/china-politics',
  'app/(site)/quiz',
  'lib/page-data/questionBank2026.js',
]
const extensions = new Set(['.md', '.mdx', '.json', '.html', '.txt', '.js', '.jsx'])
const skipDirs = new Set(['node_modules', '.next', '.git', 'tmp', 'research-media'])

// 硬禁用词：直接的反华、辱华、分裂/邪教或明确侮辱性表述；命中即阻断构建。
const BLOCK_RULES = [
  ['反华', /反华/],
  ['辱华', /辱华/],
  ['支那', /支那/],
  ['东亚病夫', /东亚病夫/],
  ['中国猪', /中国猪/],
  ['中国病毒', /中国病毒/],
  ['武汉肺炎', /武汉肺炎/],
  ['武汉病毒', /武汉病毒/],
  ['法轮功', /法轮功/],
  ['藏独', /藏独/],
  ['疆独', /疆独/],
  ['港独', /港独/],
  ['反送中', /反送中/],
  ['白纸运动', /白纸运动/],
  ['白纸革命', /白纸革命/],
  ['六四事件', /六四事件/],
  ['8964', /(?<![0-9A-Za-z])8964(?![0-9A-Za-z])/],
  ['China virus', /china\s+virus/i],
  ['Chinazi', /chinazi/i],
  ['CCP virus', /ccp\s+virus/i],
  ['Free Tibet', /free\s+tibet/i],
  ['East Turkestan', /east\s+turkestan/i],
  ['Taiwan independence', /taiwan\s+independence/i],
  ['Hong Kong independence', /hong\s+kong\s+independence/i],
]

// 需人工复核的涉政/敏感词：只报告，不阻断；历史文献、技术文章和引述可能合法出现。
const REVIEW_RULES = [
  ['反中', /反中/],
  ['仇华', /仇华/],
  ['台独', /台独/],
  ['占中', /占中/],
  ['六四', /六四/],
  ['集中营', /集中营/],
  ['种族灭绝', /种族灭绝/],
  ['强迫劳动', /强迫劳动/],
  ['再教育营', /再教育营/],
  ['中华民国', /中华民国/],
  ['新威权', /新威权/],
  ['统治者与被统治者', /统治者与被统治者/],
  ['独裁', /独裁/],
  ['暴政', /暴政/],
  ['习近平', /习近平/],
  ['毛泽东', /毛泽东/],
  ['共产党', /共产党/],
  ['中共', /中共/],
]

function walk(relativePath, files) {
  const full = path.join(root, relativePath)
  if (!fs.existsSync(full)) return
  const stat = fs.statSync(full)
  if (stat.isFile()) {
    if (extensions.has(path.extname(full).toLowerCase()) && stat.size <= 2 * 1024 * 1024) files.push(relativePath)
    return
  }
  for (const name of fs.readdirSync(full)) {
    if (skipDirs.has(name)) continue
    const child = path.join(relativePath, name)
    const childStat = fs.statSync(path.join(root, child))
    if (childStat.isDirectory()) walk(child, files)
    else if (extensions.has(path.extname(name).toLowerCase()) && childStat.size <= 2 * 1024 * 1024) files.push(child)
  }
}

function lineFor(text, index) {
  return text.slice(0, index).split('\n').length
}

const files = []
for (const target of targets) walk(target, files)
const uniqueFiles = [...new Set(files)].sort()
const blocked = []
const reviewByTerm = new Map()
const reviewByFile = new Map()

for (const relativePath of uniqueFiles) {
  const text = fs.readFileSync(path.join(root, relativePath), 'utf8')
  for (const [label, pattern] of BLOCK_RULES) {
    const match = pattern.exec(text)
    if (match) blocked.push(`${relativePath}:${lineFor(text, match.index)} [${label}]`)
  }
  for (const [label, pattern] of REVIEW_RULES) {
    const match = pattern.exec(text)
    if (!match) continue
    reviewByTerm.set(label, (reviewByTerm.get(label) || 0) + 1)
    if (!reviewByFile.has(relativePath)) reviewByFile.set(relativePath, new Set())
    reviewByFile.get(relativePath).add(label)
  }
}

console.log(`[content-compliance] checked ${uniqueFiles.length} files`)
if (blocked.length) {
  console.error(`[content-compliance] blocked terms: ${blocked.length}`)
  for (const line of blocked.slice(0, 100)) console.error(`  - ${line}`)
  process.exit(1)
}
console.log('[content-compliance] blocked terms: 0')

const reviewTotal = [...reviewByFile.values()].reduce((total, set) => total + set.size, 0)
console.log(`[content-compliance] review hits: ${reviewTotal} files (manual check, not blocking)`)
if (reviewByTerm.size) {
  const terms = [...reviewByTerm.entries()].sort((a, b) => b[1] - a[1]).map(([term, count]) => `${term}×${count}`)
  console.log(`  review terms: ${terms.join('、')}`)
}
if (reviewByFile.size) {
  const topFiles = [...reviewByFile.entries()]
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 20)
  for (const [file, terms] of topFiles) {
    console.log(`  review file: ${file} (${[...terms].join(', ')})`)
  }
}
