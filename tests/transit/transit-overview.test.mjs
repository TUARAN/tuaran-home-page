import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { unpackOfferRow, unpackOffers } from '../../lib/transit/offerCompact.js'
import { ENGINEERING_WORKS } from '../../lib/site/engineeringWorks.js'

const DATA_DIR = new URL('../../public/data/transit/', import.meta.url)

test('transit snapshot manifest and summary are present', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.json', DATA_DIR), 'utf8'))
  const summary = JSON.parse(await readFile(new URL('summary.json', DATA_DIR), 'utf8'))
  assert.equal(manifest.schemaVersion, 1)
  assert.match(manifest.source.siteUrl, /zhongzhuancha\.com/)
  assert.ok(summary.coreSiteCount >= 10)
  assert.ok(summary.monitoringChannels >= 1)
})

test('compact offer rows unpack to typed quote objects', async () => {
  const dictionary = JSON.parse(await readFile(new URL('offers.compact.json', DATA_DIR), 'utf8'))
  const first = unpackOfferRow(dictionary.rows[0], dictionary)
  assert.ok(first.siteSlug)
  assert.ok(first.model)
  assert.ok(first.source)
  const all = unpackOffers(dictionary)
  assert.equal(all.length, dictionary.rows.length)
})

test('engineering works registers transit overview page', () => {
  const work = ENGINEERING_WORKS.find((item) => item.id === 'transit-overview')
  assert.ok(work)
  assert.equal(work.href, '/transit-overview')
})