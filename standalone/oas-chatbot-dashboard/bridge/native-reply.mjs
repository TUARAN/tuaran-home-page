import { runLoop, runtime } from './agent-loop.mjs'
import { screen } from './subject.mjs'
import { gate } from './voice-route.mjs'
import { modelStart, modelEnd } from './guard.mjs'
import { canExtract, plan, publicEvidence } from './network.mjs'
import { verify } from './summary.mjs'
import { budget } from './clock.mjs'
import { modelFailure } from './diagnostics.mjs'
export async function nativeReply(event, session) {
  if (!session || !event.safety || screen(event.text) || !canExtract(event.text)) return
  const task = plan(event.text, null, true)
  if (task && !['web', 'clarify'].includes(task.kind)) return
  let sdk
  try {
    sdk = await runtime()
  } catch {
    return
  }
  event.branch = 'general'
  event.decision = 'model'
  try {
    return await gate(() =>
      runLoop({
        ...sdk,
        event,
        session,
        start: modelStart,
        end: modelEnd,
        ms: budget(45000),
        search: (source, topic, need) =>
          !screen(source) && !screen(topic) && publicEvidence(source, topic, need),
        verify: (raw, e) => verify(raw, e.rows, e.task, e.topic, e.today),
      }),
    )
  } catch (e) {
    event.branch = 'model_retry'
    event.decision = 'fallback'
    return modelFailure(e)
  }
}
