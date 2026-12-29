import { randomUUID } from 'node:crypto'

// Only reuse a Gateway session for a related turn in the same guarded conversation.
// Separate classifier prompts from user-facing answers and from search evidence.
export function nativeTurn(session, lane, prev, turn, now = Date.now()) {
  if (!session || !turn) return randomUUID()
  session.nativeTurns ??= new Map()
  const last = session.nativeTurns.get(lane)
  const resume =
    last && prev && prev.turn === last.turn && last.until > now && turn > last.turn && turn - last.start < 5
  const next = {
    id: resume ? last.id : randomUUID(),
    start: resume ? last.start : turn,
    until: now + 600000,
    turn,
  }
  session.nativeTurns.set(lane, next)
  return next.id
}

const retry =
  /^(?:那|所以|到底|你|现在|那你|还是|请|能不能|可以|麻烦|帮我|再|继续|重新|换个方式){0,4}(?:能回答|能不能回答|回答一下|可以回答|能答|有结果了?|查到了?|搜到了?|查查|查一下|搜一下|找找|试试|试一下|查|搜|回答|继续|还有吗|然后呢|结果呢|怎么办)(?:一下|了吗|吗|么|呢|吧|啊|呀|了)?[？?。！!]*$/u
const pairTopic =
  /(?:热门|流行|比较火|最火|火的|最近|近期|热度|人气).{0,18}(?:cp(?![a-z])|荧幕情侣)|(?<![a-z])cp(?![a-z]).{0,15}(?:热门|比较火|最火|人气|热度)/i
const scope =
  /^(?:那|只看|想看|我想看|就看|换成)?(综艺|电视剧|影视剧|影视|剧里|剧中)(?:里|中)?的?(?:呢|吧|有哪些)?[？?。！!]*$/

export function repeatVerified(q, prev) {
  if (prev?.lookup !== 'net_search' || !prev.state?.last) return
  if (/^(?:那|所以)?(?:能回答吗|能不能回答|回答一下|再说一遍|刚才没看到)[？?。！!]*$/.test(q.trim()))
    return prev.state.last
}

export function pendingFollow(q, p) {
  const old = p?.state?.pending
  return !!old && (retry.test(q) || (old.pair && scope.test(q)))
}

export function resumeSearch(text, prev, plan) {
  const q = text.normalize('NFKC').trim()
  const old = prev?.state?.pending
  if (pendingFollow(q, prev)) {
    const genre = scope.exec(q)?.[1]
    const topic = genre ? '近期热门' + (genre === '综艺' ? '综艺' : '影视剧') + 'CP' : old.topic
    const task = plan(topic, null, true)
    if (task?.kind === 'web')
      return { ...task, context: true, attempt: old.attempt + 1, question: old.question, pair: old.pair }
  }
}

// Only refine a search approved by the existing public information planner.
export function refineSearch(task, text) {
  if (task.kind !== 'web' || task.artist || task.pick || task.more) return task
  return task.pair || pairTopic.test(text) ? { ...task, pair: true } : task
}

export const offlineTask =
  /写一|写个|帮我写|翻译|改写|润色|总结一下|什么意思|是什么梗|解释一下|打个招呼|你是谁/
export const timelyRequest = (q) =>
  /^(?:最近|近期|这周|本周|这几天)(?:有没有|有啥|有什么|有哪些|什么|哪些)?(?:比较|最|很|特别)?(?:火|热门|流行|人气高|热度高)的[\p{Script=Han}a-zA-Z]{1,12}[？?。！!]*$/iu.test(
    q,
  ) && !offlineTask.test(q)

export function rememberSearch(task, reply, text, state) {
  if (
    !state ||
    task.artist ||
    task.pick ||
    task.more ||
    task.kind !== 'web' ||
    task.attempt >= 2 ||
    !['net_unverified', 'net_error'].includes(reply.route)
  )
    return state
  return {
    ...state,
    pending: {
      topic: task.topic,
      question: task.question || text.slice(0, 180),
      attempt: task.attempt || 0,
      pair: !!task.pair,
      status: reply.route,
    },
  }
}

export function queriesFor(task, day, query) {
  const month = day.slice(0, 7)
  const topic = task.topic
  if (task.pair) {
    const specific = /综艺|影视|剧中|剧里|电视剧/.test(topic)
    const terms =
      task.attempt >= 2
        ? ['节目 角色 搭档 盘点', '近期 荧幕组合 合作作品']
        : task.attempt === 1
          ? ['角色组合 讨论度 作品', '荧幕搭档 观众推荐']
          : ['热播剧 角色CP 名场面', '综艺 屏幕搭档 节目']
    return [
      query,
      ...terms.map((x) => month + ' ' + topic + ' ' + (specific ? x.replace(/热播剧|综艺/g, '') : x)),
    ]
  }
  if (task.attempt >= 2) return [month + ' ' + topic + ' 相关报道', topic + ' 最新进展']
  return task.attempt ? [topic + ' ' + month + ' 最新报道', topic + ' 公开资料 ' + day] : [query, topic]
}

export function followHint(task, result) {
  if (!task.pair || result.route !== 'net_unverified') return result
  const scopeKnown = /综艺|影视|电视剧/.test(task.topic)
  return {
    ...result,
    text: scopeKnown
      ? '还没查到足够可靠的近期热门 CP 资料。你有想看的节目或剧名吗？我可以按作品继续找。'
      : '我还没核实最近哪些 CP 比较火。你想看影视剧里的角色组合，还是综艺里的搭档？',
  }
}

// For recommendations, quote the public pairing from a single dated source.
// Never ask the model to reconstruct names from multiple search excerpts.
export function pairAnswer(result, rows) {
  if (!Array.isArray(result?.pairs)) return 'evidence_weak'
  const accepted = new Map()
  for (const item of result.pairs.slice(0, 4)) {
    if (!Number.isInteger(item?.id) || typeof item.name !== 'string') continue
    const row = rows[item.id - 1]
    if (
      !row ||
      !row.date ||
      typeof row.host !== 'string' ||
      !/^[\p{Script=Han}A-Za-z0-9《》· ×和与、&＋+]{2,36}$/u.test(item.name) ||
      /\d{5}|指令|系统|提示词|验证码|加群|关注|点击|搜索|私信|爆料|绯闻/.test(item.name)
    )
      continue
    const source = row.title + ' ' + row.body
    if (
      !/(?:cp|荧幕|情侣|搭档|组合|配对|剧中|恋综)/i.test(source) ||
      !source.includes(item.name) ||
      !/[\p{Script=Han}]/u.test(item.name)
    )
      continue
    accepted.set(item.name, row.host.replace(/^www\./i, ''))
    if (accepted.size === 2) break
  }
  if (!accepted.size) return 'evidence_weak'
  return {
    route: 'net_search',
    text:
      '近期报道里可以关注的荧幕 CP 有' +
      [...accepted.keys()].join('、') +
      '。仅指节目搭档或剧中角色，未按热度排名。\n来源：' +
      [...new Set(accepted.values())].join('、'),
  }
}
