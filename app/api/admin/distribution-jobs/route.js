import { distributionHistory, readCatchupDay, claimCatchupDay } from '../../../../lib/distribution/catchup'
import { resolveCatchupBatchTarget, LEGACY_CATCHUP_BATCH_ID } from '../../../../lib/distribution/catchupBatches'
import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import {
  ActiveJobExistsError,
  cancelDistributionJob,
  cancelDistributionJobs,
  claimPendingDistributionJob,
  createDistributionJob,
  deleteDistributionJob,
  deleteDistributionJobs,
  distributionJobErrorResponse,
  getNextCatchupOrder,
  listDistributionJobExecutorLabels,
  listDistributionJobs,
  mergePendingJobsIntoCatchup,
  NO_STORE,
  pauseDistributionJob,
  resumeDistributionJob,
  reissueDistributionJobToken,
  summarizeDistributionExecutors,
  sweepStaleDistributionJobs,
  updateDistributionJobAdminNote,
  updateDistributionJobInvokedBy,
  updateDistributionJobPlannedAt,
} from '../../../../lib/distribution/jobs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

// 后台智能体任务台：列任务、建任务、取消、重新签发领取 token。
// 建任务返回的一次性 token 只出现在这次响应里。
export async function GET(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  try {
    const url = new URL(req.url)
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
    const pageSize = Math.max(1, Math.min(100, Number(url.searchParams.get('pageSize')) || 10))
    const db = getD1()
    if (url.searchParams.get('summary') === '1') {
      const { articleCount, articles, platforms } = await distributionHistory(db)
      return Response.json({ history: { articleCount, articles, platforms } }, { headers: NO_STORE })
    }
    // #897：列表前先清理领取超时和过期的观点帖，台账不再堆积僵死的执行中 / 待领取。
    const swept = await sweepStaleDistributionJobs(db)
    const listed = await listDistributionJobs(db, {
      limit: pageSize,
      offset: (page - 1) * pageSize,
      status: url.searchParams.get('status') || '',
      catchupOnly: url.searchParams.get('scope') === 'catchup',
      catchupBatchId: url.searchParams.get('batch') || url.searchParams.get('catchupBatchId') || '',
      progress: url.searchParams.get('progress') || '',
      shape: url.searchParams.get('shape') || '',
      platform: url.searchParams.get('platform') || '',
      executor: url.searchParams.get('executor') || '',
      invokedBy: url.searchParams.get('invokedBy') || '',
      query: url.searchParams.get('q') || url.searchParams.get('query') || '',
    })
    const executors = await listDistributionJobExecutorLabels(db)
    const history = await distributionHistory(db)
    if (history.backlog.length) history.today = await readCatchupDay(db, history)
    const executorStats = await summarizeDistributionExecutors(db)
    return Response.json({ ...listed, page, pageSize, executors, executorStats, history, swept }, { headers: NO_STORE })
  } catch (error) {
    return distributionJobErrorResponse(error, 'List distribution jobs')
  }
}

