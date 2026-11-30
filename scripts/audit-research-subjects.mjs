#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'

import { SUBJECT_KEYS, taxonomyForResearch } from '../lib/content/contentTaxonomy.js'

const root = process.cwd()
const categories = ['companies', 'topics', 'people']
const filenameDateRe = /^(\d{4}-\d{2}-\d{2})-(.+)\.md$/i
const archiveKeys = new Set(JSON.parse(fs.readFileSync(path.join(root, 'data/content-archive.json'), 'utf8')).researchKeys)

const INVALID_SUBJECT_FIX = {
  ai_llm: 'ai_dev',
  ai_models: 'ai_dev',
  ai: 'ai_dev',
  creator_economy: 'content_creation',
}

const TOPIC_TYPE_TO_SUBJECT = {
  tech: 'ai_dev',
  product: 'product_experience',
  market: 'business_market',
  industry: 'business_market',
  workplace: 'workplace_org',
  parenting: 'life_family',
  writing: 'content_creation',
}

const TECH_TYPE_TO_SUBJECT = {
  models_compute: 'ai_dev',
  agents_automation: 'ai_dev',
  ai_coding: 'ai_dev',
  web_cloud: 'web_cloud',
  architecture: 'web_cloud',
  security_identity: 'web_cloud',
  networking: 'web_cloud',
  data_algorithms: 'ai_dev',
}

function parseFrontmatter(raw) {
  if (!raw.startsWith('---')) return {}
  const end = raw.indexOf('\n---', 3)
  if (end === -1) return {}
  const data = {}
  for (const line of raw.slice(3, end).trim().split(/\r?\n/)) {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*(.*)$/.exec(line)
    if (!match) continue
    let value = match[2].trim()
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1)
    }
    data[match[1]] = value
  }
  return data
}

function parseInlineList(value) {
  if (typeof value !== 'string') return []
  const inner = value.trim().replace(/^\[/, '').replace(/\]$/, '')
  if (!inner) return []
  return inner
    .split(',')
    .map((t) => t.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean)
}

function parseFm(raw) {
  const data = parseFrontmatter(raw)
  if (data.subjects) data.subjects = parseInlineList(data.subjects)
  return data
}

function suggestSubject(entry) {
  const explicit = entry.subjects || []
  for (const s of explicit) {
    if (INVALID_SUBJECT_FIX[s]) return INVALID_SUBJECT_FIX[s]
  }
  if (entry.techType && TECH_TYPE_TO_SUBJECT[entry.techType]) {
    return TECH_TYPE_TO_SUBJECT[entry.techType]
  }
  if (entry.topicType && TOPIC_TYPE_TO_SUBJECT[entry.topicType]) {
    return TOPIC_TYPE_TO_SUBJECT[entry.topicType]
  }
  if (entry.category === 'people') return 'people_profiles'
  if (entry.category === 'companies') return 'company_research'
  return ''
}

const rows = []

for (const category of categories) {
  const dir = path.join(root, 'research', category)
  if (!fs.existsSync(dir)) continue
  for (const file of fs.readdirSync(dir)) {
    const m = filenameDateRe.exec(file)
    if (!m) continue
    const slug = m[2]
    const key = `${category}/${slug}`
    if (!archiveKeys.has(key)) continue
    const filePath = path.join(dir, file)
    const fm = parseFm(fs.readFileSync(filePath, 'utf8'))
    const explicit = Array.isArray(fm.subjects) ? fm.subjects : fm.subjects ? [fm.subjects] : []
    const entry = {
      category,
      slug,
      file,
      title: fm.title || slug,
      topicType: fm.topic_type || '',
      techType: fm.tech_type || '',
      contentType: fm.content_type || '',
      tags: Array.isArray(fm.tags) ? fm.tags : [],
      companyType: fm.company_type || '',
      subjects: explicit,
    }
    const resolved = taxonomyForResearch(entry).subjects[0] || ''
    const invalid = explicit.filter((s) => !SUBJECT_KEYS.includes(s) && s !== 'life_practice')
    if (!invalid.length) continue

    const suggested = suggestSubject(entry)
    rows.push({
      key,
      file: filePath,
      title: entry.title,
      resolved,
      explicit,
      invalid,
      topicType: entry.topicType,
      techType: entry.techType,
      suggested,
    })
  }
}

rows.sort((a, b) => a.key.localeCompare(b.key))

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(rows, null, 2))
  process.exit(rows.length ? 1 : 0)
}

console.log(`Found ${rows.length} entries needing subject review:\n`)
for (const row of rows) {
  console.log(`• ${row.key}`)
  console.log(`  title: ${row.title}`)
  console.log(`  resolved: ${row.resolved} | explicit: ${JSON.stringify(row.explicit)} | topic_type: ${row.topicType || '—'}`)
  if (row.invalid.length) console.log(`  invalid: ${row.invalid.join(', ')}`)
  if (row.suggested) console.log(`  suggested: ${row.suggested}`)
  console.log('')
}

process.exit(rows.length ? 1 : 0)