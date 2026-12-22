import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

test('Pages preview requires explicit opt-in only on topic branches', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'pages-hook-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const env = { ...process.env, CF_PREVIEW: '' }
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key]
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8', stdio: 'pipe' })
  git('init', '-b', 'main')
  git('config', 'user.name', 'Test')
  git('config', 'user.email', 'test@example.org')
  git('config', 'commit.gpgsign', 'false')
  git('config', 'core.hooksPath', resolve('scripts/hooks'))
  const commit = msg => {
    git('commit', '--allow-empty', '-m', msg)
    return git('log', '-1', '--format=%B').trim()
  }
  const skip = '[CF-Pages-Skip] '
  assert.equal(commit('production'), 'production')
  assert.equal(commit(skip + 'docs'), skip + 'docs')
  git('switch', '-c', 'feat/page')
  const msg = '页面调整\n\n正文\n\nCo-authored-by: Test <test@example.org>'
  assert.equal(commit(msg), skip + msg)
  assert.equal(commit(skip + msg), skip + msg)
  assert.throws(() => commit(''))
  env.CF_PREVIEW = '1'
  assert.equal(commit(msg), msg)
  assert.equal(commit(skip + msg), skip + msg)
  env.CF_PREVIEW = '0'
  assert.equal(commit('follow-up'), skip + 'follow-up')
  git('switch', 'main')
  git('merge', '--no-ff', 'feat/page', '-m', 'Merge feature')
  assert.equal(git('log', '-1', '--format=%s').trim(), 'Merge feature')
  git('switch', '--detach')
  assert.equal(commit('detached'), 'detached')
})
