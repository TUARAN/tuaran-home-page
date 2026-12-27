import { getOwnerOrReject } from '../../../../lib/admin/adminAuth'
import { getD1 } from '../../../../lib/db/d1'
import { callOllama } from '../../../../lib/ai/ollama'
import { handleAran } from '../../../../lib/admin/aranHandler.mjs'

export const runtime = 'edge'

export async function POST(req) {
  return handleAran(req, { getOwnerOrReject, getD1, callOllama })
}
