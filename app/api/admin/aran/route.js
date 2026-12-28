import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { callDeepSeekJson } from '../../../../lib/ai/deepseek'
import { handleAran } from '../../../../lib/admin/aranHandler.mjs'

export const runtime = 'edge'

export async function POST(req) {
  return handleAran(req, { getOwnerOrReject, callDeepSeekJson })
}
