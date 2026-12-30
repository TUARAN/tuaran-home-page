import { validFocus } from './harness.mjs'
import { runLoop, runtime } from './agent-loop.mjs'
import { screen } from './subject.mjs'
import { offerRows, available } from './card-runtime.mjs'
import { declinesCard } from './topic.mjs'
import { gate } from './voice-route.mjs'
import { modelStart, modelEnd } from './guard.mjs'
import { canExtract, plan, publicEvidence } from './network.mjs'
import { verify } from './summary.mjs'
import { budget } from './clock.mjs'
import { blocked, modelFailure, note } from './diagnostics.mjs'
export async function nativeReply(event, session, recentPlay) {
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
        rows: declinesCard(event.text) ? [] : offerRows,
        available,
        event,
        session,
        recentPlay,
        start: modelStart,
        end: modelEnd,
        blocked,
        note,
        ms: budget(43000),
        search: (source, topic, need, signal, focus, timeout, attempt) =>
          !screen(source) &&
          !screen(topic) &&
          publicEvidence(source, topic, need, signal, validFocus(focus, source), timeout, attempt),
        verify: (raw, e) => verify(raw, e.rows, e.task, e.topic, e.today),
      }),
    )
  } catch (e) {
    event.branch = 'model_retry'
    event.decision = 'fallback'
    return modelFailure(e)
  }
}
