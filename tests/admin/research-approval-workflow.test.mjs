import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const workflowSource = await readFile(
  new URL('../../.github/workflows/research-approval.yml', import.meta.url),
  'utf8',
)
const cronSource = await readFile(
  new URL('../../app/api/cron/research-approval/route.js', import.meta.url),
  'utf8',
)

test('调研审批定时任务用本次 Actions 令牌访问 GitHub', () => {
  assert.match(cronSource, /x-github-publish-token/)
  assert.match(cronSource, /GITHUB_SYNC_TOKEN/)
  assert.match(workflowSource, /contents:\s*write/)
  assert.match(workflowSource, /x-github-publish-token: \$GITHUB_TOKEN/)
})