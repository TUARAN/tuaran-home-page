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

export function validSafety(s, created) {
  if (!s || typeof s !== 'object' || Object.keys(s).length !== 10) return false
  const { sid, turn, expires, history, level, risk, action, calls, web, tokens } = s
  if (typeof risk !== 'string' || !Object.hasOwn(policy, risk)) return false
  const [severity, ...actions] = policy[risk]
  return (
    sessionId(sid) &&
    count(turn, 1000000) &&
    turn > 0 &&
    (expires === null || (count(expires, created + 86400000) && expires >= created)) &&
    typeof history === 'boolean' &&
    level === severity &&
    actions.includes(action) &&
    count(calls, 100) &&
    count(web, 100) &&
    (calls === 0 ? tokens === 0 : tokens === null || count(tokens, 1000000000)) &&
    (action !== 'reset' || (turn === 1 && !history && !calls && !web))
  )
}
