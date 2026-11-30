import { getD1 } from '../../../../../../lib/db/d1'
import {
  claimDistributionJob,
  distributionJobErrorResponse,
  finishDistributionJob,
  NO_STORE,
  recordDistributionJobEvent,
  reportDistributionResult,
  reportDistributionRetro,
} from '../../../../../../lib/distribution/jobs'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

// 分发智能体接口：凭任务的一次性 token（Authorization: Bearer）领取、回报、收尾。
function bearer(req) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') || '')
  return match ? match[1] : ''
}

const invalid = () => Response.json({ error: 'INVALID_TOKEN' }, { status: 401, headers: NO_STORE })

export async function GET(req, context) {
  const { id } = await context.params
  try {
    const job = await claimDistributionJob(getD1(), id, bearer(req))
    return job ? Response.json(job, { headers: NO_STORE }) : invalid()
  } catch (error) {
    return distributionJobErrorResponse(error, 'Claim distribution job')
  }
}

export async function POST(req, context) {
  const { id } = await context.params
  let body = null
  try {
    body = await req.json()
    const db = getD1()
    let result
    if (body?.action === 'result') result = await reportDistributionResult(db, id, bearer(req), body)
    else if (body?.action === 'retro') result = await reportDistributionRetro(db, id, bearer(req), body)
    else if (body?.action === 'finish') result = await finishDistributionJob(db, id, bearer(req))
    else throw new RangeError('INVALID_ACTION')
    return result ? Response.json(result, { headers: NO_STORE }) : invalid()
  } catch (error) {
    // #743：被拒的请求记一条事件，复盘和后台据此看到执行者踩过哪些坑。
    if (error instanceof RangeError) {
      await recordDistributionJobEvent(getD1(), id, bearer(req), {
        action: body?.action,
        platformId: body?.platformId,
        agent: body?.agent,
        model: body?.model,
        code: error.message,
      })
    }
    return distributionJobErrorResponse(error, 'Report distribution job')
  }
}
