import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { changeTask, readTasks, sessionEnd } from '../../lib/ai/resetTasks.mjs'

const now = Date.parse('2026-12-28T08:00:00+08:00')
const hour = 3600000
const create = { action: 'create', title: '补测试', criteria: '提供测试结果', budget: 12, hours: 2 }

function database() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../../migrations/0177_reset_tasks.sql', import.meta.url), 'utf8'))
  return {
    prepare(sql) {
      const stmt = db.prepare(sql)
      return { bind: (...params) => ({
        run: () => ({ meta: stmt.run(...params) }),
        all: () => ({ results: stmt.all(...params) }),
      }) }
    },
  }
}

test('only confirmed direct resets start a 24h market session', () => {
  const event = { type: 'direct_reset', status: 'confirmed', confirmedAt: new Date(now).toISOString() }
  assert.equal(sessionEnd([{ ...event, type: 'reset_credit' }, { ...event, status: 'announced' }], now), 0)
  assert.equal(sessionEnd([event], now - 1), 0)
  assert.equal(sessionEnd([event], now), now + 24 * hour)
  assert.equal(sessionEnd([event], now + 24 * hour), 0)
})

test('one claimant, private delivery, owner can accept after deadline', async () => {
  const db = database()
  await changeTask(db, 'a', create, now)
  const publicData = await readTasks(db, null, now)
  const [{ id }] = publicData.board
  assert.equal(publicData.signedIn, false)
  assert.equal('owner' in publicData.board[0], false)
  const act = (user, action, at = now) => changeTask(db, user, { id, action, delivery: 'private' }, at)
  assert.equal(await act('a', 'claim'), false)
  assert.deepEqual(await Promise.all([act('b', 'claim'), act('c', 'claim')]), [true, false])
  assert.equal(await act('a', 'cancel'), false)
  assert.equal(await act('c', 'submit'), false)
  assert.equal(await act('b', 'submit'), true)
  assert.equal(await act('b', 'release'), false)
  assert.equal(await act('b', 'accept'), false)
  for (const user of [null, 'c']) {
    const data = await readTasks(db, user, now)
    assert.deepEqual(data.board, [])
    assert.deepEqual(data.orders, [])
  }
  assert.equal((await readTasks(db, 'a', now)).orders[0].delivery, 'private')
  assert.equal(await act('a', 'accept', now + 3 * hour), true)
  assert.equal(await act('a', 'accept'), false)
  assert.equal((await readTasks(db, 'b', now)).orders[0].status, 'accepted')
})

test('release, cancellation and deadline guards', async () => {
  const db = database()
  await changeTask(db, 'a', create, now)
  const [{ id }] = (await readTasks(db, 'b', now)).board
  const act = (user, action, at = now) => changeTask(db, user, { id, action, delivery: 'x' }, at)
  const end = now + 2 * hour
  assert.equal((await readTasks(db, null, end)).board.length, 0)
  assert.equal(await act('b', 'claim', end), false)
  assert.equal(await act('b', 'claim'), true)
  assert.equal(await act('b', 'submit', end), false)
  assert.equal(await act('a', 'release'), false)
  assert.equal(await act('b', 'release'), true)
  assert.equal(await act('b', 'cancel'), false)
  assert.equal(await act('a', 'cancel'), true)
  assert.equal(await act('b', 'claim'), false)
})

test('validate budget, deadline, content and daily posting limit', async () => {
  const db = database()
  for (const bad of [{ budget: 0 }, { budget: 1.5 }, { hours: 0 }, { title: ' ' }, { criteria: 'x'.repeat(1201) }]) {
    await assert.rejects(changeTask(db, 'a', { ...create, ...bad }, now), RangeError)
  }
  for (let i = 0; i < 20; i++) await changeTask(db, 'a', create, now)
  await assert.rejects(changeTask(db, 'a', create, now), RangeError)
  assert.equal(await changeTask(db, 'a', create, now + 24 * hour), true)
})
