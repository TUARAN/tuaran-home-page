// 现场调度任务只暂存本轮实际操作。21:00 汇报结束后按日向 D1 追加一次。
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { reportActions, T3_REPORT_PREFIX } from '../lib/admin/operationReports.mjs'

const localDay = now => new Date(now + 8 * 3600000).toISOString().slice(0, 10)

// 同一天的暂存和汇总互斥，防止在扫描与确认写入之间漏掉新文件。
function withDayLock(dir, day, run) {
  const lock = join(dir, day + '.lock')
  try {
    mkdirSync(lock, { mode: 0o700 })
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('当日记录正在处理，请稍后重试')
    throw error
  }
  try {
    return run()
  } finally {
    rmdirSync(lock)
  }
}

export function stage(dir, slot, items, now = Date.now()) {
  if (!/^(?:[01]\d|2[0-3])[0-5]\d$/.test(slot)) throw new Error('请填写四位数的调度时间')
  const actions = reportActions(items, now)
  if (!actions.length) return 0
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const day = localDay(now)
  return withDayLock(dir, day, () => {
    const file = join(dir, day + '-' + slot + '.json')
    if (existsSync(file)) {
      const saved = JSON.parse(readFileSync(file, 'utf8'))
      if (JSON.stringify(reportActions(items, saved[0].recorded)) !== JSON.stringify(saved)) {
        throw new Error('该时段已有其他记录，已保留原文件')
      }
      return 0
    }
    if (existsSync(join(dir, day + '.sent'))) throw new Error('今日已汇总，未追加操作')
    writeFileSync(file, JSON.stringify(actions), { flag: 'wx', mode: 0o600 })
    return actions.length
  })
}

export function reportSql(day, items) {
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) throw new Error('无效的汇总日期')
  const key = T3_REPORT_PREFIX + day
  // 键只取自本机日期。正文作为 UTF-8 十六进制字面量传递，不拼接可执行文本。
  const payload = Buffer.from(JSON.stringify(items)).toString('hex')
  return `INSERT INTO site_settings(key,value,updated_at,updated_by)
    VALUES ('${key}',CAST(X'${payload}' AS TEXT),unixepoch()*1000,'T3')
    ON CONFLICT(key) DO NOTHING;
    SELECT value FROM site_settings WHERE key='${key}';`
}

function appendDay(day, items) {
  const sql = reportSql(day, items)
  const output = execFileSync(resolve('node_modules/.bin/wrangler'), [
    'd1', 'execute', 'tuaran-me', '--remote', '--json', '--command', sql,
  ], { encoding: 'utf8', env: { ...process.env, HTTP_PROXY: '', HTTPS_PROXY: '' }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000 })
  const [write, check] = JSON.parse(output)
  if (!write.success || !check.success || check.results[0]?.value !== JSON.stringify(items)) throw new Error('日报与已有记录不符')
}

export function publish(dir, now = Date.now(), append = appendDay) {
  if (!existsSync(dir)) return 0
  // 今天的报告到北京时间 21 点才可写，已结束的日期随时可补记。
  const through = localDay(now - 21 * 3600000)
  const isSlot = name => /^\d{4}-\d\d-\d\d-\d{4}\.json$/.test(name)
  const files = readdirSync(dir)
  const sent = new Set(files.filter(name => name.endsWith('.sent')).map(name => name.slice(0, 10)))
  const days = new Set(files.filter(isSlot).map(name => name.slice(0, 10)).sort())
  let count = 0
  const failed = []
  for (const day of days) {
    if (day > through || sent.has(day)) continue
    try {
      withDayLock(dir, day, () => {
        const receipt = join(dir, day + '.sent')
        if (existsSync(receipt)) return
        const names = readdirSync(dir).filter(name => name.startsWith(day) && isSlot(name)).sort()
        const items = names.flatMap(name => {
          const rows = JSON.parse(readFileSync(join(dir, name), 'utf8'))
          if (!rows.length || day !== localDay(rows[0].recorded)) throw new Error('暂存日期错误')
          return reportActions(rows, rows[0].recorded)
        })
        if (!items.length) return
        append(day, items)
        writeFileSync(receipt, String(items.length), { mode: 0o600 })
        count += items.length
      })
    } catch {
      failed.push(day)
    }
  }
  if (failed.length) throw new Error(failed.join('、') + ' 汇总失败，已保留本机记录')
  return count
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = join(homedir(), '.local/state/tuaran-home-page/operation-actions')
  const [, , command, slot] = process.argv
  try {
    if (command === 'stage') console.log('本轮新增', stage(dir, slot, JSON.parse(readFileSync(0, 'utf8'))), '条')
    else if (command === 'publish') console.log('本次汇总', publish(dir), '条')
    else throw new Error('用法：stage HHmm 或 publish')
  } catch (error) {
    console.error(command === 'publish' ? '汇总失败，保留本机记录等待重试' :
      error instanceof SyntaxError ? '请通过标准输入提供 JSON 数组' : error.message)
    process.exitCode = 1
  }
}
