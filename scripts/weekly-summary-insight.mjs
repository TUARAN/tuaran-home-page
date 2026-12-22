#!/usr/bin/env node
// 周报研判（#1172）：读取 /api/notifications/weekly-summary 的响应，用 DeepSeek 生成三条下周取舍建议。
// 只在 GitHub Actions 里运行，网站运行时不调用大模型。
// 未配置 DEEPSEEK_API_KEY、样本为空或调用失败时跳过，退出码 0，不编造结论。
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

import { callScanDeepSeekJson, PRO_MODEL } from './scan-deepseek.mjs'

export function insightInput(summary) {
  const revenue = summary?.revenue
  if (!revenue || revenue.status !== 'ok') return null
  return {
    week: summary.weekKey,
    traffic: summary.metrics,
    orders: revenue.totals,
    sources: revenue.attribution?.status === 'ok' ? revenue.attribution.sources : '未接入',
    content: revenue.content,
  }
}

export function buildInsightMessages(input) {
  return [
    {
      role: 'system',
      content: [
        '你是个人站的经营分析助手。只依据给出的数字下判断，不补充数据里没有的事实。',
        '金额单位是分。source 为空表示来源未知。样本少于 5 笔付款时，必须写明样本不足、结论只作参考。',
        '输出 JSON：{"insights":[{"finding":"一句话发现","action":"下周可执行的一个动作"}]}，正好三条。',
      ].join('\n'),
    },
    { role: 'user', content: JSON.stringify(input) },
  ]
}

export function normalizeInsights(json) {
  const list = Array.isArray(json?.insights) ? json.insights : []
  return list
    .map((item) => ({ finding: String(item?.finding || '').trim().slice(0, 200), action: String(item?.action || '').trim().slice(0, 200) }))
    .filter((item) => item.finding && item.action)
    .slice(0, 3)
}

export function renderInsightMarkdown(summary, insights, note = '') {
  const lines = [`## 周报经营研判 ${summary?.weekKey || ''}`.trim(), '', summary?.messageExcerpt || '']
  if (note) lines.push('', `> ${note}`)
  if (insights.length) {
    lines.push('', ...insights.map((item, index) => `${index + 1}. **${item.finding}** 动作：${item.action}`))
  }
  return `${lines.join('\n')}\n`
}

async function main() {
  const file = process.argv[2] || '/tmp/weekly-summary-response.json'
  const summary = JSON.parse(readFileSync(file, 'utf8'))
  const input = insightInput(summary)
  let insights = []
  let note = ''
  if (!input) {
    note = '本周订单未接入或为空样本，跳过研判。'
  } else {
    try {
      const result = await callScanDeepSeekJson({ messages: buildInsightMessages(input), model: PRO_MODEL, maxTokens: 1200 })
      insights = normalizeInsights(result.json)
      if (!insights.length) note = 'DeepSeek 未返回可用研判，已跳过。'
    } catch (error) {
      note = error?.code === 'MISSING_DEEPSEEK_API_KEY' ? '未配置 DEEPSEEK_API_KEY，跳过研判。' : `研判失败（${error?.code || 'ERROR'}），已跳过。`
    }
  }
  const markdown = renderInsightMarkdown(summary, insights, note)
  console.log(markdown)
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown)
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  main().catch((error) => {
    console.error(`[weekly-summary-insight] ${error?.message || error}`)
  })
}
