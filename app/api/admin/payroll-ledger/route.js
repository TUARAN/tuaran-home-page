import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { PAYROLL_LEDGER_KEY, summarizePayroll } from '../../../../lib/admin/payrollLedger'
import { getPrivateDocumentsR2 } from '../../../../lib/db/r2'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const PRIVATE = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
}

function json(body, status = 200) {
  return Response.json(body, { status, headers: PRIVATE })
}

export async function GET(req) {
  const guard = await getOwnerOrReject(req)
  if (!guard.ok) return guard.response
  let bucket
  try {
    bucket = getPrivateDocumentsR2()
  } catch {
    return json({ error: 'STORAGE_UNAVAILABLE' }, 503)
  }
  try {
    const object = await bucket.get(PAYROLL_LEDGER_KEY)
    if (!object) return json({ empty: true })
    return json({ summary: summarizePayroll(await object.json()) })
  } catch {
    return json({ error: 'LEDGER_READ_FAILED' }, 500)
  }
}
