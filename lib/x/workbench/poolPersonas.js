// 共享账号池人格：公开展示读 D1，空字段用既定兜底；不把记忆或配对信息带出。
import { interactionAgentCatalog } from '../../interaction/agentPool.js'
import { accountKey } from './workbenchCore.js'
import { defaultPersonaForHandle } from './poolPersonaDefaults.js'
import { poolPersonaOwnerUserIds } from './poolPersonaOwnerIds.js'

const PERSONA_FIELDS = Object.freeze(['role', 'goal', 'tone'])

export function mergePoolPersona(stored = {}, rawHandle) {
  const defaults = defaultPersonaForHandle(rawHandle)
  const persona = {}
  let source = 'default'
  for (const field of PERSONA_FIELDS) {
    const fromStored = String(stored[field] || '').trim()
    if (fromStored) {
      persona[field] = fromStored
      source = 'site'
    } else {
      persona[field] = String(defaults[field] || '').trim()
    }
  }
  return { persona, source }
}

export async function resolvePoolWorkbenchUserId(db) {
  const handles = interactionAgentCatalog().map((agent) => accountKey(agent.handle)).filter(Boolean)
  if (!handles.length) return ''

  const ownerIds = poolPersonaOwnerUserIds()
  for (const userId of ownerIds) {
    const row = await db.prepare(
      "SELECT 1 AS ok FROM x_accounts WHERE user_id = ?1 AND status = 'active' LIMIT 1"
    ).bind(userId).first()
    if (row?.ok) return userId
  }

  const placeholders = handles.map((_, index) => `?${index + 1}`).join(', ')
  const row = await db.prepare(
    `SELECT user_id AS userId, COUNT(*) AS c FROM x_accounts
     WHERE status = 'active' AND handle IN (${placeholders})
     GROUP BY user_id ORDER BY c DESC, user_id LIMIT 1`
  ).bind(...handles).first()
  return row?.userId ? String(row.userId) : ''
}

function parsePersonaJson(text) {
  try {
    const value = JSON.parse(text || '{}')
    return value && typeof value === 'object' ? value : {}
  } catch {
    return {}
  }
}

export async function loadPoolPersonas(db) {
  const userId = await resolvePoolWorkbenchUserId(db)
  const storedByHandle = new Map()
  if (userId) {
    const handles = interactionAgentCatalog().map((agent) => accountKey(agent.handle)).filter(Boolean)
    if (handles.length) {
      const placeholders = handles.map((_, index) => `?${index + 2}`).join(', ')
      const { results } = await db.prepare(
        `SELECT handle, persona_json, updated_at FROM x_agent_profiles
         WHERE user_id = ?1 AND handle IN (${placeholders})`
      ).bind(userId, ...handles).all()
      for (const row of results || []) {
        storedByHandle.set(String(row.handle).toLowerCase(), {
          persona: parsePersonaJson(row.persona_json),
          updatedAt: Number(row.updated_at) || 0,
        })
      }
    }
  }

  return Object.fromEntries(
    interactionAgentCatalog().map((agent) => {
      const key = accountKey(agent.handle)
      const stored = storedByHandle.get(key)?.persona || {}
      const merged = mergePoolPersona(stored, agent.handle)
      return [
        key,
        {
          handle: agent.handle,
          ...merged,
          updatedAt: storedByHandle.get(key)?.updatedAt || 0,
        },
      ]
    })
  )
}