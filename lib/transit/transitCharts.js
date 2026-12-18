/**
 * 中转服务总览的纯数据可视化配置生成器。
 * 不依赖 echarts 运行时，由客户端动态加载 echarts 后 setOption。
 */

import { formatLatencyMs, formatNumber, formatPercent, formatPrice } from './transitFormat.js'

export function chartTheme(dark = false) {
  return dark
    ? {
        ink: '#e8efe9',
        muted: '#9ca9a3',
        line: 'rgba(255,255,255,0.12)',
        panel: '#111916',
        accent: '#6bcbbb',
        accentSoft: '#3d7c70',
        warm: '#d6a85a',
        good: '#6bcbbb',
        warn: '#d6a85a',
        risk: '#e08a80',
        blue: '#84b4e0',
        purple: '#b59bdb',
        neutral: '#8a9690',
      }
    : {
        ink: '#15201c',
        muted: '#69756f',
        line: '#e0e5df',
        panel: '#ffffff',
        accent: '#216e61',
        accentSoft: '#a9cdc0',
        warm: '#b07a2a',
        good: '#216e61',
        warn: '#b07a2a',
        risk: '#b0433a',
        blue: '#3b6f9e',
        purple: '#7a5aa6',
        neutral: '#8a948e',
      }
}

function familyColor(family, t) {
  if (family === 'Claude') return t.good
  if (family === 'GPT') return t.warm
  if (family === 'Gemini') return t.blue
  if (family === 'DeepSeek') return t.purple
  if (family === 'Grok') return t.risk
  if (family === 'Qwen') return t.accent
  if (family === 'GLM') return t.blue
  if (family === 'Kimi') return t.purple
  return t.neutral
}

export function familyOfModel(model = '') {
  const value = String(model).toLowerCase()
  if (value.includes('claude')) return 'Claude'
  if (value.includes('gemini')) return 'Gemini'
  if (value.includes('grok')) return 'Grok'
  if (value.includes('deepseek')) return 'DeepSeek'
  if (value.includes('qwen') || value.includes('qwq')) return 'Qwen'
  if (value.includes('glm') || value.includes('zhipu')) return 'GLM'
  if (value.includes('kimi') || value.includes('moonshot')) return 'Kimi'
  if (value.includes('gpt') || value.includes('codex')) return 'GPT'
  return '其他'
}

export function channelLabelColor(label, t) {
  if (label === '常规按量分组') return t.accent
  if (label === '超低倍特惠池') return t.warm
  if (label === '官转通道（待核验）') return t.blue
  if (label === '订阅额度扣减') return t.purple
  return t.neutral
}

function tooltipBase(t) {
  return {
    backgroundColor: t.panel,
    borderColor: t.line,
    borderWidth: 1,
    padding: [10, 12],
    textStyle: { color: t.ink, fontSize: 12, lineHeight: 18 },
    confine: true,
  }
}

function axisLabel(t, extra = {}) {
  return { color: t.muted, fontSize: 11, ...extra }
}

function splitLine(t) {
  return { lineStyle: { color: t.line, type: 'dashed' } }
}

function median(values) {
  const sorted = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b)
  if (!sorted.length) return null
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

export function coreRankingOption(sites = [], dark = false) {
  const t = chartTheme(dark)
  const rows = [...sites]
    .filter((site) => Number.isFinite(Number(site.score)))
    .sort((left, right) => Number(right.score) - Number(left.score))
    .slice(0, 12)

  return {
    animation: false,
    grid: { left: 8, right: 48, top: 8, bottom: 22, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: dark ? 'rgba(255,255,255,0.04)' : 'rgba(21,32,28,0.04)' } },
      formatter(params) {
        const site = rows[params?.[0]?.dataIndex ?? 0]
        if (!site) return ''
        return `<strong>${escapeHtml(site.name)}</strong><br/>综合评分 ${formatNumber(site.score, 2)}<br/>72h 可用率 ${formatPercent(site.availability)}<br/>延迟 ${formatLatencyMs(site.latency)}<br/>样本 ${formatNumber(site.completionPassed)} / ${formatNumber(site.completionSamples)}`
      },
    },
    xAxis: {
      type: 'value',
      max: 100,
      axisLabel: axisLabel(t),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((site) => site.name),
      axisLabel: axisLabel(t, { color: t.ink, width: 92, overflow: 'truncate' }),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        type: 'bar',
        data: rows.map((site) => Number(site.score)),
        barWidth: 12,
        itemStyle: {
          borderRadius: [0, 7, 7, 0],
          color: (params) => (params.dataIndex < 3 ? t.accent : t.accentSoft),
        },
        label: {
          show: true,
          position: 'right',
          color: t.muted,
          fontSize: 10,
          formatter: (params) => formatNumber(params.value, 1),
        },
      },
    ],
  }
}

