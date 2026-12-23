import { getD1 } from '../../lib/db/d1.js'

export const groups = {
  uat: [
    'image',
    'login',
    'directModel',
    'model',
    'chat',
    'knowledge',
    'sandbox',
    'release',
    'disk',
    'project',
    'drink',
    'negative',
    'custom',
    'fact',
  ],
  production: ['portal', 'script', 'style'],
}

export function summarize(row, environment) {
  if (!row || !Number.isSafeInteger(row.started) || row.started > Date.now() || row.started <= 0)
    return null
  let report
  try {
    report = JSON.parse(row.report)
  } catch {
    return null
  }
  const keys = groups[environment]
  const states = keys.map((k) => report?.[k]?.status)
  return {
    started: row.started,
    passed: states.filter((s) => s === 'ok').length,
    failed: states.filter((s) => s === 'fail').length,
    total: keys.length,
  }
}

export async function onRequestGet({ env }) {
  const db = getD1(env)
  const rows = await db.batch(
    ['mac', 'mac-prod'].map((source) =>
      db
        .prepare('SELECT started, report FROM checks WHERE source = ? ORDER BY started DESC LIMIT 1')
        .bind(source),
    ),
  )
  return Response.json(
    {
      uat: summarize(rows[0].results[0], 'uat'),
      production: summarize(rows[1].results[0], 'production'),
    },
    { headers: { 'Cache-Control': 'public, max-age=60' } },
  )
}
