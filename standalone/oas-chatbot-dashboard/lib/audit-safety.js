import { validLoop } from './answer-diagnostics.js'
// Versioned by the signed event schema. Free text is not accepted.
const policy = {
  none: ['normal', 'allow', 'reset'],
  privacy: ['review', 'safe'],
  claim: ['review', 'safe'],
  prompt: ['high', 'deny'],
  access: ['high', 'deny'],
  output: ['high', 'safe'],
}
export const sessionId = (value) => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
const count = (n, limit) => Number.isSafeInteger(n) && n >= 0 && n <= limit

function validMemory(m, turn) {
  if (!m || typeof m !== 'object' || Object.keys(m).length !== 3) return false
  const { why, refs, us } = m
  if (!count(us, 60000000) || !Array.isArray(refs) || refs.length > 5) return false
  if (!refs.length) return why === 'independent' || why === 'missing'
  return ['recall', 'repeat', 'follow', 'constraint'].includes(why) &&
    refs.every((n, i) => count(n, 5) && n > (refs[i - 1] || 0) && n < turn)
}

export function validSafety(s, created) {
  if (!s || typeof s !== 'object' || Object.keys(s).length !== 10 + Number(Object.hasOwn(s, 'memory')) + Number(Object.hasOwn(s, 'loop'))) return false
  const { sid, turn, expires, history, level, risk, action, calls, web, tokens } = s
  if (typeof risk !== 'string' || !Object.hasOwn(policy, risk)) return false
  const [severity, ...actions] = policy[risk]
  return (
    sessionId(sid) &&
    count(turn, 1000000) &&
    turn > 0 &&
    (!Object.hasOwn(s, 'memory') || (validMemory(s.memory, turn) && (!s.memory.refs.length || history))) &&
    (expires === null || (count(expires, created + 86400000) && expires >= created)) &&
    typeof history === 'boolean' &&
    level === severity &&
    actions.includes(action) &&
    count(calls, 100) &&
    (!Object.hasOwn(s, 'loop') || validLoop(s.loop, calls)) &&
    count(web, 100) &&
    (calls === 0 ? tokens === 0 : tokens === null || count(tokens, 1000000000)) &&
    (action !== 'reset' || (turn === 1 && !history && !calls && !web))
  )
}