export function availabilityScatterOption(items = [], dark = false) {
  const t = chartTheme(dark)
  const groups = new Map()
  let minLatency = Infinity
  let maxLatency = 0

  for (const item of items) {
    const availability = item.availability == null ? null : Number(item.availability) * 100
    const latency = Number(item.firstToken ?? item.latency)
    const total = Number(item.total) || 0
    if (availability == null || !Number.isFinite(availability) || !Number.isFinite(latency) || latency <= 0) continue
    minLatency = Math.min(minLatency, latency)
    maxLatency = Math.max(maxLatency, latency)
    const family = familyOfModel(item.model)
    const bucket = groups.get(family) || []
    bucket.push({
      value: [latency, availability],
      samples: total,
      siteName: item.siteName || item.siteSlug,
      siteSlug: item.siteSlug,
      group: item.group,
      model: item.model,
      passed: item.passed ?? 0,
      latency: item.latency,
      firstToken: item.firstToken,
      tps: item.tps,
    })
    groups.set(family, bucket)
  }

  const familyOrder = ['Claude', 'GPT', 'Gemini', 'DeepSeek', 'Grok', 'Qwen', 'GLM', 'Kimi', '其他']
  const series = familyOrder
    .filter((family) => groups.has(family))
    .map((family) => ({
      name: family,
      type: 'scatter',
      data: groups.get(family),
      symbolSize(value, params) {
        const samples = Number(params?.data?.samples) || 1
        return Math.max(7, Math.min(26, 6 + Math.sqrt(samples) * 1.5))
      },
      itemStyle: {
        color: familyColor(family, t),
        opacity: 0.78,
        borderColor: t.panel,
        borderWidth: 1,
      },
      emphasis: { focus: 'series', itemStyle: { opacity: 1 } },
    }))

  return {
    animation: false,
    legend: {
      top: 0,
      left: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 14,
      textStyle: { color: t.muted, fontSize: 11 },
    },
    grid: { left: 8, right: 18, top: 38, bottom: 26, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'item',
      formatter(params) {
        const data = params.data || {}
        const value = data.value || params.value || []
        const latency = data.firstToken ?? data.latency
        return [
          `<strong>${escapeHtml(data.siteName || data.siteSlug)}</strong>`,
          `${escapeHtml(data.group || '')} · <span style="opacity:.7">${escapeHtml(data.model || '')}</span>`,
          `可用率 <b>${Number(value[1]).toFixed(1)}%</b>（${formatNumber(data.passed)}/${formatNumber(data.samples)}）`,
          `首字 ${formatLatencyMs(latency)} · 延迟 ${formatLatencyMs(data.latency)}`,
          `TPS ${data.tps != null ? formatNumber(data.tps, 1) : '—'}`,
        ].join('<br/>')
      },
    },
    xAxis: {
      type: minLatency > 0 ? 'log' : 'value',
      name: '首字延迟（ms，对数）',
      nameLocation: 'middle',
      nameGap: 30,
      nameTextStyle: { color: t.muted, fontSize: 11 },
      axisLabel: axisLabel(t, { formatter: (value) => formatLatencyMs(value) }),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      name: '可用率 %',
      nameTextStyle: { color: t.muted, fontSize: 11 },
      axisLabel: axisLabel(t, { formatter: '{value}%' }),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    series,
  }
}

export function siteAvailabilityOption(items = [], dark = false) {
  const t = chartTheme(dark)
  const bySite = new Map()
  for (const item of items) {
    const key = item.siteSlug || item.siteName || 'unknown'
    const bucket = bySite.get(key) || {
      slug: key,
      name: item.siteName || item.siteSlug || key,
      total: 0,
      passed: 0,
      channels: 0,
    }
    bucket.total += Number(item.total) || 0
    bucket.passed += Number(item.passed) || 0
    bucket.channels += 1
    bySite.set(key, bucket)
  }
  const rows = [...bySite.values()]
    .filter((row) => row.total > 0)
    .map((row) => ({ ...row, availability: row.passed / row.total }))
    .sort((left, right) => right.availability - left.availability)

  return {
    animation: false,
    grid: { left: 8, right: 48, top: 8, bottom: 22, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: dark ? 'rgba(255,255,255,0.04)' : 'rgba(21,32,28,0.04)' } },
      formatter(params) {
        const row = rows[params?.[0]?.dataIndex ?? 0]
        if (!row) return ''
        return `<strong>${escapeHtml(row.name)}</strong><br/>可用率 <b>${formatPercent(row.availability)}</b><br/>通过 ${formatNumber(row.passed)} / ${formatNumber(row.total)}<br/>监测通道 ${formatNumber(row.channels)} 条`
      },
    },
    xAxis: {
      type: 'value',
      min: 0,
      max: 100,
      axisLabel: axisLabel(t, { formatter: '{value}%' }),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((row) => row.name),
      axisLabel: axisLabel(t, { color: t.ink }),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        type: 'bar',
        barWidth: 9,
        data: rows.map((row) => Number((row.availability * 100).toFixed(1))),
        itemStyle: {
          borderRadius: [0, 5, 5, 0],
          color: (params) => {
            const row = rows[params.dataIndex]
            if (!row) return t.accent
            if (row.availability >= 0.98) return t.good
            if (row.availability >= 0.9) return t.warn
            return t.risk
          },
        },
        label: {
          show: true,
          position: 'right',
          color: t.muted,
          fontSize: 10,
          formatter: (params) => `${Number(params.value).toFixed(1)}%`,
        },
      },
    ],
  }
}

