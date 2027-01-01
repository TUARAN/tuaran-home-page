import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'

import { createRequire } from 'node:module'

import {
  INTERACTION_MARKET_ZH,
  X_INTERACTION_AGENT_POOL,
  findInteractionAgent,
  interactionAgentCatalog,
  interactionAgentHandles,
} from '../../lib/interaction/agentPool.js'

const require = createRequire(import.meta.url)
const extensionAgents = require('../../tools/x-reply-clipboard-extension/interactionAgentHandles.js')
const extensionPool = require('../../tools/x-reply-clipboard-extension/interactionAgentPool.js')
import { defaultPersonaForHandle } from '../../lib/x/workbench/poolPersonaDefaults.js'

test('shared agent pool lists all handles and scales by editing one file', () => {
  assert.equal(X_INTERACTION_AGENT_POOL.length, 5)
  assert.deepEqual(interactionAgentHandles('zh'), [
    'tarsixseveneig1',
    'TuaranX',
    'tuaran003',
    'DrBenjamin81269',
    'DrBenjamin5102',
  ])
  assert.deepEqual(interactionAgentHandles('en'), ['mHCncHeboklldif'])
  assert.equal(interactionAgentHandles().length, 6)
  assert.equal(findInteractionAgent('@TuaranX')?.name, '阿富算小账')
  assert.equal(findInteractionAgent('tuaran003')?.name, '十三号搭子')
  assert.equal(findInteractionAgent('drbenjamin81269')?.name, '阿灯又报错了')
  assert.equal(findInteractionAgent('DrBenjamin5102')?.name, '阿柒看稿')
})

test('extension notification policy reuses the same interaction agent handles', () => {
  assert.deepEqual(
    [...extensionAgents.HANDLES].map((handle) => handle.toLowerCase()).sort(),
    interactionAgentHandles().map((handle) => handle.toLowerCase()).sort(),
  )
})

test('extension agent pool file stays in sync with agentPool.js', () => {
  assert.deepEqual(
    extensionPool.CATALOG.map((entry) => `${entry.handle.toLowerCase()}:${entry.market}`).sort(),
    interactionAgentCatalog().map((entry) => `${entry.handle.toLowerCase()}:${entry.market}`).sort(),
  )
  for (const agent of X_INTERACTION_AGENT_POOL) assert.equal(agent.market, INTERACTION_MARKET_ZH)
  assert.equal(findInteractionAgent('mHCncHeboklldif')?.market, 'en')
  assert.equal(findInteractionAgent('mHCncHeboklldif')?.name, 'Lantern After Hours')
})

test('extension agent pool carries generated default personas for every handle', () => {
  for (const agent of interactionAgentCatalog()) {
    const expected = defaultPersonaForHandle(agent.handle)
    assert.equal(extensionPool.findAgent(agent.handle).name, agent.name)
    const actual = extensionPool.personaForHandle(agent.handle)
    assert.deepEqual(actual, expected)
    assert.deepEqual(extensionPool.findAgent(agent.handle)?.persona, expected)
  }
  const main = extensionPool.personaForHandle('tarsixseveneig1')
  assert.match(main.role, /^主号。技术作家\/个人站长/)
  assert.doesNotMatch(main.role, /涂智岩|2aran\.com/)
})
test('每个公开账号都有独立的 X 头像', () => {
  const handles = interactionAgentHandles()
  const images = handles.map(handle => {
    const image = readFileSync(new URL(`../../public/images/x-agents/${handle.toLowerCase()}.jpg`, import.meta.url))
    assert.equal(image.readUInt16BE(0), 0xffd8, handle)
    return image.toString('base64')
  })
  assert.equal(new Set(images).size, handles.length)
})
