// This standalone Worker and Pages Function receive their bindings directly.
export function getD1(env) {
  if (!env.HEALTH) throw Error('Missing HEALTH binding')
  return env.HEALTH
}