export function popularModelOption(offers = [], vendor = 'all', dark = false) {
  const t = chartTheme(dark)
  const usdOffers = offers.filter((offer) => offer.currency === 'USD' && (vendor === 'all' || offer.vendor === vendor))
  const byModel = new Map()
  for (const offer of usdOffers) {
    const bucket = byModel.get(offer.model) || { model: offer.model, count: 0, inputs: [], outputs: [], sites: new Set() }
    bucket.count += 1
    if (Number.isFinite(Number(offer.input))) bucket.inputs.push(Number(offer.input))
    if (Number.isFinite(Number(offer.output))) bucket.outputs.push(Number(offer.output))
    bucket.sites.add(offer.siteSlug)
    byModel.set(offer.model, bucket)
  }
  const rows = [...byModel.values()]
    .map((row) => ({
      ...row,
      inputMedian: median(row.inputs),
      outputMedian: median(row.outputs),
      inputMin: Math.min(...row.inputs),
      inputMax: Math.max(...row.inputs),
      outputMin: Math.min(...row.outputs),
      outputMax: Math.max(...row.outputs),
      siteCount: row.sites.size,
    }))
    .filter((row) => row.inputMedian != null && row.outputMedian != null)
    .sort((left, right) => right.count - left.count)
    .slice(0, 12)
    .sort((left, right) => left.inputMedian - right.inputMedian)

  return {
    animation: false,
    legend: {
      top: 0,
      left: 0,
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: t.muted, fontSize: 11 },
    },
    grid: { left: 8, right: 16, top: 34, bottom: 22, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: dark ? 'rgba(255,255,255,0.04)' : 'rgba(21,32,28,0.04)' } },
      formatter(params) {
        const row = rows[params?.[0]?.dataIndex ?? 0]
        if (!row) return ''
        return [
          `<strong>${escapeHtml(row.model)}</strong>`,
          `${formatNumber(row.count)} 条报价 · ${formatNumber(row.siteCount)} 家站点`,
          `输入中位 ${formatPrice(row.inputMedian)}（${formatPrice(row.inputMin)}–${formatPrice(row.inputMax)}）`,
          `输出中位 ${formatPrice(row.outputMedian)}（${formatPrice(row.outputMin)}–${formatPrice(row.outputMax)}）`,
        ].join('<br/>')
      },
    },
    xAxis: {
      type: 'value',
      name: '$/1M tokens',
      nameTextStyle: { color: t.muted, fontSize: 10 },
      axisLabel: axisLabel(t, { formatter: (value) => formatPrice(value) }),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((row) => row.model),
      axisLabel: axisLabel(t, { color: t.ink, width: 150, overflow: 'truncate', fontFamily: 'monospace', fontSize: 10 }),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        name: '输入中位',
        type: 'bar',
        data: rows.map((row) => Number(row.inputMedian.toFixed(4))),
        barWidth: 7,
        itemStyle: { color: t.accent, borderRadius: [0, 4, 4, 0] },
      },
      {
        name: '输出中位',
        type: 'bar',
        data: rows.map((row) => Number(row.outputMedian.toFixed(4))),
        barWidth: 7,
        itemStyle: { color: t.warm, borderRadius: [0, 4, 4, 0] },
      },
    ],
  }
}

