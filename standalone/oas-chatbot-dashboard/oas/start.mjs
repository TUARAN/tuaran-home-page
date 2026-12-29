import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { privateAssets } from '../lib/assets.js'
import { dashboard, mountLinks } from './server.mjs'
import { openStore } from './storage.mjs'

const dir = process.env.DASH_DATA || '/data/dashboard'
const { origin, DASH_AUTH, REPORT_KEY, MANGO_AUDIT_PUBLIC_KEY, MANGO_AUDIT_LOOKUP_KEY, MANGO_TRIAL } =
  JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'))
if (!DASH_AUTH) throw Error('Missing dashboard login')
const HEALTH = openStore(join(dir, 'history.sqlite'))
for (const [path, asset] of privateAssets) {
  if (asset[0] === 'text/javascript' && !path.startsWith('/vendor/')) asset[1] = mountLinks(asset[1])
}
export const handle = dashboard(origin, {
  HEALTH,
  DASH_AUTH,
  REPORT_KEY,
  MANGO_AUDIT_PUBLIC_KEY,
  MANGO_AUDIT_LOOKUP_KEY,
  MANGO_TRIAL,
})
