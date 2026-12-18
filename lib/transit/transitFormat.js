export function formatPercent(value, digits = 1) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return `${(Number(value) * 100).toFixed(digits)}%`
}

export function formatNumber(value, digits = 0) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return Number(value).toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })
}

export function formatPrice(value, currency = 'USD') {
  if (value == null || Number.isNaN(Number(value))) return '—'
  const n = Number(value)
  const symbol = currency === 'CNY' ? '¥' : '$'
  if (n === 0) return `${symbol}0`
  if (n < 0.01) return `${symbol}${n.toFixed(4)}`
  if (n < 1) return `${symbol}${n.toFixed(3)}`
  if (n < 10) return `${symbol}${n.toFixed(2)}`
  return `${symbol}${n.toFixed(1)}`
}

export function formatUsdPerMillion(value) {
  return formatPrice(value, 'USD')
}

export function formatLatencyMs(value) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  const n = Math.round(Number(value))
  if (n >= 1000) return `${(n / 1000).toFixed(2)}s`
  return `${n}ms`
}

export function formatDateTime(value) {
  if (!value) return '—'
  try {
    return new Date(value).toLocaleString('zh-CN', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return String(value)
  }
}
