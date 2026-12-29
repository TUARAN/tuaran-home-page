// Runs inside the OAS bridge. Never forward raw provider errors to users or audit.
export const quotaMessage = '当前智能服务的模型额度已用完，暂时无法处理这个问题，请联系开发人员补充额度。'
export async function providerError(response) {
  let error
  try { error = (await response.json())?.error } catch {}
  const codes = [error?.code, error?.type]
  const quota = codes.some(code => ['insufficient_quota', 'insufficient_balance'].includes(code))
    || /\binsufficient_(quota|balance)\b/i.test(String(error?.message || ''))
  const type = quota ? 'model_quota' : response.status === 429 ? 'model_rate' : 'gateway'
  return Object.assign(new Error(type), { status: response.status })
}

// One gate for all calls to the same provider, including preview and summary.
export function quotaGate(note, now = Date.now, cooldown = 600000) {
  let until = 0, probe = false, generation = 0
  return async function invoke(request) {
    if (probe || now() < until) {
      note('quota_paused')
      throw new Error('quota_paused')
    }
    const retry = until !== 0
    const started = generation
    if (retry) probe = true
    try {
      const answer = await request()
      if (retry && started === generation) {
        until = 0
        note('quota_restored')
      }
      return answer
    } catch (error) {
      if (error?.message === 'model_quota') {
        generation++
        until = now() + cooldown
        note('model_quota')
      } else if (error?.message === 'model_rate') {
        note('model_rate')
      }
      throw error
    } finally {
      if (retry) probe = false
    }
  }
}

// Only resolve a unique catalog topic. Do not infer that every H5 requires the app.
export function playAccess(input, play) {
  const q = input.normalize('NFKC').toLowerCase().replace(/[\s,。!?]/gu, '')
  const match = q.match(/^(?:请问|那|所以)?(?:这些|这些个|这个)?(.{0,32}?)(?:这些|这个)?(?:是)?(?:(?:要|需要|得|必须|只能|可以)?(?:去|在|打开|下载|用|到)?芒果tv(?:app|客户端)?(?:里|里面|上)?(?:玩|体验|打开|参加|用)?(?:吗|么|嘛)?|(?:在|去|从)?哪(?:里|儿)(?:玩|体验|打开|参加)|入口在哪(?:里|儿)?)(?:呀|呢|啊)?$/u)
  if (!match) return
  const name = match[1].replace(/(?:这些|这个)?ai玩法$/, '')
  const focused = play.filter(row => [row.name, ...row.keywords].some(x => x.toLowerCase() === name))
  if (focused.length === 1 && !focused[0].name.includes('云包场')) return focused
  if (!name && match[1].endsWith('ai玩法')) return play.filter(row => row.name.startsWith('AI')).slice(0, 5)
}
