import { getOptionalRequestContext } from '@cloudflare/next-on-pages'

import { reconcileOperations } from '../../../../lib/admin/operationIncidents'
import { getD1 } from '../../../../lib/db/d1'
import { safeEqual } from '../../../../lib/auth/ownerAuth'
import { checkSiteHealth } from '../../../../lib/site/siteHealth'
import { applySiteHealthProbe, publicSiteStatus } from '../../../../lib/site/siteStatusCore'
import {
  getSiteStatusBucket,
  readSiteStatus,
  readSiteStatusMonitor,
  writeSiteStatus,
  writeSiteStatusMonitor,
} from '../../../../lib/site/siteStatusStore'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const SECRET_HEADER = 'x-site-status-secret'

function configuredSecrets(env) {
  return [
    env?.SITE_STATUS_MONITOR_SECRET,
    env?.AUTOMATION_ALERT_SECRET,
    process.env.SITE_STATUS_MONITOR_SECRET,
    process.env.AUTOMATION_ALERT_SECRET,
  ]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
}

export async function POST(request) {
  const context = getOptionalRequestContext()
  const env = context?.env || {}
  const secrets = configuredSecrets(env)
  if (!secrets.length) {
    return Response.json({ ok: false, error: 'SITE_STATUS_MONITOR_SECRET_NOT_CONFIGURED' }, { status: 503 })
  }
  const supplied = request.headers.get(SECRET_HEADER) || ''
  if (!secrets.some((secret) => safeEqual(supplied, secret))) {
    return Response.json({ ok: false, error: 'UNAUTHORIZED' }, { status: 401 })
  }

  // 复用已鉴权的定时探活。任务表不可用时不影响站点健康状态。
  context?.ctx?.waitUntil(Promise.resolve().then(() => reconcileOperations(getD1()))
    .catch(error => console.error('Operation reconciliation failed', error)))

  const bucket = getSiteStatusBucket(env)
  if (!bucket) {
    return Response.json({ ok: false, error: 'SITE_STATUS_STORAGE_UNAVAILABLE' }, { status: 503 })
  }

  const now = Date.now()
  const health = await checkSiteHealth(env, now)
  try {
    const [current, monitor] = await Promise.all([
      readSiteStatus(bucket, now),
      readSiteStatusMonitor(bucket),
    ])
    const result = applySiteHealthProbe({ current, monitor, healthy: health.healthy, now })
    await Promise.all([
      result.changed ? writeSiteStatus(bucket, result.status, now) : Promise.resolve(result.status),
      writeSiteStatusMonitor(bucket, result.monitor),
    ])
    return Response.json({
      ok: true,
      changed: result.changed,
      health,
      status: publicSiteStatus(result.status, now),
      monitor: result.monitor,
    })
  } catch {
    return Response.json({ ok: false, error: 'SITE_STATUS_MONITOR_WRITE_FAILED' }, { status: 500 })
  }
}
