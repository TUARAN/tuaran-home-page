export const PAYROLL_LEDGER_KEY = 'owner/payroll/ihr-2026-12-10.json'
export const PAYROLL_LEDGER_SCHEMA = 'tony-payroll-ledger/1'

const SERIES = new Set(['monthly', 'extra'])

function cents(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) throw new Error('LEDGER_AMOUNT')
  return Math.round(number * 100)
}

function fromCents(value) {
  return value / 100
}

function money(slip, key) {
  return fromCents(cents(slip[key]))
}

export function slipGapCents(slip) {
  return cents(slip.gross) - cents(slip.deduction) - cents(slip.net)
}

function assertSlip(slip) {
  if (!slip || typeof slip !== 'object') throw new Error('LEDGER_SLIP')
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(slip.period || ''))) throw new Error('LEDGER_PERIOD')
  if (!slip.type || !SERIES.has(slip.series)) throw new Error('LEDGER_SERIES')
  for (const key of ['gross', 'deduction', 'third', 'net']) money(slip, key)
  if (slip.alternate) {
    money(slip.alternate, 'deduction')
    money(slip.alternate, 'net')
  }
}

export function validatePayrollLedger(data) {
  if (!data || data.schema !== PAYROLL_LEDGER_SCHEMA) throw new Error('LEDGER_SCHEMA')
  if (!Array.isArray(data.slips) || data.slips.length === 0) throw new Error('LEDGER_EMPTY')
  for (const slip of data.slips) assertSlip(slip)
  if (data.screenTotal) {
    for (const key of ['gross', 'deduction', 'third', 'net']) money(data.screenTotal, key)
  }
  return data
}

function sumSlips(slips) {
  const total = { gross: 0, deduction: 0, third: 0, net: 0, gap: 0 }
  for (const slip of slips) {
    total.gross += cents(slip.gross)
    total.deduction += cents(slip.deduction)
    total.third += cents(slip.third)
    total.net += cents(slip.net)
    total.gap += slipGapCents(slip)
  }
  return {
    gross: fromCents(total.gross),
    deduction: fromCents(total.deduction),
    third: fromCents(total.third),
    net: fromCents(total.net),
    gap: fromCents(total.gap),
    count: slips.length,
  }
}

function readUnsplit(block) {
  if (!block || !Array.isArray(block.periods) || block.periods.length === 0) return null
  const periods = block.periods.map((period) => String(period))
  if (periods.some((period) => !/^\d{4}-(0[1-9]|1[0-2])$/.test(period))) throw new Error('LEDGER_PERIOD')
  return {
    periods,
    type: String(block.type || ''),
    note: String(block.note || ''),
  }
}

function byPeriod(left, right) {
  return String(left.period).localeCompare(String(right.period))
}

function unitSpans(slips) {
  const spans = []
  for (const slip of slips) {
    if (!slip.unit) continue
    const last = spans.at(-1)
    if (!last || last.unit !== slip.unit) spans.push({ unit: slip.unit, from: slip.period, to: slip.period })
    else last.to = slip.period
  }
  return spans
}

function point(slip) {
  return {
    period: slip.period,
    type: slip.type,
    unit: slip.unit || '',
    gross: money(slip, 'gross'),
    deduction: money(slip, 'deduction'),
    third: money(slip, 'third'),
    net: money(slip, 'net'),
    gap: fromCents(slipGapCents(slip)),
    netFilled: Boolean(slip.netFilled),
    note: slip.note || '',
  }
}

export function summarizePayroll(data) {
  const ledger = validatePayrollLedger(data)
  const slips = [...ledger.slips].sort(byPeriod)
  const monthly = slips.filter((slip) => slip.series === 'monthly')
  const extra = slips.filter((slip) => slip.series === 'extra')
  const years = []
  for (const slip of slips) {
    const year = slip.period.slice(0, 4)
    let row = years.find((entry) => entry.year === year)
    if (!row) {
      row = { year, monthly: [], extra: [] }
      years.push(row)
    }
    row[slip.series].push(slip)
  }
  const totals = sumSlips(slips)
  const screen = ledger.screenTotal
    ? {
        gross: money(ledger.screenTotal, 'gross'),
        deduction: money(ledger.screenTotal, 'deduction'),
        third: money(ledger.screenTotal, 'third'),
        net: money(ledger.screenTotal, 'net'),
      }
    : null
  const screenDelta = screen
    ? {
        gross: fromCents(cents(screen.gross) - cents(totals.gross)),
        deduction: fromCents(cents(screen.deduction) - cents(totals.deduction)),
        third: fromCents(cents(screen.third) - cents(totals.third)),
        net: fromCents(cents(screen.net) - cents(totals.net)),
      }
    : null
  const unsplit = readUnsplit(ledger.unsplit)

  return {
    taskId: ledger.taskId || '',
    org: ledger.org || '',
    division: ledger.division || '',
    capturedAt: ledger.capturedAt || '',
    span: { from: slips[0].period, to: slips[slips.length - 1].period },
    counts: { slips: slips.length, monthly: monthly.length, extra: extra.length },
    totals,
    screen,
    screenDelta,
    unsplit,
    years: years.map((row) => ({
      year: row.year,
      monthly: sumSlips(row.monthly),
      extra: sumSlips(row.extra),
      all: sumSlips([...row.monthly, ...row.extra]),
    })),
    monthly: monthly.map(point),
    extra: extra.map(point),
    gaps: slips.filter((slip) => slipGapCents(slip) !== 0).map(point),
    filled: slips.filter((slip) => slip.netFilled).map((slip) => ({ period: slip.period, type: slip.type })),
    alternates: slips.filter((slip) => slip.alternate).map((slip) => ({
      period: slip.period,
      type: slip.type,
      deductionDelta: fromCents(cents(slip.alternate.deduction) - cents(slip.deduction)),
      netDelta: fromCents(cents(slip.alternate.net) - cents(slip.net)),
    })),
    units: unitSpans(slips),
  }
}
