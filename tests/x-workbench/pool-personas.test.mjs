import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

import { interactionAgentCatalog } from '../../lib/interaction/agentPool.js'
import { defaultPersonaForHandle, poolPersonaCatalog } from '../../lib/x/workbench/poolPersonaDefaults.js'
import { loadPoolPersonas, mergePoolPersona, resolvePoolWorkbenchUserId } from '../../lib/x/workbench/poolPersonas.js'
import { POOL_ACCOUNT_LIMIT, PERSONA_LIMITS, planFor, validatePersona } from '../../lib/x/workbench/workbenchCore.js'
import { bindAccount, saveProfile } from '../../lib/x/workbench/workbenchStore.js'

function makeDb() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(readFileSync(new URL('../../migrations/0130_x_workbench.sql', import.meta.url), 'utf8'))
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => sqlite.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: sqlite.prepare(sql).run(...args).changes } }),
  })
  return { prepare: (sql) => stmt(sql), batch: async (list) => { for (const s of list) await s.run() } }
}

test('free 档账号上限与账号池数量一致', () => {
  assert.equal(POOL_ACCOUNT_LIMIT, 6)
  assert.equal(planFor().accounts, 6)
  assert.equal(interactionAgentCatalog().length, 6)
})

test('既定角色文案在人格长度限制内', () => {
  for (const agent of poolPersonaCatalog()) {
    const checked = validatePersona(agent.defaults)
    assert.equal(checked.ok, true, agent.handle)
    for (const [field, max] of Object.entries(PERSONA_LIMITS)) {
      assert.ok((agent.defaults[field] || '').length <= max, `${agent.handle}.${field}`)
    }
  }
})

test('站点人格优先于既定角色兜底', () => {
  const merged = mergePoolPersona({ role: '已存主号定位' }, 'tarsixseveneig1')
  assert.equal(merged.source, 'site')
  assert.equal(merged.persona.role, '已存主号定位')
  assert.ok(merged.persona.goal)
})

test('六路账号可全部绑定并出现在公开人格读取', async () => {
  const db = makeDb()
  const owner = 'owner-1'
  for (const agent of interactionAgentCatalog()) {
    assert.equal((await bindAccount(db, owner, agent.handle)).ok, true)
  }
  assert.equal((await bindAccount(db, owner, 'extraacct')).error, 'ACCOUNT_LIMIT')

  await saveProfile(db, owner, 'tarsixseveneig1', {
    persona: { role: '线上主号定位', goal: '稳住评论', tone: '短句专业' },
    memory: [{ text: '保留记忆' }],
  })

  const personas = await loadPoolPersonas(db)
  assert.equal(Object.keys(personas).length, 6)
  assert.equal(personas.tarsixseveneig1.persona.role, '线上主号定位')
  assert.equal(personas.tarsixseveneig1.source, 'site')
  assert.ok(personas.drbenjamin81269.persona.role)
  assert.equal(await resolvePoolWorkbenchUserId(db), owner)
})

test('公开首页组件展示角色设定区块', () => {
  const home = readFileSync(new URL('../../app/(x)/x-workbench/WorkbenchClient.jsx', import.meta.url), 'utf8')
  const operator = readFileSync(new URL('../../app/(x)/x-workbench/OperatorClient.jsx', import.meta.url), 'utf8')
  assert.match(home, /personaBlock/)
  assert.match(home, /selected\.persona/)
  assert.match(operator, /PersonaRolesTab/)
  assert.match(operator, /角色设定/)
})