/**
 * 从「中转查」公开只读接口生成本地快照，供 /transit-overview 按需加载。
 * 数据来源：https://zhongzhuancha.com/api/transit/*
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const OUT_DIR = path.join(ROOT, 'public/data/transit')

const SOURCE = {
  name: '中转查',
  siteUrl: 'https://zhongzhuancha.com',
  apiBase: 'https://zhongzhuancha.com/api/transit',
  disclaimer:
    '数据镜像自中转查公开接口，仅反映抓取时刻的观察结果；不等于任一服务商实时可用或资金安全。请保留来源与更新时间。',
}

const CHANNEL_LABELS = ['常规按量分组', '超低倍特惠池', '官转通道（待核验）', '订阅额度扣减']

const FETCH_TIMEOUT_MS = 60_000

async function fetchJson(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`)
    return response.json()
  } finally {
    clearTimeout(timer)
  }
}

async function fetchAllSites() {
  const first = await fetchJson(`${SOURCE.apiBase}/sites?page=1`)
  const pageCount = Number(first.pageCount) || 1
  const items = [...(first.items || [])]
  const offerItems = [...(first.offers?.items || [])]
  for (let page = 2; page <= pageCount; page += 1) {
    const payload = await fetchJson(`${SOURCE.apiBase}/sites?page=${page}`)
    items.push(...(payload.items || []))
    offerItems.push(...(payload.offers?.items || []))
  }
  return {
    items,
    total: first.total,
    directoryTotal: first.directoryTotal,
    offerItems,
    generatedAt: first.generatedAt,
  }
}

function isCoreSite(site) {
  return site?.id && !String(site.id).startsWith('directory')
}

function trimCoreSite(site) {
  return {
    slug: site.slug,
    name: site.name,
    domain: site.domain,
    url: site.url,
    description: site.description,
    minimumRecharge: site.minimumRecharge,
    priceText: site.priceText,
    availability: site.availability,
    latency: site.latency,
    checkedAt: site.checkedAt,
    probeStatus: site.probeStatus,
    supportsRefund: site.supportsRefund,
    supportsInvoice: site.supportsInvoice,
    rank: site.rank,
    score: site.score,
    completionSamples: site.completionSamples,
    completionPassed: site.completionPassed,
    profileObservedAt: site.profileObservedAt,
    models: site.models || [],
    modelHealth: (site.modelHealth || []).map((row) => ({
      vendor: row.vendor,
      total: row.total,
      passed: row.passed,
    })),
  }
}

function trimDirectorySite(site) {
  return {
    slug: site.slug,
    name: site.name,
    domain: site.domain,
    availability: site.availability,
    probeStatus: site.probeStatus,
    rank: site.rank,
  }
}

function compactOffers(offerRows, siteSlugByName) {
  const sources = []
  const sourceIndex = new Map()
  const groups = []
  const groupIndex = new Map()
  const labelIndex = new Map(CHANNEL_LABELS.map((label, index) => [label, index]))
  const rows = []

  for (const offer of offerRows) {
    if (!offer?.source) continue
    if (!sourceIndex.has(offer.source)) {
      sourceIndex.set(offer.source, sources.length)
      sources.push(offer.source)
    }
    if (!groupIndex.has(offer.group)) {
      groupIndex.set(offer.group, groups.length)
      groups.push(offer.group)
    }
    rows.push([
      offer.siteSlug || siteSlugByName.get(offer.siteName) || offer.siteName,
      offer.model,
      offer.vendor,
      groupIndex.get(offer.group),
      labelIndex.has(offer.channelNatureLabel) ? labelIndex.get(offer.channelNatureLabel) : -1,
      offer.billing,
      offer.currency,
      offer.multiplier,
      offer.input,
      offer.output,
      offer.cacheRead,
      offer.cacheWrite,
      sourceIndex.get(offer.source),
      offer.observedAt,
    ])
  }

  return { sources, groups, labels: CHANNEL_LABELS, rows }
}

function trimMonitoring(payload) {
  const items = (payload.items || []).map((item) => ({
    siteSlug: item.siteSlug,
    siteName: item.siteName,
    group: item.group,
    channelType: item.channelType,
    multiplier: item.multiplier,
    model: item.model,
    protocol: item.protocol,
    total: item.total,
    passed: item.passed,
    failed: item.failed,
    auth: item.auth,
    unsupported: item.unsupported,
    slow: item.slow,
    availability: item.availability,
    latency: item.latency,
    firstToken: item.firstToken,
    tps: item.tps,
    checkedAt: item.checkedAt,
    latestStatus: item.latestStatus,
    stale: item.stale,
    series: (item.buckets || []).map((bucket) => (
      bucket
        ? [
            bucket.total,
            bucket.passed,
            bucket.latency != null ? Math.round(bucket.latency) : null,
          ]
        : null
    )),
  }))
  return {
    generatedAt: payload.generatedAt,
    hours: payload.hours,
    summary24h: payload.summary24h,
    items,
  }
}

function trimRadar(payload) {
  const vendors = {}
  for (const [key, vendor] of Object.entries(payload.vendors || {})) {
    vendors[key] = {
      vendor: vendor.vendor,
      sourceName: vendor.sourceName,
      sourceHost: vendor.sourceHost,
      sourceUrl: vendor.sourceUrl,
      observedAt: vendor.observedAt,
      headline: vendor.headline,
      scoreMax: vendor.scoreMax,
      scoreUnit: vendor.scoreUnit,
      stale: vendor.stale,
      series: (vendor.series || []).map((series) => ({
        label: series.label,
        points: (series.points || []).map((point) => ({
          label: point.label,
          score: point.score,
          effort: point.effort,
        })),
      })),
      matrixRows: (vendor.matrixRows || []).map((row) => ({
        modelId: row.modelId,
        modelName: row.modelName,
        cells: (row.cells || []).map((cell) => ({
          score: cell.score,
          effort: cell.effort,
          interval: cell.interval,
        })),
      })),
    }
  }
  return { vendors }
}

function trimBench(payload) {
  const attempts = (payload.attempts || []).map((row) => ({
    task: row.task,
    agent: row.agent,
    model: row.model,
    verdict: row.verdict,
    category: row.category,
    currency: row.currency,
    siteSlug: row.siteSlug,
    cost: row.cost,
    outputTps: row.outputTps,
    startedAt: row.startedAt,
    finishedAt: row.finishedAt,
    channel: row.channel,
  }))
  return { attempts, generatedAt: payload.generatedAt }
}

function trimCrowdtest(payload) {
  return {
    generatedAt: payload.generatedAt,
    totalQuestions: payload.totalQuestions,
    questions: (payload.questions || []).map((question) => ({
      questionId: question.questionId,
      questionTitle: question.questionTitle,
      kind: question.kind,
      category: question.category,
      expectedAnswer: question.expectedAnswer,
      entries: (question.entries || []).map((entry) => ({
        targetHost: entry.targetHost,
        groupName: entry.groupName,
        groupMultiplier: entry.groupMultiplier,
        sampleTier: entry.sampleTier,
        submittedModel: entry.submittedModel,
        actualModel: entry.actualModel,
        verdict: entry.verdict,
        totalMs: entry.totalMs,
        outputTps: entry.outputTps,
        cost: entry.cost,
        createdAt: entry.createdAt,
      })),
    })),
  }
}

function buildSummary({ sites, coreSites, monitoring, bench, crowdtest, offers }) {
  const monItems = monitoring.items || []
  let total = 0
  let passed = 0
  const monitoredSites = new Set()
  for (const item of monItems) {
    total += Number(item.total) || 0
    passed += Number(item.passed) || 0
    if (item.siteSlug) monitoredSites.add(item.siteSlug)
  }
  const availability = total > 0 ? passed / total : null
  const benchAttempts = bench.attempts || []
  const benchPassed = benchAttempts.filter((row) => row.verdict === 'passed').length
  const crowdEntries = (crowdtest.questions || []).reduce(
    (sum, question) => sum + (question.entries?.length || 0),
    0,
  )
  const offerRows = offers?.rows || []
  const offerSites = new Set()
  const offerModels = new Set()
  for (const row of offerRows) {
    if (row[0]) offerSites.add(row[0])
    if (row[1]) offerModels.add(row[1])
  }
  return {
    siteTotal: sites.length,
    siteSampled: sites.filter((site) => (Number(site.completionSamples) || 0) > 0).length,
    coreSiteCount: coreSites.length,
    monitoringChannels: monItems.length,
    monitoredSites: monitoredSites.size,
    monitoringSamples: total,
    monitoringPassed: passed,
    monitoringAvailability: availability,
    offerCount: offerRows.length,
    offerSites: offerSites.size,
    offerModels: offerModels.size,
    benchAttempts: benchAttempts.length,
    benchPassed,
    crowdQuestions: crowdtest.totalQuestions || (crowdtest.questions || []).length,
    crowdEntries,
    partial: false,
  }
}

async function loadLocalCache() {
  const cacheDir = process.env.TRANSIT_SNAPSHOT_CACHE
  if (!cacheDir) return null
  const read = (name) => readFile(path.join(cacheDir, name), 'utf8').then(JSON.parse)
  return {
    sitesBundle: await read('zz_all_sites.json').catch(() => null),
    sitesPages: null,
    monitoring72: await read('zz_mon_72.json').catch(() => null),
    radar: await read('zz_transit_radar-snapshots.json').catch(() => null),
    bench: await read('zz_transit_bench_results.json').catch(() => null),
    crowd: await read('zz_transit_crowdtest_comparison.json').catch(() => null),
    offersFlat: await read('zz_all_offers.json').catch(() => null),
  }
}

async function main() {
  const generatedAt = new Date().toISOString()
  const cache = await loadLocalCache()

  let siteItems = []
  let embeddedOffers = null
  let sitesGeneratedAt = null
  let directoryTotal = 0

  if (Array.isArray(cache?.sitesBundle) && cache.sitesBundle.length) {
    siteItems = cache.sitesBundle
  } else {
    const sitesPayload = await fetchAllSites()
    siteItems = sitesPayload.items
    embeddedOffers = sitesPayload.offerItems
    sitesGeneratedAt = sitesPayload.generatedAt
    directoryTotal = sitesPayload.directoryTotal
  }

  const coreSites = siteItems.filter(isCoreSite).map(trimCoreSite)
  const directorySites = siteItems.filter((site) => !isCoreSite(site)).map(trimDirectorySite)
  directoryTotal = directoryTotal || directorySites.length

  const monitoring =
    cache?.monitoring72 ||
    (await fetchJson(`${SOURCE.apiBase}/monitoring?hours=72`))
  const radar =
    cache?.radar ||
    (await fetchJson(`${SOURCE.apiBase}/radar-snapshots`))
  const bench =
    cache?.bench ||
    (await fetchJson(`${SOURCE.apiBase}/bench/results`))
  const crowd =
    cache?.crowd ||
    (await fetchJson(`${SOURCE.apiBase}/crowdtest/comparison`))

  let offerRows = cache?.offersFlat
  if (!offerRows?.length && embeddedOffers?.length) {
    offerRows = embeddedOffers
  }
  if (!offerRows?.length) {
    const sitesForOffers = await fetchAllSites()
    if (sitesForOffers.offerItems?.length) {
      offerRows = sitesForOffers.offerItems
    }
  }

  const siteSlugByName = new Map(siteItems.map((site) => [site.name, site.slug]))
  const offersCompact = compactOffers(offerRows || [], siteSlugByName)

  const manifest = {
    schemaVersion: 1,
    generatedAt,
    source: SOURCE,
    sitesObservedAt: sitesGeneratedAt,
    directoryTotal,
    files: {
      summary: 'summary.json',
      coreSites: 'core-sites.json',
      directory: 'directory-index.json',
      monitoring72h: 'monitoring-72h.json',
      offersCompact: 'offers.compact.json',
      radar: 'radar.json',
      bench: 'bench.json',
      crowdtest: 'crowdtest.json',
    },
  }

  const trimmedMonitoring = trimMonitoring(monitoring)
  const trimmedBench = trimBench(bench)
  const trimmedCrowd = trimCrowdtest(crowd)
  const summary = {
  ...buildSummary({
      sites: siteItems,
      coreSites,
      monitoring: trimmedMonitoring,
      bench: trimmedBench,
      crowdtest: trimmedCrowd,
      offers: offersCompact,
    }),
    observedAt: {
      monitoring: trimmedMonitoring.generatedAt,
      radar: radar?.vendors ? Object.values(radar.vendors)[0]?.observedAt : null,
      bench: trimmedBench.generatedAt,
      crowd: trimmedCrowd.generatedAt,
    },
  }

  await mkdir(OUT_DIR, { recursive: true })
  const writes = [
    ['manifest.json', manifest],
    ['summary.json', summary],
    ['core-sites.json', { generatedAt, items: coreSites }],
    ['directory-index.json', { generatedAt, total: directoryTotal, items: directorySites }],
    ['monitoring-72h.json', trimmedMonitoring],
    ['offers.compact.json', offersCompact],
    ['radar.json', trimRadar(radar)],
    ['bench.json', trimmedBench],
    ['crowdtest.json', trimmedCrowd],
  ]
  for (const [name, body] of writes) {
    await writeFile(
      path.join(OUT_DIR, name),
      `${JSON.stringify(body)}\n`,
      'utf8',
    )
  }

  const sizes = await Promise.all(
    writes.map(async ([name]) => {
      const stat = await readFile(path.join(OUT_DIR, name), 'utf8')
      return `${name} ${(Buffer.byteLength(stat) / 1024).toFixed(1)} KiB`
    }),
  )
  console.log('Wrote transit snapshot to', OUT_DIR)
  for (const line of sizes) console.log(' ', line)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})