export function offerScatterOption(offers = [], dark = false) {
  const t = chartTheme(dark)
  const currency = offers[0]?.currency || 'USD'
  const groups = new Map()
  for (const offer of offers) {
    const input = Number(offer.input)
    const output = Number(offer.output)
    if (!Number.isFinite(input) || !Number.isFinite(output) || input <= 0 || output <= 0) continue
    const label = offer.channelNatureLabel || '其他渠道'
    const bucket = groups.get(label) || []
    bucket.push({
      value: [input, output],
      siteSlug: offer.siteSlug,
      group: offer.group,
      model: offer.model,
      multiplier: offer.multiplier,
      currency,
      cacheRead: offer.cacheRead,
      cacheWrite: offer.cacheWrite,
      observedAt: offer.observedAt,
    })
    groups.set(label, bucket)
  }
  const labelOrder = ['常规按量分组', '超低倍特惠池', '官转通道（待核验）', '订阅额度扣减']
  const labels = [...new Set([...labelOrder, ...groups.keys()])].filter((label) => groups.has(label))
  const series = labels.map((label) => ({
    name: label,
    type: 'scatter',
    data: groups.get(label),
    symbolSize: 9,
    itemStyle: {
      color: channelLabelColor(label, t),
      opacity: 0.75,
      borderColor: t.panel,
      borderWidth: 1,
    },
    emphasis: { focus: 'series', itemStyle: { opacity: 1 } },
  }))

  return {
    animation: false,
    legend: {
      top: 0,
      left: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 12,
      textStyle: { color: t.muted, fontSize: 11 },
    },
    grid: { left: 8, right: 20, top: 38, bottom: 28, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'item',
      formatter(params) {
        const data = params.data || {}
        const value = data.value || params.value || []
        const price = (amount) => formatPrice(amount, data.currency)
        const cacheRead = data.cacheRead != null ? price(data.cacheRead) : '—'
        const cacheWrite = data.cacheWrite != null ? price(data.cacheWrite) : '—'
        return [
          `<strong>${escapeHtml(data.siteSlug)}</strong> · <span style="opacity:.7">${escapeHtml(data.group || '')}</span>`,
          `<span style="opacity:.7">${escapeHtml(data.model || '')}</span>`,
          `输入 <b>${price(value[0])}</b> / 输出 <b>${price(value[1])}</b>（/1M）`,
          `缓存读 ${cacheRead} · 缓存写 ${cacheWrite}`,
          `倍率 ×${data.multiplier ?? '—'}`,
        ].join('<br/>')
      },
    },
    xAxis: {
      type: 'log',
      name: `输入 ${currency === 'CNY' ? '¥' : '$'}/1M（对数）`,
      nameLocation: 'middle',
      nameGap: 28,
      nameTextStyle: { color: t.muted, fontSize: 11 },
      axisLabel: axisLabel(t, { formatter: (value) => formatPrice(value, currency) }),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    yAxis: {
      type: 'log',
      name: `输出 ${currency === 'CNY' ? '¥' : '$'}/1M（对数）`,
      nameTextStyle: { color: t.muted, fontSize: 11 },
      axisLabel: axisLabel(t, { formatter: (value) => formatPrice(value, currency) }),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    series,
  }
}

export function radarSeriesOption(vendor, dark = false) {
  const t = chartTheme(dark)
  if (!vendor) return null
  const series = vendor.series || []
  const referencePoints = series
    .map((item) => item.points || [])
    .reduce((longest, points) => (points.length > longest.length ? points : longest), [])
  const categories = referencePoints.map((point) => point.label)
  const allScores = series.flatMap((item) => (item.points || []).map((point) => Number(point.score)).filter(Number.isFinite))
  const minScore = allScores.length ? Math.min(...allScores) : 0
  const maxScore = allScores.length ? Math.max(...allScores) : 100
  const scoreMax = Number(vendor.scoreMax) || 150
  const colors = [t.accent, t.warm, t.blue, t.purple, t.risk, t.neutral]

  return {
    animation: false,
    color: colors,
    legend: {
      top: 0,
      left: 0,
      icon: 'roundRect',
      itemWidth: 14,
      itemHeight: 4,
      itemGap: 14,
      textStyle: { color: t.muted, fontSize: 11 },
      type: 'scroll',
    },
    grid: { left: 10, right: 20, top: 44, bottom: 36, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      formatter(params) {
        const rows = params || []
        if (!rows.length) return ''
        const header = `<strong>${escapeHtml(rows[0].axisValue)}</strong>`
        const body = rows.map((row) => {
          const data = row.data || {}
          const effort = data.effort ? ` · ${escapeHtml(data.effort)}` : ''
          return `${row.marker}${escapeHtml(row.seriesName)}：<b>${formatNumber(data.value ?? row.value, 2)}</b>${effort}`
        })
        return [header, ...body].join('<br/>')
      },
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: categories,
      axisLabel: axisLabel(t, { rotate: categories.length > 14 ? 38 : 0, hideOverlap: true }),
      axisLine: { lineStyle: { color: t.line } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      min: Math.max(0, Math.floor((minScore - 6) / 5) * 5),
      max: Math.min(scoreMax, Math.ceil((maxScore + 6) / 5) * 5 || scoreMax),
      axisLabel: axisLabel(t),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    series: series.map((item, index) => ({
      name: item.label,
      type: 'line',
      smooth: 0.25,
      symbol: 'circle',
      symbolSize: categories.length > 20 ? 4 : 6,
      showSymbol: categories.length <= 20,
      lineStyle: { width: 2, color: colors[index % colors.length] },
      itemStyle: { color: colors[index % colors.length] },
      data: (item.points || []).slice(0, categories.length).map((point) => ({
        value: Number(point.score),
        effort: point.effort,
        label: point.label,
      })),
    })),
  }
}

export function crowdQuestionOption(questions = [], dark = false) {
  const t = chartTheme(dark)
  const rows = questions.map((question) => {
    const counts = { passed: 0, partial: 0, failed: 0, unknown: 0 }
    for (const entry of question.entries || []) {
      if (entry.verdict === 'passed') counts.passed += 1
      else if (entry.verdict === 'partial') counts.partial += 1
      else if (entry.verdict === 'failed') counts.failed += 1
      else counts.unknown += 1
    }
    return { title: question.questionTitle || question.questionId, counts }
  })

  return {
    animation: false,
    legend: {
      top: 0,
      left: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: t.muted, fontSize: 11 },
    },
    grid: { left: 8, right: 20, top: 32, bottom: 20, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: dark ? 'rgba(255,255,255,0.04)' : 'rgba(21,32,28,0.04)' } },
      formatter(params) {
        const row = rows[params?.[0]?.dataIndex ?? 0]
        if (!row) return ''
        return `<strong>${escapeHtml(row.title)}</strong><br/>通过 ${row.counts.passed} · 部分通过 ${row.counts.partial} · 未通过 ${row.counts.failed} · 未判定 ${row.counts.unknown}`
      },
    },
    xAxis: {
      type: 'value',
      axisLabel: axisLabel(t),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((row) => row.title),
      axisLabel: axisLabel(t, { color: t.ink, width: 118, overflow: 'truncate' }),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      { name: '通过', type: 'bar', stack: 'verdict', barWidth: 12, data: rows.map((row) => row.counts.passed), itemStyle: { color: t.good } },
      { name: '部分通过', type: 'bar', stack: 'verdict', data: rows.map((row) => row.counts.partial), itemStyle: { color: t.warn } },
      { name: '未通过', type: 'bar', stack: 'verdict', data: rows.map((row) => row.counts.failed), itemStyle: { color: t.risk } },
      { name: '未判定', type: 'bar', stack: 'verdict', data: rows.map((row) => row.counts.unknown), itemStyle: { color: t.line } },
    ],
  }
}

export function crowdTargetOption(questions = [], dark = false) {
  const t = chartTheme(dark)
  const byHost = new Map()
  for (const question of questions) {
    for (const entry of question.entries || []) {
      const host = entry.targetHost || 'unknown'
      const bucket = byHost.get(host) || { host, total: 0, passed: 0 }
      bucket.total += 1
      if (entry.verdict === 'passed') bucket.passed += 1
      byHost.set(host, bucket)
    }
  }
  const rows = [...byHost.values()]
    .map((row) => ({ ...row, rate: row.total > 0 ? row.passed / row.total : 0 }))
    .sort((left, right) => right.total - left.total)
    .slice(0, 12)
    .sort((left, right) => right.rate - left.rate)

  return {
    animation: false,
    grid: { left: 8, right: 48, top: 8, bottom: 22, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: dark ? 'rgba(255,255,255,0.04)' : 'rgba(21,32,28,0.04)' } },
      formatter(params) {
        const row = rows[params?.[0]?.dataIndex ?? 0]
        if (!row) return ''
        return `<strong>${escapeHtml(row.host)}</strong><br/>通过率 <b>${formatPercent(row.rate)}</b><br/>通过 ${row.passed} / ${row.total}`
      },
    },
    xAxis: {
      type: 'value',
      min: 0,
      max: 100,
      axisLabel: axisLabel(t, { formatter: '{value}%' }),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((row) => row.host),
      axisLabel: axisLabel(t, { color: t.ink, fontFamily: 'monospace', fontSize: 10, width: 130, overflow: 'truncate' }),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      {
        type: 'bar',
        barWidth: 10,
        data: rows.map((row) => Number((row.rate * 100).toFixed(1))),
        itemStyle: {
          borderRadius: [0, 6, 6, 0],
          color: (params) => {
            const row = rows[params.dataIndex]
            if (!row) return t.accent
            if (row.rate >= 0.95) return t.good
            if (row.rate >= 0.85) return t.warn
            return t.risk
          },
        },
        label: {
          show: true,
          position: 'right',
          color: t.muted,
          fontSize: 10,
          formatter: (params) => `${Number(params.value).toFixed(1)}%`,
        },
      },
    ],
  }
}

