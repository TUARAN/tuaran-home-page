import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  buildRanbiOnchainManifest,
  canonicalRanbiOnchainManifest,
  hashRanbiOnchainManifest,
  manifestJsonBytes,
  RANBI_ONCHAIN_MANIFEST_SCHEMA,
} from '../lib/ledger/ranbiOnchainManifest.js'
import {
  RANBI_ONCHAIN_ANCHOR_RECORD,
  RANBI_ONCHAIN_RELEASE,
  RANBI_ONCHAIN_LEDGER_FILE,
  isRanbiLedgerOnchainLive,
} from '../lib/markets/ranbiOnchainLedger.js'

test('onchain manifest stays compact and hashes the public ledger summary', async () => {
  const ledger = {
    generatedAt: '2026-12-01T00:00:00.000Z',
    snapshotHash: 'abc',
    snapshot: {
      schema: 'ranbi-public-ledger/v1',
      transfersHash: 'def',
      transferCount: 3,
      totalSupply: 21000000,
      circulating: 10,
      burned: 1,
      consistent: true,
    },
  }
  const manifest = buildRanbiOnchainManifest(ledger)
  assert.equal(manifest.schema, RANBI_ONCHAIN_MANIFEST_SCHEMA)
  assert.equal(manifest.transferCount, 3)
  const bytes = manifestJsonBytes(manifest)
  assert.ok(bytes.byteLength < 24_000)
  const parsed = JSON.parse(new TextDecoder().decode(bytes).trim())
  assert.equal(await hashRanbiOnchainManifest(manifest), await hashRanbiOnchainManifest(parsed))
  assert.equal(canonicalRanbiOnchainManifest(manifest).includes('email:'), false)
})

test('ledger pages surface BNB anchor banner and onchain release route', async () => {
  const [ledgerPage, onchainPage, banner] = await Promise.all([
    readFile(new URL('../app/(site)/ranbi/ledger/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/ranbi/ledger/onchain/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(site)/ranbi/ledger/RanbiLedgerOnchainBanner.jsx', import.meta.url), 'utf8'),
  ])
  assert.match(ledgerPage, /RanbiLedgerOnchainBanner/)
  assert.match(banner, /燃币消耗与公开转账记录已写入区块链/)
  assert.match(onchainPage, /SiteRegistry\.putFile/)
  assert.match(onchainPage, /tapeout-xiangqi/)
  assert.match(onchainPage, /主网锚定过程/)
  assert.match(RANBI_ONCHAIN_ANCHOR_RECORD.obstacles.map((o) => o.title).join(' '), /RPC rate limit/)
  assert.equal(RANBI_ONCHAIN_LEDGER_FILE.startsWith('/ranbi-ledger/'), true)
  assert.equal(isRanbiLedgerOnchainLive(), RANBI_ONCHAIN_RELEASE.status === 'live' && /^0x/.test(RANBI_ONCHAIN_RELEASE.transactionHash))
})