// Fixed questions only. Each signed preview gets a fresh synthetic sender.
import { randomUUID } from 'node:crypto'

const steps = [
  ['你能干嘛', /套餐/],
  ['我想比套餐', /不同档位.*现在的套餐/, /叠加包/],
  ['我是广东号码', /广东.*每月.*流量/],
  ['啥啊', /广东.*一个月.*钱/],
]

export async function planPreview(respond, sender) {
  const turns = []
  for (const [text, expected, forbidden] of steps) {
    const event = { started: Date.now(), sender, text, contributionID: randomUUID() }
    const reply = await respond(event)
    const { turn, history, calls, web } = event.safety
    turns.push({
      history, calls, web,
      matched: turn === turns.length + 1 && expected.test(reply.text) && !forbidden?.test(reply.text)
        && !reply.cards?.length && !reply.card,
    })
  }
  return { turns }
}
