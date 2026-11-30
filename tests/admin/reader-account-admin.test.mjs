import assert from 'node:assert/strict'
import test from 'node:test'

import {
  readerAccountSearchHref,
  readerAccountSearchQuery,
  readerAccountUserId,
  readerUnlockAdminHref,
} from '../../lib/admin/readerAccountAdmin.mjs'

test('reader account mapping only applies to guest and logged-in identities', () => {
  assert.equal(readerAccountUserId({ key: 'guest:abc-123', type: 'guest' }), 'guest:abc-123')
  assert.equal(readerAccountUserId({ key: 'github:99', type: 'user' }), 'github:99')
  assert.equal(readerAccountUserId({ key: 'deadbeef', type: 'anonymous' }), '')
})

test('reader unlock admin href routes guests to the guest modal and accounts to points ledger', () => {
  assert.equal(
    readerUnlockAdminHref('guest:abc-123'),
    '/admin/users?tab=guests&guestUnlock=guest%3Aabc-123',
  )
  assert.equal(
    readerUnlockAdminHref('github:99'),
    '/admin/points?userId=github%3A99&view=ledger',
  )
  assert.equal(readerUnlockAdminHref(''), null)
})

test('reader account search href routes to the users console search box', () => {
  assert.equal(
    readerAccountSearchQuery({ key: 'guest:52bcac9b-f36c-4afd-b2b9-d4ea08220667', type: 'guest' }),
    '52bcac',
  )
  assert.equal(
    readerAccountSearchHref({ key: 'guest:52bcac9b-f36c-4afd-b2b9-d4ea08220667', type: 'guest' }),
    '/admin/users?tab=guests&q=52bcac',
  )
  assert.equal(
    readerAccountSearchHref({ key: 'github:99', type: 'user' }),
    '/admin/users?q=github%3A99',
  )
  assert.equal(readerAccountSearchHref({ key: 'deadbeef', type: 'anonymous' }), null)
})

test('reader unlock admin href can carry a return destination', () => {
  assert.equal(
    readerUnlockAdminHref('guest:abc-123', '/admin/content-weekly?days=1#reading'),
    '/admin/users?tab=guests&guestUnlock=guest%3Aabc-123&returnTo=%2Fadmin%2Fcontent-weekly%3Fdays%3D1%23reading',
  )
})