export function benchSiteOption(attempts = [], dark = false) {
  const t = chartTheme(dark)
  const bySite = new Map()
  for (const attempt of attempts) {
    const key = attempt.siteSlug || 'unknown'
    const bucket = bySite.get(key) || { site: key, passed: 0, failed: 0, error: 0 }
    if (attempt.verdict === 'passed') bucket.passed += 1
    else if (attempt.verdict === 'error') bucket.error += 1
    else bucket.failed += 1
    bySite.set(key, bucket)
  }
  const rows = [...bySite.values()].sort((left, right) => {
    const leftTotal = left.passed + left.failed + left.error
    const rightTotal = right.passed + right.failed + right.error
    return rightTotal - leftTotal
  })

  return {
    animation: false,
    legend: {
      top: 0,
      left: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: t.muted, fontSize: 11 },
    },
    grid: { left: 8, right: 20, top: 32, bottom: 20, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: dark ? 'rgba(255,255,255,0.04)' : 'rgba(21,32,28,0.04)' } },
      formatter(params) {
        const row = rows[params?.[0]?.dataIndex ?? 0]
        if (!row) return ''
        const total = row.passed + row.failed + row.error
        return `<strong>${escapeHtml(row.site)}</strong><br/>通过 ${row.passed} / ${total}（${formatPercent(total ? row.passed / total : null)}）<br/>未通过 ${row.failed} · 错误 ${row.error}`
      },
    },
    xAxis: { type: 'value', axisLabel: axisLabel(t), splitLine: splitLine(t), axisLine: { show: false } },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((row) => row.site),
      axisLabel: axisLabel(t, { color: t.ink, fontFamily: 'monospace' }),
      axisLine: { show: false },
      axisTick: { show: false },
    },
    series: [
      { name: '通过', type: 'bar', stack: 'bench', barWidth: 12, data: rows.map((row) => row.passed), itemStyle: { color: t.good } },
      { name: '未通过', type: 'bar', stack: 'bench', data: rows.map((row) => row.failed), itemStyle: { color: t.risk } },
      { name: '错误', type: 'bar', stack: 'bench', data: rows.map((row) => row.error), itemStyle: { color: t.warn } },
    ],
  }
}