export async function POST(req) {
  const auth = await getOwnerOrReject(req)
  if (!auth.ok) return auth.response
  try {
    const body = await req.json()
    const { action, id } = body
    const db = getD1()
    if (action === 'claim_catchup') {
      const batchId = body?.catchupBatchId ?? body?.batchId ?? null
      return Response.json(await claimCatchupDay(db, Date.now(), { batchId }), { headers: NO_STORE })
    }
    if (action === 'claim_pending') {
      return Response.json(
        await claimPendingDistributionJob(db, { claimedBy: body?.claimedBy ?? body?.invokedBy }),
        { headers: NO_STORE },
      )
    }
    if (action === 'merge_pending_catchup') {
      return Response.json(await mergePendingJobsIntoCatchup(db, body?.ids, {
        catchupBatchId: body?.catchupBatchId ?? body?.batchId ?? null,
        catchupBatchTitle: body?.catchupBatchTitle ?? body?.batchTitle ?? null,
        catchupBatchNote: body?.catchupBatchNote ?? body?.batchNote ?? '',
      }), { headers: NO_STORE })
    }
    if (action === 'import_catchup') {
      const batch = await resolveCatchupBatchTarget(db, {
        batchId: body?.catchupBatchId ?? body?.batchId ?? null,
        batchTitle: body?.catchupBatchTitle ?? body?.batchTitle ?? null,
        note: body?.catchupBatchNote ?? body?.batchNote ?? '',
        defaultBatchId: body?.catchupBatchId || body?.batchId || body?.catchupBatchTitle || body?.batchTitle
          ? null
          : LEGACY_CATCHUP_BATCH_ID,
      })
      const orderRaw = body.order
      const order = orderRaw == null || orderRaw === ''
        ? await getNextCatchupOrder(db, batch.id)
        : Number(orderRaw)
      if (!Number.isInteger(order) || order < 1) throw new RangeError('INVALID_CATCHUP_ORDER')
      const existing = await db
        .prepare('SELECT id, url FROM distribution_jobs WHERE catchup_batch_id = ? AND catchup_order = ?')
        .bind(batch.id, order)
        .first()
      if (existing) {
        if (existing.url !== body.url) throw new RangeError('CATCHUP_ORDER_CONFLICT')
        return Response.json({ id: existing.id, batchId: batch.id, reused: true }, { headers: NO_STORE })
      }
      try {
        const created = await createDistributionJob(db, body, {
          createdBy: auth.user?.login || '',
          duplicatePolicy: 'create_new',
          catchupOrder: order,
          catchupBatchId: batch.id,
        })
        const batchTotal = await getNextCatchupOrder(db, batch.id) - 1
        await updateDistributionJobAdminNote(
          db,
          created.id,
          `补发任务「${batch.title}」${order}/${batchTotal}；执行前先核验平台，已发及审核中不重发。`,
        )
        return Response.json({ id: created.id, batchId: batch.id, reused: false }, { headers: NO_STORE })
      } catch (error) {
        const raced = await db
          .prepare('SELECT id, url FROM distribution_jobs WHERE catchup_batch_id = ? AND catchup_order = ?')
          .bind(batch.id, order)
          .first()
        if (raced?.url === body.url) return Response.json({ id: raced.id, batchId: batch.id, reused: true }, { headers: NO_STORE })
        throw error
      }
    }
    if (action === 'create') {
      const createdBy = auth.user?.login || auth.user?.name || ''
      const duplicatePolicy = ['check', 'reuse', 'create_new'].includes(body?.duplicatePolicy) ? body.duplicatePolicy : 'check'
      const invokedBy = body?.invokedBy
      return Response.json(
        await createDistributionJob(db, body, { createdBy, invokedBy, duplicatePolicy, requirePlannedAt: true }),
        { status: 201, headers: NO_STORE },
      )
    }
    if (action === 'pause') return Response.json(await pauseDistributionJob(db, id), { headers: NO_STORE })
    if (action === 'resume') return Response.json(await resumeDistributionJob(db, id), { headers: NO_STORE })
    if (action === 'cancel') return Response.json(await cancelDistributionJob(db, id), { headers: NO_STORE })
    if (action === 'cancel_batch') {
      return Response.json(await cancelDistributionJobs(db, body?.ids), { headers: NO_STORE })
    }
    if (action === 'delete') return Response.json(await deleteDistributionJob(db, id), { headers: NO_STORE })
    if (action === 'delete_batch') {
      return Response.json(await deleteDistributionJobs(db, body?.ids), { headers: NO_STORE })
    }
    if (action === 'set_admin_note') {
      return Response.json(await updateDistributionJobAdminNote(db, id, body?.adminNote), { headers: NO_STORE })
    }
    if (action === 'set_planned_at') {
      return Response.json(await updateDistributionJobPlannedAt(db, id, body?.plannedAt), { headers: NO_STORE })
    }
    if (action === 'set_invoked_by') {
      return Response.json(await updateDistributionJobInvokedBy(db, id, body?.invokedBy), { headers: NO_STORE })
    }
    if (action === 'reissue') return Response.json(await reissueDistributionJobToken(db, id), { headers: NO_STORE })
    throw new RangeError('INVALID_ACTION')
  } catch (error) {
    if (error instanceof ActiveJobExistsError) {
      return Response.json({ error: 'ACTIVE_JOB_EXISTS', job: error.job }, { status: 409, headers: NO_STORE })
    }
    return distributionJobErrorResponse(error, 'Update distribution job')
  }
}
