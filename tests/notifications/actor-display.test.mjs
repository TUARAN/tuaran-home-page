import assert from 'node:assert/strict'
import test from 'node:test'

import {
  isPlaceholderActorName,
  resolveActorDisplay,
  displayNameForVoterKey,
} from '../../lib/site/notificationActorDisplay.js'

test('placeholder like notifications resolve to distinct visitor labels', () => {
  const a = resolveActorDisplay({
    actorUserId: 'visitor:abc123def4567890',
    actorUserName: '一位访客',
    actorUserProvider: 'guest',
  })
  const b = resolveActorDisplay({
    actorUserId: 'visitor:zzz999def4567890',
    actorUserName: '一位访客',
    actorUserProvider: 'guest',
  })
  assert.notEqual(a.actorUserName, b.actorUserName)
  assert.notEqual(a.avatarSeed, b.avatarSeed)
  assert.match(a.actorUserName, /访客/)
})

test('real login names are left unchanged', () => {
  const row = resolveActorDisplay({
    actorUserId: 'github:123',
    actorUserName: 'TUARAN',
    actorUserImage: 'https://example.com/a.png',
  })
  assert.equal(row.actorUserName, 'TUARAN')
  assert.equal(row.actorUserImage, 'https://example.com/a.png')
})

test('voter_key listing uses the same labels as notifications', () => {
  assert.equal(isPlaceholderActorName('一位访客'), true)
  const who = displayNameForVoterKey('visitor:abc123def4567890')
  assert.ok(who.label.length > 4)
  assert.equal(who.avatarSeed, 'visitor:abc123def4567890')
})