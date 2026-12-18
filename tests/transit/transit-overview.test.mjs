import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { unpackOfferRow, unpackOffers } from '../../lib/transit/offerCompact.js'
import { ENGINEERING_WORKS } from '../../lib/site/engineeringWorks.js'
import {
  availabilityScatterOption,
  benchScatterOption,
  benchSiteOption,
  coreRankingOption,
  crowdQuestionOption,
  crowdTargetOption,
  popularModelOption,
  radarSeriesOption,
  siteAvailabilityOption,
} from '../../lib/transit/transitCharts.js'

const DATA_DIR = new URL('../../public/data/transit/', import.meta.url)

test('transit snapshot manifest and summary are present', async () => {
  const manifest = JSON.parse(await readFile(new URL('manifest.json', DATA_DIR), 'utf8'))
  const summary = JSON.parse(await readFile(new URL('summary.json', DATA_DIR), 'utf8'))
  assert.equal(manifest.schemaVersion, 1)
  assert.match(manifest.source.siteUrl, /zhongzhuancha\.com/)
  assert.ok(summary.coreSiteCount >= 10)
  assert.ok(summary.monitoringChannels >= 1)
  assert.ok(summary.siteTotal >= summary.coreSiteCount)
  assert.ok(summary.offerCount > 0)
  assert.ok(summary.offerModels > 0)
  assert.ok(summary.monitoredSites > 0)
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
test('transit chart options are generated from snapshot data without runtime errors', async () => {
  const [corePayload, monitoring, offers, radar, crowd, bench] = await Promise.all([
    readFile(new URL('core-sites.json', DATA_DIR), 'utf8').then(JSON.parse),
    readFile(new URL('monitoring-72h.json', DATA_DIR), 'utf8').then(JSON.parse),
    readFile(new URL('offers.compact.json', DATA_DIR), 'utf8').then(JSON.parse),
    readFile(new URL('radar.json', DATA_DIR), 'utf8').then(JSON.parse),
    readFile(new URL('crowdtest.json', DATA_DIR), 'utf8').then(JSON.parse),
    readFile(new URL('bench.json', DATA_DIR), 'utf8').then(JSON.parse),
  ])
  const unpacked = unpackOffers(offers)
  const coreOption = coreRankingOption(corePayload.items)
  assert.equal(coreOption.series[0].type, 'bar')
  assert.ok(coreOption.series[0].data.length > 0)
  assert.equal(coreOption.yAxis.data.length, coreOption.series[0].data.length)

  const scatter = availabilityScatterOption(monitoring.items)
  assert.ok(scatter.series.length > 0)
  assert.equal(scatter.xAxis.type, 'log')

  const siteOption = siteAvailabilityOption(monitoring.items)
  assert.ok(siteOption.yAxis.data.length > 0)

  const popular = popularModelOption(unpacked)
  assert.equal(popular.series.length, 2)
  assert.ok(popular.yAxis.data.length > 0)

  const firstVendor = Object.values(radar.vendors)[0]
  const radarOption = radarSeriesOption(firstVendor)
  assert.ok(radarOption.series.length > 0)

  const crowdOption = crowdQuestionOption(crowd.questions)
  assert.equal(crowdOption.series.length, 4)
  assert.ok(crowdOption.yAxis.data.length > 0)
  const targetOption = crowdTargetOption(crowd.questions)
  assert.ok(targetOption.yAxis.data.length > 0)

  const benchOption = benchSiteOption(bench.attempts)
  assert.ok(benchOption.yAxis.data.length > 0)
  const benchScatter = benchScatterOption(bench.attempts)
  assert.ok(benchScatter.series.length > 0)
})
