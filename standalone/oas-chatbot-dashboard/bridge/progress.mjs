import { AsyncLocalStorage } from 'node:async_hooks'
import { randomInt } from 'node:crypto'

export const notices = Object.freeze([
  '稍等我一下哦～这个问题还需要一丢丢时间。',
  '我还在想怎么回答你，稍等一下哦～',
  '收到啦，我还在处理，等我一小会儿。',
  '这次要多花一点时间，稍等一下就好～',
  '还在处理你的问题哦，不用重复发送。',
  '再给我一点点时间吧，答复会发在这里。',
  '我还在呢～等我把回答整理好就发给你。',
  '你的问题我收到啦，还需要一点时间。',
  '稍等片刻哦，我会在这里接着回复你。',
  '这次慢了一点，劳烦再等我一会儿～',
])
export const pickNotice = (choose = randomInt) => notices[choose(notices.length)]
export const isLive = () => !!scope.getStore()
const scope = new AsyncLocalStorage()
export const remaining = (ms, limit = 45000) => {
  const job = scope.getStore()
  if (!job) return ms
  const left = job.created + limit - Date.now()
  if (left <= 0) throw Error('deadline')
  return Math.min(ms, left)
}
export const processingLimit = () => scope.getStore() ? remaining(45000) : 25000
export const outboundSignal = () => AbortSignal.timeout(remaining(12000, scope.getStore()?.limit ?? 60000))
export const sendFinal = (created, send) => scope.run({created,limit:60000},send)
export const fallbackText = '这次没能及时查到答案。你可以先告诉我最想了解的那一点，我会优先帮你看。'

// A delayed notice never holds up model work. Drain its short, bounded send
// before dispatching the answer so the two requests cannot race each other.
export async function processMessage({created, respond, notify, record, fallback, ready = () => false}) {
  const elapsed = () => Date.now() - created
  if (elapsed() >= 45000) return fallback()
  let pending, timer, deadline
  const save = data => { try { record(data) } catch {} }
  const expire = Symbol()
  const end = new Promise(resolve => {
    deadline = setTimeout(() => resolve(expire), Math.max(0,45000-elapsed()))
  })
  const remind = () => {
    if (elapsed()<12000) { timer=setTimeout(remind,12000-elapsed()); return }
    if (elapsed() >= 41000 || ready()) return
    const started = elapsed()
    const text = pickNotice()
    save({started, state:'sending'})
    let timeout
    const stop = new Promise(resolve => { timeout = setTimeout(resolve, 4000) })
    pending = scope.run({created,limit:started+4000}, async () => {
      try {
        const result = await Promise.race([notify(text),stop])
        save({started, state:result?.senderMsgID ? 'accepted' : 'unconfirmed', result})
      } catch {
        save({started, state:'unconfirmed'})
      } finally { clearTimeout(timeout) }
    })
  }
  timer=setTimeout(remind,Math.max(0,12000-elapsed()))
  let answer
  try {
    answer = await Promise.race([scope.run({created},respond),end])
  } finally {
    clearTimeout(timer)
    clearTimeout(deadline)
    if (pending) await pending
  }
  return answer === expire ? fallback() : answer
}

// Keep the notice out of the answer's intro/card pair and delivery statistics.
export function progressStore(db, segment) {
  db.exec('CREATE TABLE IF NOT EXISTS mango_progress(job TEXT PRIMARY KEY, mid TEXT UNIQUE, started INTEGER, created INTEGER)')
  const find = db.prepare('SELECT * FROM mango_progress WHERE job=?')
  const receipts = db.prepare('SELECT * FROM receipts WHERE mid=?')
  const add = db.prepare('INSERT OR IGNORE INTO mango_progress VALUES(?,?,?,?)')
  return {
    add(job,mid,started,created) { add.run(job,mid,started,created) },
    read(job) {
      const link = find.get(job)
      if (!link) return
      const rows = receipts.all(link.mid)
      if (!rows.some(r=>r.channel==='api')) return
      const {part} = segment(rows,'accepted')
      return {started:link.started,state:part.state,accepted:part.accepted,delivered:part.delivered}
    },
  }
}