export function benchScatterOption(attempts = [], dark = false) {
  const t = chartTheme(dark)
  const groups = new Map()
  for (const attempt of attempts) {
    const tps = Number(attempt.outputTps)
    const cost = Number(attempt.cost)
    if (!Number.isFinite(tps) || !Number.isFinite(cost) || tps <= 0 || cost <= 0) continue
    const verdict = attempt.verdict === 'passed' ? '通过' : attempt.verdict === 'error' ? '错误' : '未通过'
    const bucket = groups.get(verdict) || []
    bucket.push({
      value: [tps, cost],
      siteSlug: attempt.siteSlug || 'unknown',
      model: attempt.model,
      task: attempt.task,
      startedAt: attempt.startedAt,
    })
    groups.set(verdict, bucket)
  }
  const verdicts = ['通过', '未通过', '错误']
  const verdictColor = { 通过: t.good, 未通过: t.risk, 错误: t.warn }

  return {
    animation: false,
    legend: {
      top: 0,
      left: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: t.muted, fontSize: 11 },
    },
    grid: { left: 8, right: 20, top: 34, bottom: 28, containLabel: true },
    tooltip: {
      ...tooltipBase(t),
      trigger: 'item',
      formatter(params) {
        const data = params.data || {}
        const value = data.value || params.value || []
        return [
          `<strong>${escapeHtml(data.siteSlug)}</strong> · ${escapeHtml(data.model)}`,
          `任务 <span style="opacity:.7">${escapeHtml(data.task)}</span>`,
          `输出速度 <b>${formatNumber(value[0], 1)}</b> TPS`,
          `成本 <b>$${Number(value[1]).toFixed(4)}</b>`,
        ].join('<br/>')
      },
    },
    xAxis: {
      type: 'log',
      name: '输出速度（TPS，对数）',
      nameLocation: 'middle',
      nameGap: 28,
      nameTextStyle: { color: t.muted, fontSize: 11 },
      axisLabel: axisLabel(t),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    yAxis: {
      type: 'log',
      name: '单次成本（$，对数）',
      nameTextStyle: { color: t.muted, fontSize: 11 },
      axisLabel: axisLabel(t, { formatter: (value) => `$${value}` }),
      splitLine: splitLine(t),
      axisLine: { show: false },
    },
    series: verdicts
      .filter((verdict) => groups.has(verdict))
      .map((verdict) => ({
        name: verdict,
        type: 'scatter',
        data: groups.get(verdict),
        symbolSize: 9,
        itemStyle: {
          color: verdictColor[verdict],
          opacity: 0.78,
          borderColor: t.panel,
          borderWidth: 1,
        },
        emphasis: { focus: 'series', itemStyle: { opacity: 1 } },
      })),
  }
}
