// Publish only public event metadata. Never export issue bodies, git messages or emails.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dayKey } from '../lib/home/iteration.mjs'

const file = new URL('../public/data/iteration-history.json', import.meta.url)
const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 << 20 }).trim()
const build = process.argv.includes('--build')
const cutoff = new Date().toISOString()
const previous = build ? JSON.parse(readFileSync(file, 'utf8')) : null
const until = previous && Date.parse(previous.cutoff) - 60000
const signal = AbortSignal.timeout(build ? 18000 : 120000)

async function readEvents(resource) {
  const result = []
  let url = new URL('https://api.github.com/repos/TUARAN/tuaran-home-page/' + resource)
  url.search = new URLSearchParams({ state: 'all', sort: 'updated', direction: 'desc', per_page: 100 })
  while (url.origin === 'https://api.github.com') {
    const response = await fetch(url, { signal })
    if (!response.ok) throw Error('GitHub ' + response.status)
    const rows = await response.json()
    for (const row of rows) {
      if (until && Date.parse(row.updated_at) < until) return result
      if (row.pull_request) continue // GitHub's issues endpoint also returns pull requests.
      const { number, title, created_at: created, closed_at: closed } = row
      result.push(resource === 'issues' ? { number, title, created, closed } : {
        number, title, created, closed, merged: row.merged_at, head: row.head.ref, base: row.base.ref,
        sha: row.merged_at ? row.merge_commit_sha : null,
      })
    }
    const next = response.headers.get('link')?.match(/<([^>]+)>; rel="next"/)?.[1]
    if (!next) return result
    url = new URL(next)
  }
  throw Error('Unexpected pagination URL')
}

function history() {
  const ref = build ? 'HEAD' : 'origin/main'
  const sha = git('rev-parse', ref)
  if (git('rev-parse', '--is-shallow-repository') === 'true') return previous?.git || null
  const days = {}
  const log = git('log', ref, '--no-merges', '--format=%x1e%ct%x1f%b')
  for (const block of log.split('\x1e').slice(1)) {
    const [time, message] = block.split('\x1f')
    const day = dayKey(Number(time) * 1000)
    const counts = days[day] ||= { commits: 0, ai: 0 }
    counts.commits++
    if (/^co-authored-by:\s*(?:codex|cursor|claude|grok|copilot|gemini)\b/im.test(message)) counts.ai++
  }
  return { sha, days, cutoff }
}

async function update(key, resource) {
  const rows = new Map(previous?.[key].map(row => [row.number, row]))
  for (const row of await readEvents(resource)) if (!rows.has(row.number) || previous) rows.set(row.number, row)
  return [...rows.values()].sort((a, b) => b.number - a.number)
}

try {
  const prs = await update('prs', 'pulls')
  const issues = await update('issues', 'issues')
  const snapshot = { cutoff, prs, issues, git: history() }
  if (!prs.length || !issues.length || !snapshot.git) throw Error('Incomplete history')
  writeFileSync(file, JSON.stringify(snapshot) + '\n')
  console.log('[iteration]', cutoff, prs.length, 'PRs,', issues.length, 'issues')
} catch (error) {
  if (!build) throw error
  console.warn('[iteration] Keeping snapshot from', previous.cutoff, error.message)
}
