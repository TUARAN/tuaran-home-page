import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { createServer } from 'node:net'
import { seed } from '../lib/admin/taskPool/seed.mjs'

for (const success of [true, false])
  test('本机模拟执行与鉴权 ' + (success ? '进入待验收' : '失败暂停'), { timeout: 15000 }, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'task-pool-'))
    const sessions = join(dir, 'sessions', ...new Date().toISOString().slice(0, 10).split('-'))
    mkdirSync(sessions, { recursive: true })
    const data = seed()
    data.tasks[0].auto = true
    writeFileSync(join(dir, 'pool.json'), JSON.stringify(data))
    writeFileSync(
      join(sessions, 'fixture.jsonl'),
      JSON.stringify({
        timestamp: new Date().toISOString(),
        payload: {
          type: 'token_count',
          rate_limits: {
            limit_id: 'codex',
            primary: { used_percent: 10, resets_at: Math.floor(Date.now() / 1000) + 7200 },
          },
        },
      }),
    )
    writeFileSync(
      join(dir, 'codex'),
      `#!/bin/sh
test "$4" = "--sandbox" && test "$5" = "read-only" || exit 2
cat >/dev/null
${success ? 'echo mock-result > "$7"' : 'exit 1'}
`,
      { mode: 0o700 },
    )
    const socket = createServer().listen(0, '127.0.0.1')
    await once(socket, 'listening')
    const port = socket.address().port
    await new Promise((resolve) => socket.close(resolve))
    const child = spawn(process.execPath, ['scripts/task-pool/local.mjs', '--auto'], {
      env: {
        ...process.env,
        CODEX_HOME: dir,
        TONY_POOL_HOME: dir,
        TONY_PORT: String(port),
        PATH: dir + ':/usr/bin:/bin',
      },
    })
    t.after(async () => {
      if (child.exitCode === null) {
        child.kill()
        await once(child, 'close')
      }
      rmSync(dir, { recursive: true, force: true })
    })
    await once(child.stdout, 'data')
    const origin = 'http://127.0.0.1:' + port
    const url = origin + '/api/admin/task-pool'
    const headers = { 'X-Tony-Pool': '1', 'Content-Type': 'application/json', origin }
    assert.equal((await fetch(url)).status, 403)
    assert.equal(
      (
        await fetch(url, {
          method: 'POST',
          headers: { ...headers, origin: 'https://other.invalid' },
          body: '{}',
        })
      ).status,
      403,
    )
    for (const name of ['/', '/boot.js', '/panel.mjs', '/theme.mjs', '/plan.mjs'])
      assert.equal((await fetch(origin + name)).status, 200)
    let state
    for (let i = 0; i < 40; i++) {
      state = await (await fetch(url, { headers })).json()
      if (!state.device.active) break
      await wait(50)
    }
    assert.equal(state.tasks[0].stage, success ? '待验收' : '暂停')
    assert.equal(state.tasks[0].auto, false)
    if (success) assert.equal(state.tasks[0].result, 'mock-result')
    assert.equal(state.revision, 2)
    assert.equal((await fetch(url, { method: 'POST', headers, body: JSON.stringify(data) })).status, 409)
  })
