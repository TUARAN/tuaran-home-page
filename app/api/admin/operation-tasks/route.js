import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { readOperations, reconcileOperations, recordOperation } from '../../../../lib/admin/operationIncidents'
import { readOperationLedger } from '../../../../lib/admin/operationLedger'
import { getD1 } from '../../../../lib/db/d1'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

function reply(data, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET(request) {
  const auth = await getOwnerOrReject(request)
  if (!auth.ok) return auth.response
  try {
    return reply({ actions: await readOperationLedger(getD1()) })
  } catch {
    return reply({ error: 'LEDGER_UNAVAILABLE' }, 503)
  }
}

export async function POST(request) {
  const auth = await getOwnerOrReject(request)
  if (!auth.ok) return auth.response
  const origin = request.headers.get('origin')
  if ((origin && origin !== new URL(request.url).origin) ||
      !request.headers.get('content-type')?.startsWith('application/json')) return reply({ error: 'FORBIDDEN' }, 403)
  const input = await request.json().catch(() => null)
  if (!['sync', 'record'].includes(input?.action)) return reply({ error: 'INVALID_INPUT' }, 400)
  try {
    const db = getD1()
    await reconcileOperations(db)
    if (input.action === 'record') {
      const status = await recordOperation(db, input)
      if (status !== 200) return reply({ error: status === 409 ? 'CLOSED' : 'INVALID_INPUT' }, status)
    }
    return reply(await readOperations(db))
  } catch (error) {
    return reply({ error: /no such table/i.test(String(error)) ? 'MIGRATION_REQUIRED' : 'DB_UNAVAILABLE' }, 503)
  }
}
