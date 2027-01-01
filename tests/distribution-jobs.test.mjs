import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

import { HARNESS_VERSION, SITE_ORIGIN } from '../lib/distribution/harness.js'
import { AUTHOR_INTRO_MARKDOWN } from '../lib/site/authorIntroMarkdown.js'
import {
  ActiveJobExistsError,
  cancelDistributionJob,
  cancelDistributionJobs,
  deleteDistributionJob,
  deleteDistributionJobs,
  claimDistributionJob,
  claimPendingDistributionJob,
  createDistributionJob as createDistributionJobImpl,
  getNextCatchupOrder,
  mergePendingJobsIntoCatchup,
  DISTRIBUTION_JOB_TOKEN_TTL_MS,
  SHORT_JOB_STALE_AFTER_MS,
  finishDistributionJob,
  hashDistributionToken,
  listDistributionJobs,
  parsePlannedAt,
  pauseDistributionJob,
  recordDistributionJobEvent,
  resumeDistributionJob,
  reissueDistributionJobToken,
  reportDistributionResult,
  reportDistributionRetro,
  summarizeJobStatus,
  sweepStaleDistributionJobs,
  updateDistributionJobAdminNote,
  updateDistributionJobInvokedBy,
  updateDistributionJobPlannedAt,
} from '../lib/distribution/jobs.js'
import { buildDistributionClaimPrompt } from '../lib/distribution/taskPrompt.js'
import { distributionProgress } from '../lib/distribution/progress.js'

// 用 node:sqlite 模拟 D1 的 prepare().bind().run/all/first 接口。
async function createD1() {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(await readFile(new URL('../migrations/0139_distribution_agent_jobs.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0141_distribution_jobs_short.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0142_distribution_agent_model.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0143_distribution_result_attempts.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0144_distribution_job_retros.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0145_distribution_job_admin_note.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0150_distribution_job_planned_at.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0151_distribution_job_invoked_by.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0157_distribution_catchup.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0162_distribution_catchup_planned_at.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0164_distribution_grokbot_default_model.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0168_distribution_job_claimed_by.sql', import.meta.url), 'utf8'))
  sqlite.exec(await readFile(new URL('../migrations/0170_distribution_catchup_batches.sql', import.meta.url), 'utf8'))
  return {
    sqlite,
    prepare(sql) {
      const statement = sqlite.prepare(sql)
      let params = []
      const api = {
        bind(...values) {
          params = values
          return api
        },
        async run() {
          return { meta: { changes: Number(statement.run(...params).changes) } }
        },
        async all() {
          return { results: statement.all(...params).map((row) => ({ ...row })) }
        },
        async first() {
          const row = statement.get(...params)
          return row ? { ...row } : null
        },
      }
      return api
    },
    async batch(statements) {
      const results = []
      for (const statement of statements) {
        results.push(await statement.run())
      }
      return results
    },
  }
}

const ARTICLE = {
  title: '  Cloudflare\n文章 ',
  url: `${SITE_ORIGIN}/articles/demo`,
  summary: '摘要',
  tags: ['AI', ' '],
  markdown: '正文 ![图](/images/a.png)',
}

const PLANNED_AT_TEST_FLOOR = Date.parse('2020-01-01T00:00:00Z')

// 补发建单仍可无 plannedAt；普通建单测试默认补上 plannedAt，并与建单 now 同标尺（旧用例 now 常为 1_000）。
async function createDistributionJob(db, raw, options = {}) {
  let opts = options
  let now = opts.now ?? Date.now()
  const hasPlan = raw?.plannedAt != null && raw?.plannedAt !== ''
  if (opts.catchupOrder == null && !hasPlan && now < PLANNED_AT_TEST_FLOOR) {
    now = PLANNED_AT_TEST_FLOOR + now
    opts = { ...opts, now }
  }
  const payload = opts.catchupOrder == null && !hasPlan ? { ...raw, plannedAt: now } : raw
  return createDistributionJobImpl(db, payload, opts)
}

test('同 contentKey 重复建任务默认冲突，可复用或强制新建', async () => {
  const db = await createD1()
  const payload = { ...ARTICLE, contentKey: 'article:demo', platformIds: ['csdn'] }
  const first = await createDistributionJob(db, payload, { now: 1_000 })
  await assert.rejects(() => createDistributionJob(db, payload, { now: 2_000 }), ActiveJobExistsError)
  const reused = await createDistributionJob(db, payload, { now: 3_000, duplicatePolicy: 'reuse' })
  assert.equal(reused.id, first.id)
  assert.equal(reused.reused, true)
  assert.equal(reused.plannedAt, first.plannedAt)
  assert.notEqual(reused.token, first.token)
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM distribution_jobs').get().n, 1)
  await createDistributionJob(db, payload, { now: 4_000, duplicatePolicy: 'create_new' })
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM distribution_jobs').get().n, 2)
})

test('建任务只存 token 哈希，入参校验', async () => {
  const db = await createD1()
  const now = 1_000
  const effectiveNow = PLANNED_AT_TEST_FLOOR + now
  const job = await createDistributionJob(db, { ...ARTICLE, platformIds: ['csdn', 'unknown'] }, { createdBy: 'tuaran', now })
  assert.match(job.token, /^[0-9a-f]{64}$/)
  assert.equal(job.tokenExpiresAt, effectiveNow + DISTRIBUTION_JOB_TOKEN_TTL_MS)
  assert.deepEqual(job.platformIds, ['csdn'])
  const row = db.sqlite.prepare('SELECT * FROM distribution_jobs WHERE id = ?').get(job.id)
  assert.equal(row.token_hash, await hashDistributionToken(job.token))
  assert.ok(!JSON.stringify(row).includes(job.token))
  assert.equal(row.title, 'Cloudflare 文章')
  assert.equal(row.harness_version, HARNESS_VERSION)
  assert.equal(row.tags_json, '["AI"]')

  const plan = PLANNED_AT_TEST_FLOOR + now
  await assert.rejects(createDistributionJobImpl(db, { ...ARTICLE, markdown: '', plannedAt: plan }, { now: plan }), /MARKDOWN_REQUIRED/)
  await assert.rejects(createDistributionJobImpl(db, { ...ARTICLE, url: 'javascript:alert(1)', plannedAt: plan }, { now: plan }), /INVALID_URL/)
  await assert.rejects(createDistributionJobImpl(db, { ...ARTICLE, platformIds: ['unknown'], plannedAt: plan }, { now: plan }), /PLATFORMS_REQUIRED/)
})

test('调用者：站长手动与定时任务', async () => {
  const { invokedByLabel, isScheduledInvoker } = await import('../lib/distribution/invokers.js')
  const db = await createD1()
  const defaulted = await createDistributionJob(db, { ...ARTICLE, contentKey: 'default-invoker' }, { now: 1_000 })
  const manual = await createDistributionJob(db, { ...ARTICLE, contentKey: 'manual' }, { invokedBy: 'owner_manual', now: 1_001 })
  const scheduled = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'bot', plannedAt: Date.parse('2026-12-03T06:00:00+08:00') },
    { invokedBy: 'grokbot_schedule', now: Date.parse('2026-12-02T12:00:00+08:00') },
  )
  const t3 = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 't3', plannedAt: Date.parse('2026-12-03T06:00:00+08:00') },
    { invokedBy: 't3_schedule', now: Date.parse('2026-12-02T12:00:00+08:00') },
  )
  assert.equal(defaulted.invokedBy, 'owner_manual')
  assert.equal(manual.invokedBy, 'owner_manual')
  assert.equal(scheduled.invokedBy, 'grokbot_schedule')
  assert.equal(t3.invokedBy, 't3_schedule')
  assert.equal(invokedByLabel('grokbot_schedule'), 'Grokbot 定时')
  assert.equal(invokedByLabel('t3_schedule'), 'T3 定时')
  assert.equal(isScheduledInvoker('t3_schedule'), true)
  assert.equal(isScheduledInvoker('grokbot_schedule'), true)
  assert.equal(isScheduledInvoker('owner_manual'), false)
  const listed = await listDistributionJobs(db, { invokedBy: 'grokbot_schedule' })
  assert.equal(listed.total, 1)
  assert.equal(listed.jobs[0].contentKey, 'bot')
  assert.equal((await listDistributionJobs(db, { invokedBy: 't3_schedule' })).jobs[0].contentKey, 't3')
})

test('调用者可由站长更正，非法取值拒绝', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-03T08:00:00+08:00')
  const created = await createDistributionJob(db, { ...ARTICLE, contentKey: 'fix-invoker' }, { invokedBy: 'owner_manual', now })
  assert.equal(created.invokedBy, 'owner_manual')
  await updateDistributionJobInvokedBy(db, created.id, 'grokbot_schedule', now + 1)
  const row = db.sqlite.prepare('SELECT invoked_by FROM distribution_jobs WHERE id = ?').get(created.id)
  assert.equal(row.invoked_by, 'grokbot_schedule')
  const { jobs: [listed] } = await listDistributionJobs(db, { invokedBy: 'grokbot_schedule' })
  assert.equal(listed.id, created.id)
  await assert.rejects(updateDistributionJobInvokedBy(db, created.id, 'cron', now + 2), /INVALID_INVOKED_BY/)
  await assert.rejects(updateDistributionJobInvokedBy(db, created.id, '', now + 2), /INVALID_INVOKED_BY/)
})

test('智能体领取、逐平台回报、收尾后 token 失效', async () => {
  const db = await createD1()
  const { id, token } = await createDistributionJob(db, { ...ARTICLE, platformIds: ['juejin', 'csdn'] }, { now: 1_000 })

  assert.equal(await claimDistributionJob(db, id, 'f'.repeat(64), 2_000), null)
  const claimed = await claimDistributionJob(db, id, token, 2_000)
  assert.equal(claimed.status, 'claimed')
  assert.deepEqual(claimed.platformIds, ['juejin', 'csdn'])
  assert.ok(claimed.markdown.includes(`](${SITE_ORIGIN}/images/a.png)`))
  assert.match(claimed.markdown, /^> ✨ 涂阿燃 ·/)
  assert.match(claimed.authorIntroHtml, /<blockquote>[\s\S]*<p>✨ 涂阿燃 ·/)
  assert.equal((claimed.authorIntroHtml.match(/<blockquote/g) || []).length, 1)
  assert.equal(claimed.richArticleBodyPaste, undefined)

  const codex = { agent: 'Codex', model: 'gpt-5.5' }
  const claude = { agent: 'Claude Code', model: 'claude-opus-5-5' }
  await assert.rejects(reportDistributionResult(db, id, token, { platformId: 'zhihu', status: 'published', articleUrl: 'https://zhuanlan.zhihu.com/p/1', ...codex }, 3_000), /PLATFORM_NOT_IN_JOB/)
  await assert.rejects(reportDistributionResult(db, id, token, { platformId: 'juejin', status: 'done', ...codex }, 3_000), /INVALID_RESULT_STATUS/)
  await assert.rejects(reportDistributionResult(db, id, token, { platformId: 'juejin', status: 'failed', model: 'gpt-5.5' }, 3_000), /AGENT_REQUIRED/)
  await assert.rejects(reportDistributionResult(db, id, token, { platformId: 'juejin', status: 'failed', agent: 'Codex', model: '  ' }, 3_000), /MODEL_REQUIRED/)
  await reportDistributionResult(db, id, token, { platformId: 'juejin', status: 'failed', notes: '超时', ...codex }, 3_000)
  const reported = await reportDistributionResult(db, id, token, { platformId: 'juejin', status: 'reviewing', articleUrl: 'https://juejin.cn/post/1', playbookDeviation: '按钮改名', ...claude }, 4_000)
  assert.deepEqual(reported, { ok: true, platformId: 'juejin', status: 'reviewing', ...claude })

  const { jobs: [listed] } = await listDistributionJobs(db)
  assert.equal(listed.contentShape, 'article')
  assert.equal(listed.bodyPreview, '')
  assert.equal(listed.results.length, 1)
  assert.equal(listed.results[0].status, 'reviewing')
  assert.equal(listed.results[0].playbookDeviation, '按钮改名')
  assert.equal(listed.results[0].agent, 'Claude Code', '重报覆盖为最新执行者')
  assert.equal(listed.results[0].model, 'claude-opus-5-5')
  assert.equal(listed.agentClient, 'Claude Code')
  assert.equal(listed.agentModel, 'claude-opus-5-5')
  assert.equal(listed.markdown, undefined, '列表不带正文')

  assert.equal(listed.results[0].attempts, 2, '同一平台重报累计次数')

  await assert.rejects(finishDistributionJob(db, id, token, 5_000), /PLATFORMS_NOT_REPORTED:csdn/)
  await reportDistributionResult(db, id, token, { platformId: 'csdn', status: 'failed', notes: '登录过期', ...codex }, 5_000)
  await assert.rejects(finishDistributionJob(db, id, token, 5_000), /RETRY_REQUIRED:csdn/)
  await reportDistributionResult(db, id, token, { platformId: 'csdn', status: 'failed', notes: '重登后仍失败', ...codex }, 5_000)
  await assert.rejects(finishDistributionJob(db, id, token, 5_000), /RETRO_REQUIRED/)
  await reportDistributionRetro(db, id, token, {
    ...codex,
    summary: '掘金成功，CSDN 登录过期',
    issues: [{ category: 'login_handoff', cause: 'environment', platformId: 'csdn', detail: '重登后仍失败' }],
  }, 5_000)
  const finishedResult = await finishDistributionJob(db, id, token, 5_000)
  assert.equal(finishedResult.status, 'partial')
  assert.match(finishedResult.advice, /^Codex · gpt-5\.5：1\/2 个平台成功/)
  assert.equal(await claimDistributionJob(db, id, token, 6_000), null)
  assert.equal(await reportDistributionResult(db, id, token, { platformId: 'csdn', status: 'published' }, 6_000), null)
  const { jobs: [finished] } = await listDistributionJobs(db)
  assert.equal(finished.status, 'partial')
  assert.equal(finished.tokenExpiresAt, 0)
})

test('长文含 X 时附带 richArticleBodyPaste 且无重复作者块', async () => {
  const db = await createD1()
  const { id, token } = await createDistributionJob(
    db,
    { ...ARTICLE, platformIds: ['twitter', 'juejin'] },
    { now: 1_000 },
  )
  const claimed = await claimDistributionJob(db, id, token, 2_000)
  assert.ok(claimed.richArticleBodyPaste?.html)
  assert.match(claimed.richArticleBodyPaste.subtitle, /摘要/)
  assert.doesNotMatch(claimed.richArticleBodyPaste.html, /<blockquote/)
  assert.doesNotMatch(claimed.richArticleBodyPaste.text, /涂阿燃 ·/)
  assert.match(claimed.markdown, /^> ✨ 涂阿燃 ·/)
  const x = claimed.xArticlePaste
  assert.ok(x?.html)
  assert.match(x.html, /^<p>正文<\/p>/)
  assert.match(x.html, /<hr><p>✨ 涂阿燃 ·/)
  assert.ok(x.html.indexOf('<hr>') < x.html.indexOf('✨ 涂阿燃'))
  assert.ok(x.cardSummary)
  assert.doesNotMatch(x.cardSummary, /涂阿燃/)
  assert.doesNotMatch(x.html, /<p>[^<]*<p>/, '图片占位不能嵌套在段落里')
  assert.equal(x.authorIntroAtEnd, true)
  assert.doesNotMatch(x.html, /<blockquote|<table|<h3/)
  assert.ok(x.coverImageUrl)
})

test('只有掘金时不附带 xArticlePaste', async () => {
  const db = await createD1()
  const { id, token } = await createDistributionJob(db, { ...ARTICLE, platformIds: ['juejin'] }, { now: 1_000 })
  const claimed = await claimDistributionJob(db, id, token, 2_000)
  assert.equal(claimed.xArticlePaste, undefined)
})

test('任务摘要不能是作者介绍，领取包回退正文首段', async () => {
  const db = await createD1()
  const markdown = `${AUTHOR_INTRO_MARKDOWN}\n\n## 一、结论\n\n真正的正文首段。\n\n第二段。`
  const { id, token } = await createDistributionJob(
    db,
    { ...ARTICLE, summary: AUTHOR_INTRO_MARKDOWN, markdown, platformIds: ['juejin', 'twitter', 'xiaohongshu'] },
    { now: 1_000 },
  )
  const claimed = await claimDistributionJob(db, id, token, 2_000)
  assert.equal(claimed.summary, '真正的正文首段。')
  assert.equal(claimed.richArticleBodyPaste.subtitle, '真正的正文首段。')
  assert.equal(claimed.xArticlePaste.subtitle, '真正的正文首段。')
  assert.equal(claimed.xhsTiptapPaste.lead, '真正的正文首段。')
  assert.doesNotMatch(claimed.summary, /涂阿燃|持续出版多部/)
})

test('短文任务领取 variants，不含 authorIntroHtml', async () => {
  const db = await createD1()
  const bodyText = '分发智能体现在也支持短文同步了。'
  const url = `${SITE_ORIGIN}/feed/demo-short`
  const { id, token } = await createDistributionJob(
    db,
    {
      contentShape: 'short',
      title: '短文测试',
      url,
      summary: '摘要',
      bodyText,
      platformIds: ['juejin', 'twitter'],
      appendSourceLink: true,
    },
    { now: 1_000 },
  )
  const claimed = await claimDistributionJob(db, id, token, 2_000)
  assert.equal(claimed.contentShape, 'short')
  assert.equal(claimed.body, bodyText)
  assert.ok(claimed.variants.juejin.text.includes('原文：'))
  assert.ok(claimed.variants.twitter.text.length <= 280)
  assert.equal(claimed.authorIntroHtml, undefined)
  assert.equal(claimed.markdown, undefined)

  const { jobs: [listedShort] } = await listDistributionJobs(db)
  assert.equal(listedShort.contentShape, 'short')
  assert.ok(listedShort.bodyPreview.includes('短文同步'))
  assert.equal(listedShort.bodyLength, bodyText.length)
})

test('领取含小红书时附带 xhsTiptapPaste', async () => {
  const db = await createD1()
  const { id, token } = await createDistributionJob(
    db,
    { ...ARTICLE, markdown: '> 涂阿燃\n\n## 小节\n\n正文。', platformIds: ['xiaohongshu'] },
    { now: 1_000 },
  )
  const claimed = await claimDistributionJob(db, id, token, 2_000)
  assert.ok(claimed.xhsTiptapPaste?.html)
  assert.ok(claimed.xhsTiptapPaste?.text)
  assert.ok(claimed.xhsTiptapPaste?.lead)
  assert.ok(claimed.xhsTiptapPaste.html.startsWith('<p>'))
  assert.ok(!claimed.xhsTiptapPaste.html.includes('<blockquote>'))
})

test('token 过期、取消和重新签发', async () => {
  const db = await createD1()
  const base = PLANNED_AT_TEST_FLOOR + 1_000
  const { id, token } = await createDistributionJob(db, { ...ARTICLE, contentKey: 'token-flow' }, { now: base })
  assert.equal(await claimDistributionJob(db, id, token, base + DISTRIBUTION_JOB_TOKEN_TTL_MS), null)

  const reissued = await reissueDistributionJobToken(db, id, base + 1_000)
  assert.notEqual(reissued.token, token)
  assert.equal(await claimDistributionJob(db, id, token, base + 2_000), null, '旧 token 作废')
  assert.ok(await claimDistributionJob(db, id, reissued.token, base + 2_000))

  await cancelDistributionJob(db, id, base + 3_000)
  assert.equal(await claimDistributionJob(db, id, reissued.token, base + 4_000), null)
  await assert.rejects(cancelDistributionJob(db, id, 5_000), /JOB_NOT_ACTIVE/)
  await assert.rejects(reissueDistributionJobToken(db, id, base + 4_000), /JOB_NOT_ACTIVE/)
  await assert.rejects(cancelDistributionJob(db, 'not-an-id'), /INVALID_JOB_ID/)

  const { id: id2, token: token2 } = await createDistributionJob(db, ARTICLE, { now: 10_000 })
  const { id: id3 } = await createDistributionJob(db, { ...ARTICLE, contentKey: 'other-key' }, { now: 10_000 })
  const batch = await cancelDistributionJobs(db, [id2, id3, 'done-id'], 11_000)
  assert.equal(batch.cancelled, 2)
  assert.equal(batch.skipped, 1)
  assert.equal(await claimDistributionJob(db, id2, token2, 12_000), null)

  const { id: idDone } = await createDistributionJob(db, { ...ARTICLE, contentKey: 'delete-me' }, { now: 20_000 })
  await cancelDistributionJob(db, idDone, 21_000)
  await deleteDistributionJob(db, idDone)
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM distribution_jobs WHERE id = ?').get(idDone).n, 0)
  await assert.rejects(deleteDistributionJob(db, idDone), /JOB_NOT_FOUND/)
  const { id: idActive } = await createDistributionJob(db, { ...ARTICLE, contentKey: 'still-active' }, { now: 22_000 })
  await assert.rejects(deleteDistributionJob(db, idActive), /JOB_STILL_ACTIVE/)

  const { id: id4 } = await createDistributionJob(db, { ...ARTICLE, contentKey: 'delete-batch-a' }, { now: 30_000 })
  const { id: id5 } = await createDistributionJob(db, { ...ARTICLE, contentKey: 'delete-batch-b' }, { now: 30_000 })
  await cancelDistributionJob(db, id4, 31_000)
  await cancelDistributionJob(db, id5, 31_000)
  const removed = await deleteDistributionJobs(db, [id4, id5, idActive])
  assert.equal(removed.deleted, 2)
  assert.equal(removed.skipped, 1)
})

test('任务可暂停与启动，暂停后不被领取，启动后恢复待处理', async () => {
  const db = await createD1()
  const base = PLANNED_AT_TEST_FLOOR + 1_000
  const created = await createDistributionJob(db, { ...ARTICLE, contentKey: 'pause-flow' }, { now: base })
  const reissued = await reissueDistributionJobToken(db, created.id, base + 100)

  const paused = await pauseDistributionJob(db, created.id, base + 2_000)
  assert.deepEqual(paused, { ok: true, paused: 1 })
  assert.equal(await claimDistributionJob(db, created.id, reissued.token, base + 3_000), null, '暂停后旧 token 失效')
  const row = db.sqlite.prepare('SELECT status, claimed_at, claimed_by, token_hash, token_expires_at FROM distribution_jobs WHERE id = ?').get(created.id)
  assert.equal(row.status, 'paused')
  assert.equal(row.claimed_at, null)
  assert.equal(row.claimed_by, '')
  assert.equal(row.token_hash, '')
  assert.equal(row.token_expires_at, 0)
  await assert.rejects(pauseDistributionJob(db, created.id, base + 4_000), /JOB_NOT_ACTIVE/)
  await assert.rejects(reissueDistributionJobToken(db, created.id, base + 4_000), /JOB_NOT_ACTIVE/)

  const { distributionDisplayStatus } = await import('../lib/distribution/status.js')
  const listedPaused = await listDistributionJobs(db, { status: 'paused' })
  assert.equal(listedPaused.total, 1)
  assert.equal(listedPaused.jobs[0].status, 'paused')
  assert.equal(distributionDisplayStatus(listedPaused.jobs[0]).label, '已暂停')
  assert.equal((await listDistributionJobs(db, { status: 'pending' })).total, 0)

  const resumed = await resumeDistributionJob(db, created.id, base + 5_000)
  assert.deepEqual(resumed, { ok: true, resumed: 1 })
  assert.equal(db.sqlite.prepare('SELECT status FROM distribution_jobs WHERE id = ?').get(created.id).status, 'pending')
  await assert.rejects(resumeDistributionJob(db, created.id, base + 5_500), /JOB_NOT_ACTIVE/)
  const reissuedAfterResume = await reissueDistributionJobToken(db, created.id, base + 6_000)
  assert.ok(await claimDistributionJob(db, created.id, reissuedAfterResume.token, base + 6_500))

  const claimedPaused = await pauseDistributionJob(db, created.id, base + 7_000)
  assert.deepEqual(claimedPaused, { ok: true, paused: 1 }, '执行中的任务也可暂停并作废 token')
  assert.equal(await claimDistributionJob(db, created.id, reissuedAfterResume.token, base + 8_000), null)
  assert.equal((await listDistributionJobs(db, { status: 'paused' })).total, 1)

  await deleteDistributionJob(db, created.id)
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM distribution_jobs WHERE id = ?').get(created.id).n, 0, '暂停中的任务可直接删除')

  const { id: cancellable } = await createDistributionJob(db, { ...ARTICLE, contentKey: 'pause-cancel' }, { now: base + 9_000 })
  await pauseDistributionJob(db, cancellable, base + 9_100)
  await cancelDistributionJob(db, cancellable, base + 9_200)
  assert.equal(db.sqlite.prepare('SELECT status FROM distribution_jobs WHERE id = ?').get(cancellable).status, 'cancelled')
})

test('收尾状态按目标平台的成功结果计算', () => {
  const targets = ['juejin', 'csdn']
  assert.equal(summarizeJobStatus(targets, [{ platformId: 'juejin', status: 'published' }, { platformId: 'csdn', status: 'reviewing' }]), 'done')
  assert.equal(summarizeJobStatus(targets, [{ platformId: 'juejin', status: 'published' }, { platformId: 'csdn', status: 'draft' }]), 'partial', 'draft 不算成功')
  assert.equal(summarizeJobStatus(targets, [{ platformId: 'juejin', status: 'published' }, { platformId: 'csdn', status: 'skipped' }]), 'done', '跳过的平台不计入（#897）')
  assert.equal(summarizeJobStatus(targets, [{ platformId: 'juejin', status: 'failed' }, { platformId: 'csdn', status: 'skipped' }]), 'failed')
  assert.equal(summarizeJobStatus(targets, [{ platformId: 'juejin', status: 'skipped' }, { platformId: 'csdn', status: 'skipped' }]), 'cancelled', '全部跳过记为取消')
  assert.equal(summarizeJobStatus(['juejin', 'csdn', 'weibo'], [{ platformId: 'juejin', status: 'published' }, { platformId: 'csdn', status: 'skipped' }]), 'partial', '未报平台不算成功')
  assert.equal(summarizeJobStatus(targets, [{ platformId: 'juejin', status: 'failed' }]), 'failed')
  assert.equal(summarizeJobStatus(targets, []), 'failed')
})

test('领取凭证 TTL 为 72 小时，观点帖未领取自动取消仍为 24 小时（#906）', () => {
  assert.equal(DISTRIBUTION_JOB_TOKEN_TTL_MS, 72 * 60 * 60 * 1000)
  assert.equal(SHORT_JOB_STALE_AFTER_MS, 24 * 60 * 60 * 1000)
})

test('领取指令只带任务地址和 token，不带正文', () => {
  const prompt = buildDistributionClaimPrompt({ jobId: 'abc', token: 'tok', title: 'T\n1', origin: 'http://localhost:3000/' })
  assert.ok(prompt.includes(`harness ${HARNESS_VERSION}`))
  assert.ok(prompt.includes('「任务台模式」'))
  assert.ok(prompt.includes('- 任务地址：http://localhost:3000/api/distribution/agent/jobs/abc'))
  assert.ok(prompt.includes('- token：tok'))
  assert.ok(prompt.includes('token 72 小时内有效'))
  assert.ok(prompt.includes('- 文章：T 1'))
  assert.ok(!prompt.includes('计划执行时间'))
  assert.ok(buildDistributionClaimPrompt({ jobId: 'abc', token: 'tok', title: '短', contentShape: 'short' }).includes('形态：观点'))
  assert.ok(!prompt.includes('markdown'))
  assert.ok(buildDistributionClaimPrompt({ jobId: 'abc', token: 't' }).includes(`${SITE_ORIGIN}/api/distribution/agent/jobs/abc`))
  const planned = buildDistributionClaimPrompt({
    jobId: 'abc',
    token: 'tok',
    title: 'T',
    plannedAt: Date.parse('2026-12-02T05:21:00.000Z'),
  })
  assert.ok(planned.includes('- 计划执行时间：2026-12-02 13:21（北京时间）'))
})

test('普通 create 缺 plannedAt 拒绝，显式计划时间可改写', async () => {
  const db = await createD1()
  const now = 1_700_000_000_000
  await assert.rejects(
    createDistributionJobImpl(db, { ...ARTICLE, contentKey: 'plan-missing', platformIds: ['juejin'] }, { now, requirePlannedAt: true }),
    /PLANNED_AT_REQUIRED/,
  )
  const defaulted = await createDistributionJobImpl(db, { ...ARTICLE, contentKey: 'plan-default-now', platformIds: ['juejin'] }, { now })
  assert.equal(defaulted.plannedAt, now)
  assert.equal(parsePlannedAt(undefined, now), now)
  const created = await createDistributionJob(db, { ...ARTICLE, contentKey: 'plan', platformIds: ['juejin'] }, { now })
  assert.equal(created.plannedAt, now)
  const future = now + 3_600_000
  const updated = await updateDistributionJobPlannedAt(db, created.id, future, now + 1_000)
  assert.equal(updated.plannedAt, future)
  const explicit = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'plan-2', platformIds: ['csdn'], plannedAt: future },
    { now },
  )
  assert.equal(explicit.plannedAt, future)
  await assert.rejects(updateDistributionJobPlannedAt(db, created.id, 'nope', now), /INVALID_PLANNED_AT/)
  await assert.rejects(updateDistributionJobPlannedAt(db, created.id, now + 400 * 24 * 60 * 60 * 1000, now), /INVALID_PLANNED_AT/)
})

test('补发计划未显式给时间时按顺序逐日顺延', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-15T08:43:00+08:00')
  const day = 24 * 60 * 60 * 1000
  const first = await createDistributionJob(db, { ...ARTICLE, contentKey: 'catchup-plan-1' }, { catchupOrder: 1, now })
  const second = await createDistributionJob(db, { ...ARTICLE, contentKey: 'catchup-plan-2' }, { catchupOrder: 2, now })
  const explicit = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'catchup-plan-3', plannedAt: now + 5 * day },
    { catchupOrder: 3, now },
  )
  assert.equal(first.plannedAt, now)
  assert.equal(second.plannedAt, now + day)
  assert.equal(explicit.plannedAt, now + 5 * day)
})

test('补发计划时间迁移只回填未调整过的旧记录', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-15T08:43:00+08:00')
  const day = 24 * 60 * 60 * 1000
  const legacy = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'legacy-plan-2', plannedAt: now },
    { catchupOrder: 2, now },
  )
  const adjusted = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'adjusted-plan-3', plannedAt: now + 2 * day },
    { catchupOrder: 3, now },
  )
  const manual = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'manual-plan', title: '人工任务', url: 'https://2aran.com/articles/manual-plan', plannedAt: now },
    { now },
  )
  db.sqlite.exec(await readFile(new URL('../migrations/0162_distribution_catchup_planned_at.sql', import.meta.url), 'utf8'))
  const plannedAt = (id) => db.sqlite.prepare('SELECT planned_at FROM distribution_jobs WHERE id = ?').get(id).planned_at
  assert.equal(plannedAt(legacy.id), now + day)
  assert.equal(plannedAt(adjusted.id), now + 2 * day)
  assert.equal(plannedAt(manual.id), now)
})

test('执行者标签：逐平台去重，缺逐平台记录时退回任务级字段（#711）', async () => {
  const { executorLabel, jobExecutors, normalizeExecutor } = await import('../lib/distribution/executors.js')
  assert.equal(executorLabel({ agent: 'Codex', model: 'gpt-5.5' }), 'Codex · gpt-5.5')
  assert.equal(executorLabel({ agent: '', model: '' }), '')
  assert.equal(executorLabel({ agent: 'Grok Bot', model: 'unknown' }), 'Grok Bot · grok-bot-default')
  assert.equal(executorLabel({ agent: 'grok-bot', model: '不知道' }), 'grok-bot · grok-bot-default')
  assert.equal(executorLabel({ agent: 'Grok Bot', model: '未知' }), 'Grok Bot · grok-bot-default')
  assert.equal(executorLabel({ agent: 'Grok Bot', model: '默认' }), 'Grok Bot · grok-bot-default')
  assert.equal(executorLabel({ agent: 'Grok Bot', model: 'computer-use' }), 'Grok Bot · computer-use')
  assert.deepEqual(normalizeExecutor({ agent: 'Grok Bot', model: 'unknown' }), { agent: 'Grok Bot', model: 'grok-bot-default' })
  assert.deepEqual(normalizeExecutor({ agent: 'Cursor', model: 'unknown' }), { agent: 'Cursor', model: 'unknown' })
  assert.deepEqual(jobExecutors({
    results: [
      { agent: 'Codex', model: 'gpt-5.5' },
      { agent: 'Claude Code', model: 'claude-opus-5-5' },
      { agent: 'Codex', model: 'gpt-5.5' },
    ],
  }), ['Codex · gpt-5.5', 'Claude Code · claude-opus-5-5'])
  assert.deepEqual(jobExecutors({ results: [{ agent: 'Grok Bot', model: 'unknown' }] }), ['Grok Bot · grok-bot-default'])
  assert.deepEqual(jobExecutors({ results: [{ agent: '', model: '' }], agentClient: 'Cursor', agentModel: 'unknown' }), ['Cursor · unknown'])
  assert.deepEqual(jobExecutors({ results: [] }), [])
})

test('Grok Bot 回报、复盘与事件统一记 grok-bot-default，旧台账由迁移 0164 更正', async () => {
  const db = await createD1()
  const grok = { agent: 'Grok Bot', model: 'unknown' }
  const job = await createDistributionJob(db, { ...ARTICLE, platformIds: ['juejin', 'csdn'] }, { now: 1_000 })
  await claimDistributionJob(db, job.id, job.token, 1_100)
  const reported = await reportDistributionResult(db, job.id, job.token, {
    platformId: 'juejin',
    status: 'published',
    articleUrl: 'https://juejin.cn/post/1',
    ...grok,
  }, 1_200)
  assert.equal(reported.model, 'grok-bot-default')
  const retro = await reportDistributionRetro(db, job.id, job.token, {
    ...grok,
    summary: '掘金已发，CSDN 未执行',
    issues: [{ category: 'other', cause: 'self', platformId: 'csdn', detail: '本轮未跑' }],
  }, 1_300)
  assert.equal(retro.ok, true)
  await recordDistributionJobEvent(db, job.id, job.token, { action: 'result', platformId: 'csdn', ...grok, code: 'ARTICLE_URL_REQUIRED' }, 1_400)
  assert.equal(db.sqlite.prepare('SELECT model FROM distribution_job_results WHERE job_id = ?').get(job.id).model, 'grok-bot-default')
  assert.equal(db.sqlite.prepare('SELECT model FROM distribution_job_retros WHERE job_id = ?').get(job.id).model, 'grok-bot-default')
  assert.equal(db.sqlite.prepare('SELECT model FROM distribution_job_events WHERE job_id = ?').get(job.id).model, 'grok-bot-default')
  assert.equal(db.sqlite.prepare('SELECT agent_model FROM distribution_jobs WHERE id = ?').get(job.id).agent_model, 'grok-bot-default')
  const listed = await listDistributionJobs(db, { query: 'Cloudflare' })
  const record = listed.jobs.find((item) => item.id === job.id)
  assert.equal(record.results[0].model, 'grok-bot-default')
  assert.equal(record.retro.model, 'grok-bot-default')

  // 模拟迁移前的旧记录，再执行 0164。
  db.sqlite.exec(`
    UPDATE distribution_jobs SET agent_client = 'grok-bot', agent_model = 'unknown' WHERE id = '${job.id}';
    UPDATE distribution_job_results SET agent = 'grok-bot', model = '未知' WHERE job_id = '${job.id}';
    UPDATE distribution_job_retros SET agent = 'Grok Bot', model = '不知道' WHERE job_id = '${job.id}';
    UPDATE distribution_job_events SET agent = 'grok-bot', model = '不知道' WHERE job_id = '${job.id}';
  `)
  db.sqlite.exec(await readFile(new URL('../migrations/0164_distribution_grokbot_default_model.sql', import.meta.url), 'utf8'))
  assert.equal(db.sqlite.prepare('SELECT agent_model FROM distribution_jobs WHERE id = ?').get(job.id).agent_model, 'grok-bot-default')
  assert.equal(db.sqlite.prepare('SELECT model FROM distribution_job_results WHERE job_id = ?').get(job.id).model, 'grok-bot-default')
  assert.equal(db.sqlite.prepare('SELECT model FROM distribution_job_retros WHERE job_id = ?').get(job.id).model, 'grok-bot-default')
  assert.equal(db.sqlite.prepare('SELECT model FROM distribution_job_events WHERE job_id = ?').get(job.id).model, 'grok-bot-default')
})

test('同一篇文章多次执行在台账里只记一条', async () => {
  const db = await createD1()
  const agent = { agent: 'Cursor', model: 'composer-2.5' }
  const key = 'research:topics:split-once'
  const first = await createDistributionJob(db, {
    ...ARTICLE,
    contentKey: key,
    title: '同一篇',
    platformIds: ['juejin', 'zhihu'],
  }, { now: 1_000 })
  await claimDistributionJob(db, first.id, first.token, 1_100)
  await reportDistributionResult(db, first.id, first.token, {
    platformId: 'juejin',
    status: 'published',
    articleUrl: 'https://juejin.cn/post/1',
    ...agent,
  }, 1_200)
  await reportDistributionResult(db, first.id, first.token, {
    platformId: 'zhihu',
    status: 'published',
    articleUrl: 'https://zhuanlan.zhihu.com/p/1',
    ...agent,
  }, 1_300)
  const second = await createDistributionJob(db, {
    ...ARTICLE,
    contentKey: key,
    title: '同一篇',
    platformIds: ['csdn', 'weibo'],
  }, { now: 2_000, duplicatePolicy: 'create_new' })

  const listed = await listDistributionJobs(db, { query: '同一篇' })
  assert.equal(listed.total, 1)
  assert.deepEqual(listed.progressCounts, { all: 1, published: 1, reviewing: 0, failed: 0, pending: 1 })
  assert.equal(listed.jobs.length, 1)
  const record = listed.jobs[0]
  assert.equal(record.passCount, 2)
  assert.deepEqual(record.memberIds, [first.id, second.id])
  assert.equal(record.passes.length, 2)
  assert.deepEqual(record.passes.map((pass) => pass.id), [first.id, second.id])
  assert.equal(record.passes[0].passIndex, 1)
  assert.equal(record.passes[1].passIndex, 2)
  assert.deepEqual([...record.passes[0].platformIds].sort(), ['juejin', 'zhihu'])
  assert.deepEqual([...record.passes[1].platformIds].sort(), ['csdn', 'weibo'])
  assert.equal(record.passes[0].status, 'claimed')
  assert.equal(record.passes[1].status, 'pending')
  assert.deepEqual(record.platformIds, ['juejin', 'zhihu', 'weibo', 'csdn'])
  assert.equal(record.status, 'claimed')
  assert.deepEqual(record.results.map((result) => result.platformId), ['juejin', 'zhihu'])
  assert.equal(record.id, second.id, '进行中的记录指向最近一次执行，方便复制领取指令')

  const byPlatform = await listDistributionJobs(db, { platform: 'weibo', query: '同一篇' })
  assert.equal(byPlatform.total, 1)
  assert.deepEqual(byPlatform.progressCounts, { all: 1, published: 0, reviewing: 0, failed: 0, pending: 1 })
  assert.ok(byPlatform.jobs[0].platformIds.includes('juejin'), '按平台筛选仍返回整篇文章')
  assert.equal((await listDistributionJobs(db, { status: 'done', query: '同一篇' })).total, 0)

  await createDistributionJob(db, { ...ARTICLE, contentKey: 'research:topics:other', title: '另一篇', platformIds: ['csdn'] }, { now: 3_000 })
  assert.equal((await listDistributionJobs(db, { shape: 'article', query: '篇' })).total, 2)

  await createDistributionJob(db, { ...ARTICLE, title: '无键 A', platformIds: ['csdn'] }, { now: 4_000 })
  await createDistributionJob(db, { ...ARTICLE, title: '无键 B', platformIds: ['juejin'] }, { now: 4_100 })
  assert.equal((await listDistributionJobs(db, { query: '无键' })).total, 2, '没有内容键的任务不能并成一篇')

  const short = await createDistributionJob(db, {
    contentShape: 'short',
    contentKey: key,
    title: '同一篇的观点帖',
    url: ARTICLE.url,
    bodyText: '观点帖正文',
    platformIds: ['juejin'],
  }, { now: 4_200 })
  const shapes = await listDistributionJobs(db, { query: key })
  assert.equal(shapes.total, 0, '内容键不在标题和备注里')
  const bothShapes = await listDistributionJobs(db)
  assert.equal(bothShapes.jobs.filter((job) => job.contentKey === key).length, 2, '长文和观点帖各记一条')
  assert.equal(bothShapes.jobs.find((job) => job.id === short.id).contentShape, 'short')

  await updateDistributionJobAdminNote(db, second.id, '同篇备注', 4_300)
  const noted = await listDistributionJobs(db, { query: '同篇备注' })
  assert.equal(noted.total, 1)
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM distribution_jobs WHERE content_key = ? AND admin_note = ?').get(key, '同篇备注').n, 2)

  await cancelDistributionJob(db, first.id, 5_000)
  const cancelled = await listDistributionJobs(db, { query: '同一篇', shape: 'article' })
  assert.equal(cancelled.total, 1)
  assert.equal(cancelled.jobs[0].status, 'cancelled')
  assert.equal(db.sqlite.prepare(`SELECT COUNT(*) AS n FROM distribution_jobs WHERE content_key = ? AND content_shape = 'article' AND status = 'cancelled'`).get(key).n, 2)
  await deleteDistributionJob(db, second.id)
  assert.equal(db.sqlite.prepare(`SELECT COUNT(*) AS n FROM distribution_jobs WHERE content_key = ? AND content_shape = 'article'`).get(key).n, 0)
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM distribution_jobs WHERE id = ?').get(short.id).n, 1, '观点帖不跟着长文删')

  const doneKey = 'research:topics:done-split'
  const donePass = await createDistributionJob(db, {
    ...ARTICLE,
    contentKey: doneKey,
    title: '做完的一篇',
    platformIds: ['juejin'],
  }, { now: 6_000 })
  await claimDistributionJob(db, donePass.id, donePass.token, 6_100)
  await reportDistributionResult(db, donePass.id, donePass.token, {
    platformId: 'juejin',
    status: 'published',
    articleUrl: 'https://juejin.cn/post/9',
    ...agent,
  }, 6_200)
  await reportDistributionRetro(db, donePass.id, donePass.token, { ...agent, summary: '掘金已发', issues: [] }, 6_300)
  assert.equal((await finishDistributionJob(db, donePass.id, donePass.token, 6_400)).status, 'done')
  const failedPass = await createDistributionJob(db, {
    ...ARTICLE,
    contentKey: doneKey,
    title: '做完的一篇',
    platformIds: ['csdn'],
  }, { now: 7_000, duplicatePolicy: 'create_new' })
  await claimDistributionJob(db, failedPass.id, failedPass.token, 7_100)
  await reportDistributionResult(db, failedPass.id, failedPass.token, {
    platformId: 'csdn',
    status: 'failed',
    notes: '第一次失败',
    ...agent,
  }, 7_200)
  await reportDistributionResult(db, failedPass.id, failedPass.token, {
    platformId: 'csdn',
    status: 'failed',
    notes: '重试仍失败',
    ...agent,
  }, 7_300)
  await reportDistributionRetro(db, failedPass.id, failedPass.token, {
    ...agent,
    summary: 'CSDN 未发出',
    issues: [{ category: 'other', cause: 'platform', platformId: 'csdn', detail: '发布失败' }],
  }, 7_400)
  assert.equal((await finishDistributionJob(db, failedPass.id, failedPass.token, 7_500)).status, 'failed')
  const combined = await listDistributionJobs(db, { query: '做完的一篇' })
  assert.equal(combined.total, 1)
  assert.equal(combined.jobs[0].status, 'partial')
  assert.deepEqual(combined.jobs[0].platformIds, ['juejin', 'csdn'])
  assert.equal(combined.jobs[0].results.find((result) => result.platformId === 'juejin').status, 'published')
  assert.equal(combined.jobs[0].results.find((result) => result.platformId === 'csdn').status, 'failed')
})

test('按平台进度筛选先按篇计数，再筛选和分页，待审也计入已发布', async () => {
  const db = await createD1()
  const first = await createDistributionJob(db, {
    ...ARTICLE, contentKey: 'mixed', platformIds: ['juejin', 'csdn', 'zhihu', 'weibo'],
  }, { now: 1_000 })
  await claimDistributionJob(db, first.id, first.token, 1_100)
  for (const [platformId, status] of [['juejin', 'published'], ['csdn', 'failed'], ['zhihu', 'reviewing'], ['weibo', 'draft']]) {
    await reportDistributionResult(db, first.id, first.token, {
      platformId, status, agent: 'test', model: 'test', articleUrl: 'https://example.com/article',
    }, 1_200)
  }
  await createDistributionJob(db, { ...ARTICLE, contentKey: 'waiting', platformIds: ['csdn'] }, { now: 2_000 })
  const cancelled = await createDistributionJob(db, { ...ARTICLE, contentKey: 'cancelled', platformIds: ['csdn'] }, { now: 3_000 })
  await cancelDistributionJob(db, cancelled.id, 3_100)
  const counts = { all: 3, published: 1, reviewing: 0, failed: 1, pending: 2 }
  const second = await listDistributionJobs(db, { progress: 'pending', limit: 1, offset: 1 })
  assert.equal(second.total, 2)
  assert.deepEqual(second.progressCounts, counts)
  assert.deepEqual(second.jobs.map((job) => job.id), [first.id])
  assert.deepEqual(distributionProgress(second.jobs[0]), {
    total: 4, published: 2, reviewing: 0, failed: 1, pending: 1, skipped: 0, cancelled: 0,
  })
  const failed = await listDistributionJobs(db, { progress: 'failed' })
  assert.deepEqual(failed.progressCounts, counts)
  assert.deepEqual(failed.jobs.map((job) => job.id), [first.id])
  const scoped = await listDistributionJobs(db, { progress: 'failed', platform: 'zhihu' })
  assert.deepEqual(scoped.progressCounts, { all: 1, published: 1, reviewing: 0, failed: 0, pending: 0 })
  assert.equal(scoped.total, 0)
  const reviewing = await listDistributionJobs(db, { progress: 'reviewing', platform: 'zhihu' })
  assert.equal(reviewing.total, 1)
  assert.equal(reviewing.jobs[0].platformIds.length, 4)
  const unfiltered = await listDistributionJobs(db, { progress: 'unknown' })
  assert.equal(unfiltered.total, 3)
  assert.equal(distributionProgress(unfiltered.jobs[0]).cancelled, 1)
})

test('任务列表分页、总数与标题筛选', async () => {
  const db = await createD1()
  for (let i = 0; i < 5; i += 1) {
    await createDistributionJob(db, { ...ARTICLE, title: `分页任务 ${i}`, platformIds: ['csdn'] }, { now: 10_000 - i * 100 })
  }
  const page1 = await listDistributionJobs(db, { limit: 2, offset: 0 })
  assert.equal(page1.total, 5)
  assert.equal(page1.jobs.length, 2)
  assert.equal(page1.jobs[0].title, '分页任务 0')
  const page2 = await listDistributionJobs(db, { limit: 2, offset: 2 })
  assert.equal(page2.jobs[0].title, '分页任务 2')
  const filtered = await listDistributionJobs(db, { query: '分页任务 4' })
  assert.equal(filtered.total, 1)
  assert.equal(filtered.jobs[0].title, '分页任务 4')
})

test('harness 要求回报 agent 与 model（#711）', async () => {
  const { AGENT_JOB_MODE_RULES, REPORT_FIELDS } = await import('../lib/distribution/harness.js')
  const rules = AGENT_JOB_MODE_RULES.join('\n')
  assert.match(rules, /"agent":"Claude Code","model":"claude-opus-5-5"/)
  assert.match(rules, /AGENT_REQUIRED/)
  assert.match(rules, /Grok Bot 例外/)
  assert.match(rules, /统一写 `grok-bot-default`/)
  assert.ok(REPORT_FIELDS.some((field) => /grok-bot-default/.test(field)))
  assert.ok(REPORT_FIELDS.some((field) => field.startsWith('执行者')))
})

test('成稿链校验：成功态拒绝编辑器、草稿和后台首页（#717）', async () => {
  const { assertResultUrl, nonFinalUrlReason } = await import('../lib/distribution/resultRules.js')
  const reject = (platformId, articleUrl, re) => assert.throws(() => assertResultUrl({ platformId, status: 'published', articleUrl }), re)
  reject('juejin', 'https://juejin.cn/creator/home', /NON_FINAL_ARTICLE_URL:掘金创作者后台/)
  reject('juejin', 'https://juejin.cn/editor/drafts/123', /NON_FINAL_ARTICLE_URL/)
  reject('51cto', 'https://blog.51cto.com/blogger/draft/2123148', /NON_FINAL_ARTICLE_URL/)
  reject('segmentfault', 'https://segmentfault.com/write?freshman=1', /NON_FINAL_ARTICLE_URL/)
  reject('segmentfault', 'https://segmentfault.com/howtowrite', /NON_FINAL_ARTICLE_URL/)
  reject('wechat', 'https://mp.weixin.qq.com/cgi-bin/appmsg?action=list_card', /NON_FINAL_ARTICLE_URL/)
  reject('wechat', 'https://mp.weixin.qq.com/s/abc?tempkey=1', /NON_FINAL_ARTICLE_URL/)
  reject('toutiao', 'https://mp.toutiao.com/profile_v4/graphic/publish?pgc_id=1', /NON_FINAL_ARTICLE_URL/)
  reject('weibo', 'https://card.weibo.com/article/v5/editor#/draft/4132260', /NON_FINAL_ARTICLE_URL/)
  reject('douyin-article', 'https://creator.douyin.com/creator-micro/content/upload?default-tab=5', /NON_FINAL_ARTICLE_URL/)
  reject('douyin-article', 'https://creator.douyin.com/creator-micro/content/post/article?type=new', /NON_FINAL_ARTICLE_URL/)
  reject('douyin-article', 'https://creator.douyin.com/creator-micro/home', /NON_FINAL_ARTICLE_URL/)
  reject('zhihu', 'https://zhuanlan.zhihu.com/p/1/edit', /NON_FINAL_ARTICLE_URL/)
  reject('twitter', 'https://x.com/compose/articles/edit/1', /NON_FINAL_ARTICLE_URL/)
  reject('csdn', 'https://editor.csdn.net/md/?articleId=1', /NON_FINAL_ARTICLE_URL/)
  reject('csdn', '', /ARTICLE_URL_REQUIRED/)
  for (const [platformId, url] of [
    ['juejin', 'https://juejin.cn/post/7440000000000000000'],
    ['csdn', 'https://blog.csdn.net/aifs2025/article/details/171608181'],
    ['csdn', 'https://mp.csdn.net/mp_blog/creation/success/171608181'],
    ['twitter', 'https://x.com/someone/status/2126965060232986754'],
    ['zhihu', 'https://zhuanlan.zhihu.com/p/2110418598904840503'],
    ['51cto', 'https://blog.51cto.com/u_123/456'],
    ['weibo', 'https://weibo.com/ttarticle/p/show?id=230940'],
    ['toutiao', 'https://www.toutiao.com/item/7713516980292878882/'],
    ['xiaohongshu', 'https://www.xiaohongshu.com/explore/abc'],
    ['segmentfault', 'https://segmentfault.com/a/1190000000000000'],
    ['wechat', 'https://mp.weixin.qq.com/s/AbCdEfGhIj'],
    ['douyin-article', 'https://www.douyin.com/article/123456'],
    ['douyin-article', 'https://creator.douyin.com/creator-micro/content/manage'],
  ]) {
    assert.equal(nonFinalUrlReason(platformId, url), '', `${platformId} ${url}`)
    assert.doesNotThrow(() => assertResultUrl({ platformId, status: 'published', articleUrl: url }))
  }
  // 草稿 / 失败照实回报编辑链，不拦。
  assert.doesNotThrow(() => assertResultUrl({ platformId: 'weibo', status: 'draft', articleUrl: 'https://card.weibo.com/article/v5/editor#/draft/1' }))
  assert.doesNotThrow(() => assertResultUrl({ platformId: 'xiaohongshu', status: 'failed', articleUrl: '' }))
})

test('快速档识别与执行建议（#717）', async () => {
  const { executorAdvice, isFastModel } = await import('../lib/distribution/executors.js')
  for (const model of ['composer-2.5-fast', 'gpt-5.5-mini', 'gemini-3-flash', 'claude-haiku-5-5', 'xx-lite']) assert.ok(isFastModel(model), model)
  for (const model of ['gpt-5.5', 'claude-opus-5-5', 'claude-sonnet-5-5', 'composer-2.5', 'unknown']) assert.ok(!isFastModel(model), model)
  assert.equal(executorAdvice({ agent: 'Codex', model: 'gpt-5.5', succeeded: 8, total: 8 }), '')
  assert.match(executorAdvice({ agent: 'Cursor', model: 'composer-2.5-fast', succeeded: 4, total: 8 }), /4\/8 个平台成功.*每批不超过 4 个平台/)
  assert.doesNotMatch(executorAdvice({ agent: 'Cursor', model: 'composer-2.5-fast', succeeded: 4, total: 8 }), /换用非快速档|不超过 3 个平台/)
  assert.match(executorAdvice({ agent: 'Codex', model: 'gpt-5.5', succeeded: 5, total: 8 }), /拆成每批不超过 4 个平台/)
})

test('执行者表现统计成功率与重试（#717）', async () => {
  const { summarizeDistributionExecutors } = await import('../lib/distribution/jobs.js')
  const db = await createD1()
  const { id, token } = await createDistributionJob(db, { ...ARTICLE, platformIds: ['juejin', 'csdn'] }, { now: 1_000 })
  const fast = { agent: 'Cursor', model: 'composer-2.5-fast' }
  await reportDistributionResult(db, id, token, { platformId: 'juejin', status: 'published', articleUrl: 'https://juejin.cn/post/1', ...fast }, 2_000)
  await reportDistributionResult(db, id, token, { platformId: 'csdn', status: 'failed', ...fast }, 3_000)
  await reportDistributionResult(db, id, token, { platformId: 'csdn', status: 'draft', ...fast }, 4_000)
  const [stat] = await summarizeDistributionExecutors(db)
  assert.equal(stat.label, 'Cursor · composer-2.5-fast')
  assert.equal(stat.total, 2)
  assert.equal(stat.succeeded, 1)
  assert.equal(stat.retried, 1)
  assert.equal(stat.fast, true)
  assert.match(stat.advice, /问题与处理/)
})

test('复盘：分类校验、客观信号要求列问题、收尾门槛与拒绝事件', async () => {
  const db = await createD1()
  const { id, token } = await createDistributionJob(db, { ...ARTICLE, platformIds: ['juejin'] }, { now: 1_000 })
  const claude = { agent: 'Claude Code', model: 'claude-opus-5-5' }
  const retro = { ...claude, summary: '顺利' }

  assert.equal(await reportDistributionRetro(db, id, 'f'.repeat(64), retro, 2_000), null)
  await assert.rejects(reportDistributionRetro(db, id, token, { summary: '顺利' }, 2_000), /AGENT_REQUIRED/)
  await assert.rejects(reportDistributionRetro(db, id, token, { ...claude, summary: ' ' }, 2_000), /RETRO_SUMMARY_REQUIRED/)
  await assert.rejects(
    reportDistributionRetro(db, id, token, { ...retro, issues: [{ category: 'oops', cause: 'self', detail: 'x' }] }, 2_000),
    /INVALID_RETRO_CATEGORY:oops/,
  )
  await assert.rejects(
    reportDistributionRetro(db, id, token, { ...retro, issues: [{ category: 'other', cause: 'nobody', detail: 'x' }] }, 2_000),
    /INVALID_RETRO_CAUSE:nobody/,
  )
  await assert.rejects(
    reportDistributionRetro(db, id, token, { ...retro, issues: [{ category: 'other', cause: 'self', platformId: 'zhihu', detail: 'x' }] }, 2_000),
    /PLATFORM_NOT_IN_JOB/,
  )

  // 被拒一次：事件入库，复盘不能报无问题。
  assert.equal(await recordDistributionJobEvent(db, id, 'f'.repeat(64), { action: 'result', code: 'X' }, 2_500), false, '无效 token 不记')
  assert.equal(await recordDistributionJobEvent(db, id, token, { action: 'result', platformId: 'juejin', code: 'NON_FINAL_ARTICLE_URL:drafts', ...claude }, 2_500), true)
  await reportDistributionResult(db, id, token, { platformId: 'juejin', status: 'published', articleUrl: 'https://juejin.cn/post/1', ...claude }, 3_000)
  await assert.rejects(finishDistributionJob(db, id, token, 3_500), /RETRO_REQUIRED/)
  await assert.rejects(reportDistributionRetro(db, id, token, retro, 3_500), /RETRO_ISSUES_REQUIRED:rejected:1/)
  const accepted = await reportDistributionRetro(db, id, token, {
    ...retro,
    summary: '先报了草稿链被拒',
    issues: [{ category: 'non_final_url', cause: 'self', platformId: 'juejin', detail: '改从 creator/home 取 /post/<id>' }],
    suggestions: { forSelf: '先查成功标志再报', forPlaybook: '', forHarness: '' },
  }, 3_500)
  assert.deepEqual(accepted, { ok: true, issues: 1, signals: ['rejected:1'] })

  // 复盘之后再回报，复盘过期。
  await reportDistributionResult(db, id, token, { platformId: 'juejin', status: 'published', articleUrl: 'https://juejin.cn/post/1', ...claude }, 4_000)
  await assert.rejects(finishDistributionJob(db, id, token, 4_500), /RETRO_STALE/)
  await reportDistributionRetro(db, id, token, {
    ...retro,
    issues: [{ category: 'non_final_url', cause: 'self', platformId: 'juejin', detail: '同上，补报一次' }],
  }, 4_500)
  assert.equal((await finishDistributionJob(db, id, token, 4_600)).status, 'done')

  const { jobs: [listed] } = await listDistributionJobs(db)
  assert.equal(listed.retro.agent, 'Claude Code')
  assert.equal(listed.retro.issues[0].category, 'non_final_url')
  assert.equal(listed.events.length, 1)
  assert.equal(listed.events[0].code, 'NON_FINAL_ARTICLE_URL:drafts')
  assert.equal(listed.events[0].platformId, 'juejin')
})

test('站长备注可保存并在列表中检索', async () => {
  const db = await createD1()
  const { id } = await createDistributionJob(db, { ...ARTICLE, contentKey: 'note-job', platformIds: ['juejin'] }, { now: 1_000 })
  await updateDistributionJobAdminNote(db, id, 'WorkBuddy 均衡模式，约 380 积分', 2_000)
  const { jobs } = await listDistributionJobs(db, { query: '380 积分' })
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].adminNote, 'WorkBuddy 均衡模式，约 380 积分')
})

test('迁移 0144 未跑时台账照常列出，复盘为空', async () => {
  const db = await createD1()
  db.sqlite.exec('DROP TABLE distribution_job_retros; DROP TABLE distribution_job_events;')
  await createDistributionJob(db, { ...ARTICLE, platformIds: ['juejin'] }, { now: 1_000 })
  const { jobs: [listed] } = await listDistributionJobs(db)
  assert.equal(listed.retro, null)
  assert.deepEqual(listed.events, [])
})

test('跳过：必须写原因，不要求重试，收尾不计入（#897）', async () => {
  const db = await createD1()
  const { id, token } = await createDistributionJob(db, { ...ARTICLE, platformIds: ['juejin', 'csdn', 'weibo'] }, { now: 1_000 })
  await claimDistributionJob(db, id, token, 2_000)
  const agent = { agent: 'Grok Bot', model: 'computer-use' }
  await assert.rejects(reportDistributionResult(db, id, token, { platformId: 'csdn', status: 'skipped', notes: '  ', ...agent }, 3_000), /SKIP_REASON_REQUIRED/)
  await reportDistributionResult(db, id, token, { platformId: 'juejin', status: 'reviewing', articleUrl: 'https://juejin.cn/post/1', ...agent }, 3_000)
  await reportDistributionResult(db, id, token, { platformId: 'csdn', status: 'skipped', notes: '本窗口只跑第 1 批', ...agent }, 3_000)
  await reportDistributionResult(db, id, token, { platformId: 'weibo', status: 'skipped', notes: '本窗口只跑第 1 批', ...agent }, 3_000)
  // 跳过不算「未成功」信号，顺利时复盘可以不列问题。
  const retro = await reportDistributionRetro(db, id, token, { ...agent, summary: '掘金审核中，其余本轮不执行', issues: [] }, 4_000)
  assert.deepEqual(retro.signals, [])
  const finished = await finishDistributionJob(db, id, token, 5_000)
  assert.equal(finished.status, 'done')
  const { progressCounts, jobs } = await listDistributionJobs(db, { status: 'done' })
  assert.deepEqual(progressCounts, { all: 1, published: 1, reviewing: 0, failed: 0, pending: 0 })
  assert.equal(distributionProgress(jobs[0]).skipped, 2)
})

test('全部跳过的任务收尾为已取消', async () => {
  const db = await createD1()
  const { id, token } = await createDistributionJob(db, { ...ARTICLE, platformIds: ['weibo', 'csdn'] }, { now: 1_000 })
  const agent = { agent: 'Grok Bot', model: 'computer-use' }
  await reportDistributionResult(db, id, token, { platformId: 'weibo', status: 'skipped', notes: '第 2 批不执行', ...agent }, 2_000)
  await reportDistributionResult(db, id, token, { platformId: 'csdn', status: 'skipped', notes: '第 2 批不执行', ...agent }, 2_000)
  await reportDistributionRetro(db, id, token, { ...agent, summary: '本轮不执行', issues: [] }, 3_000)
  assert.equal((await finishDistributionJob(db, id, token, 4_000)).status, 'cancelled')
})

test('领取时 token 从领取起重新计时（#897）', async () => {
  const db = await createD1()
  const base = PLANNED_AT_TEST_FLOOR + 1_000
  const { id, token } = await createDistributionJob(db, { ...ARTICLE, contentKey: 'claim-ttl-897' }, { now: base })
  const claimAt = base + DISTRIBUTION_JOB_TOKEN_TTL_MS - 10
  assert.ok(await claimDistributionJob(db, id, token, claimAt))
  const row = db.sqlite.prepare('SELECT token_expires_at FROM distribution_jobs WHERE id = ?').get(id)
  assert.equal(row.token_expires_at, claimAt + DISTRIBUTION_JOB_TOKEN_TTL_MS)
  assert.ok(await claimDistributionJob(db, id, token, claimAt + 60_000), '原有效期过后仍可继续')
})

test('清理僵死领取与过期观点帖（#897）', async () => {
  const db = await createD1()
  const agent = { agent: 'Grok Bot', model: 'computer-use' }
  const status = (id) => db.sqlite.prepare('SELECT status, claimed_at, finished_at FROM distribution_jobs WHERE id = ?').get(id)

  // 领取后没有任何回报、token 过期：退回待领取，可重新签发再领。
  const empty = await createDistributionJob(db, { ...ARTICLE, contentKey: 'empty' }, { now: 1_000 })
  await claimDistributionJob(db, empty.id, empty.token, 2_000)
  // 有部分回报、token 过期：按已报结果收尾。
  const half = await createDistributionJob(db, { ...ARTICLE, contentKey: 'half', platformIds: ['juejin', 'csdn'] }, { now: 1_000 })
  await claimDistributionJob(db, half.id, half.token, 2_000)
  await reportDistributionResult(db, half.id, half.token, { platformId: 'juejin', status: 'published', articleUrl: 'https://juejin.cn/post/2', ...agent }, 3_000)
  // 仍在有效期内的领取不动。
  const live = await createDistributionJob(db, { ...ARTICLE, contentKey: 'live' }, { now: 1_000 })
  // 长文待领取不动；观点帖过了计划时间 24 小时取消，未到的不动。
  const pendingArticle = await createDistributionJob(db, { ...ARTICLE, contentKey: 'pending-article' }, { now: 1_000 })
  const day = 24 * 60 * 60 * 1000
  const now = Date.parse('2026-12-13T12:00:00+08:00')
  const short = (key, plannedAt) => createDistributionJob(db, {
    contentShape: 'short', title: key, url: `${SITE_ORIGIN}/feed/${key}`, summary: '', bodyText: '观点', contentKey: key, platformIds: ['weibo'], plannedAt,
  }, { now: now - 3 * day })
  const oldShort = await short('elon-watch:old', now - day - 1)
  const freshShort = await short('elon-watch:fresh', now - day + 60_000)
  await claimDistributionJob(db, live.id, (await reissueDistributionJobToken(db, live.id, now - 1_000)).token, now - 1_000)

  const swept = await sweepStaleDistributionJobs(db, now)
  assert.deepEqual(swept, { released: 1, settled: 1, expired: 1 })
  assert.equal(status(empty.id).status, 'pending')
  assert.equal(status(empty.id).claimed_at, null)
  assert.equal(status(half.id).status, 'partial', '未报的 csdn 不算成功')
  assert.equal(status(half.id).finished_at, now)
  assert.equal(status(live.id).status, 'claimed')
  assert.equal(status(pendingArticle.id).status, 'pending')
  assert.equal(status(oldShort.id).status, 'cancelled')
  assert.equal(status(freshShort.id).status, 'pending')

  const reissued = await reissueDistributionJobToken(db, empty.id, now)
  assert.ok(await claimDistributionJob(db, empty.id, reissued.token, now), '退回后可重新领取')
  assert.deepEqual(await sweepStaleDistributionJobs(db, now), { released: 0, settled: 0, expired: 0 }, '重复清理无副作用')
})

test('任务台区分待处理与排队中，并按计划时间排序', async () => {
  const db = await createD1()
  const planned = Date.parse('2026-12-15T08:43:00+08:00')
  const plan1 = await createDistributionJob(db, {
    ...ARTICLE, contentKey: 'article:p1', title: '补发一', url: 'https://2aran.com/articles/p1', plannedAt: planned,
  }, { catchupOrder: 1, now: planned })
  const plan2 = await createDistributionJob(db, {
    ...ARTICLE, contentKey: 'article:p2', title: '补发二', url: 'https://2aran.com/articles/p2', plannedAt: planned,
  }, { catchupOrder: 2, now: planned })
  const manual = await createDistributionJob(db, {
    ...ARTICLE, contentKey: 'article:manual', title: '人工待处理', url: 'https://2aran.com/articles/manual', plannedAt: planned,
  }, { invokedBy: 'owner_manual', now: planned })
  const scheduled = await createDistributionJob(db, {
    ...ARTICLE, contentKey: 'article:t3', title: 'T3 排队', url: 'https://2aran.com/articles/t3', plannedAt: planned + 3_600_000,
  }, { invokedBy: 't3_schedule', now: planned })

  const { distributionDisplayStatus } = await import('../lib/distribution/status.js')
  const listed = await listDistributionJobs(db, { limit: 10 })
  assert.deepEqual(listed.jobs.map((job) => job.title), ['T3 排队', '补发一', '补发二', '人工待处理'])
  const byId = new Map(listed.jobs.map((job) => [job.id, job]))
  assert.equal(distributionDisplayStatus(byId.get(plan1.id)).label, '排队中')
  assert.equal(distributionDisplayStatus(byId.get(plan2.id)).label, '排队中')
  assert.equal(distributionDisplayStatus(byId.get(manual.id)).label, '待处理')
  assert.equal(distributionDisplayStatus(byId.get(scheduled.id)).label, '排队中')
  assert.equal(byId.get(manual.id).queueKind, 'todo')
  assert.equal(byId.get(scheduled.id).queueKind, 'queued')

  assert.deepEqual((await listDistributionJobs(db, { status: 'queued' })).jobs.map((job) => job.title), ['T3 排队', '补发一', '补发二'])
  assert.deepEqual((await listDistributionJobs(db, { status: 'todo' })).jobs.map((job) => job.title), ['人工待处理'])
  assert.equal((await listDistributionJobs(db, { status: 'pending' })).total, 4)
  assert.equal(distributionDisplayStatus({ status: 'claimed' }).label, '执行中')
})

// 全历史聚合与每日名额使用实际 SQLite 约束验证。
const { distributionHistory, readCatchupDay, claimCatchupDay } = await import('../lib/distribution/catchup.js')
test('catchup import order uniqueness, historical successes and daily allocation', async () => {
  const db = await createD1()
  const raw = { title: 'One', url: 'https://2aran.com/articles/one', contentKey: 'article:one', markdown: '# One\nBody', platformIds: ['juejin', 'csdn'] }
  const first = await createDistributionJob(db, raw, { catchupOrder: 1 })
  const second = await createDistributionJob(db, { ...raw, contentKey: 'article:two', url: 'https://2aran.com/articles/two' }, { catchupOrder: 2 })
  await assert.rejects(createDistributionJob(db, { ...raw, contentKey: 'article:three' }, { catchupOrder: 1 }))
  const now = Date.now() + 1000
  const before = await distributionHistory(db)
  const preview = await readCatchupDay(db, before, now)
  assert.equal(preview.jobId, first.id)
  assert.equal((await readCatchupDay(db, before, now)).claimed, false)
  assert.equal((await claimCatchupDay(db, now)).job.id, first.id)
  await claimDistributionJob(db, first.id, first.token)
  for (const platformId of raw.platformIds) await reportDistributionResult(db, first.id, first.token, { platformId, status: 'published', articleUrl: 'https://example.com/post', agent: 'test', model: 'test' })
  const history = await distributionHistory(db)
  assert.equal(history.platforms.published, 2)
  assert.equal(history.backlog[0].complete, true)
  const today = await readCatchupDay(db, history, now)
  assert.equal(today.claimed, true)
  assert.equal(today.jobId, first.id)
  assert.equal((await readCatchupDay(db, history, now + 86400000)).jobId, second.id)
  assert.equal((await claimCatchupDay(db, now)).job.id, first.id)
  assert.equal((await claimCatchupDay(db, now + 86400000)).job.id, second.id)
  assert.equal((await claimCatchupDay(db, now + 172800000)).job, null)
})

test('catchup starts next unclaimed article next day instead of continuing unfinished', async () => {
  const db = await createD1()
  const raw = { title: 'One', url: 'https://2aran.com/articles/one', contentKey: 'article:one', markdown: '# One\nBody', platformIds: ['juejin', 'csdn'] }
  const first = await createDistributionJob(db, raw, { catchupOrder: 1 })
  const second = await createDistributionJob(db, { ...raw, contentKey: 'article:two', url: 'https://2aran.com/articles/two' }, { catchupOrder: 2 })
  const now = Date.now() + 1000
  assert.equal((await claimCatchupDay(db, now)).job.id, first.id)
  await claimDistributionJob(db, first.id, first.token)
  await reportDistributionResult(db, first.id, first.token, { platformId: 'juejin', status: 'published', articleUrl: 'https://example.com/one', agent: 'test', model: 'test' })
  assert.equal((await claimCatchupDay(db, now + 1000)).job.id, first.id)
  assert.equal((await claimCatchupDay(db, now + 86400000)).job.id, second.id)
  const history = await distributionHistory(db)
  assert.equal(history.backlog.find((job) => job.id === first.id).complete, false)
})

test('暂停的补发任务不被每日领取，启动后可重新领取', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-16T08:00:00+08:00')
  const raw = { title: 'Paused Catchup', url: 'https://2aran.com/articles/paused-catchup', contentKey: 'article:paused-catchup', markdown: '# P\\nBody', platformIds: ['juejin'] }
  const first = await createDistributionJob(db, raw, { catchupOrder: 1, now })
  const second = await createDistributionJob(db, { ...raw, title: 'Next Catchup', url: 'https://2aran.com/articles/next-catchup', contentKey: 'article:next-catchup', plannedAt: now }, { catchupOrder: 2, now })
  await pauseDistributionJob(db, first.id, now + 100)
  const claimed = await claimCatchupDay(db, now + 200)
  assert.equal(claimed.job.id, second.id, '暂停的第一篇被跳过')

  const db2 = await createD1()
  const only = await createDistributionJob(db2, raw, { catchupOrder: 1, now })
  await pauseDistributionJob(db2, only.id, now + 100)
  assert.equal((await claimCatchupDay(db2, now + 200)).job, null)
  assert.equal((await readCatchupDay(db2, await distributionHistory(db2), now + 300)).jobId, null)
  await resumeDistributionJob(db2, only.id, now + 400)
  const afterResume = await claimCatchupDay(db2, now + 500)
  assert.equal(afterResume.job.id, only.id)
})

test('catchup requires daily allocation and filters reviewing/published from retries', async () => {
  const db = await createD1()
  const raw = { title: 'Plan', url: 'https://2aran.com/articles/plan', contentKey: 'article:plan', markdown: '# Plan\nBody', platformIds: ['juejin', 'csdn'] }
  const plan = await createDistributionJob(db, raw, { catchupOrder: 1 })
  await assert.rejects(claimDistributionJob(db, plan.id, plan.token), /CATCHUP_DAY_NOT_CLAIMED/)
  await assert.rejects(createDistributionJob(db, raw), /CATCHUP_DAY_NOT_CLAIMED/)
  await claimCatchupDay(db, Date.now() + 100)
  await claimDistributionJob(db, plan.id, plan.token)
  await reportDistributionResult(db, plan.id, plan.token, { platformId: 'juejin', status: 'reviewing', articleUrl: 'https://example.com/review', agent: 'test', model: 'test' })
  const retry = await createDistributionJob(db, raw)
  assert.deepEqual(retry.platformIds, ['csdn'])
  const history = await distributionHistory(db)
  assert.equal(history.articleCount, 1)
  assert.equal(history.platforms.reviewing, 0)
  assert.equal(history.platforms.published, 1)
  assert.deepEqual(history.backlog[0].remaining, ['csdn'])
})

test('补发计划被独立批次覆盖后显示分发完成，审核结果不触发重投', async () => {
  const db = await createD1()
  const raw = {
    title: 'Claude Skills', url: 'https://2aran.com/articles/skills', contentKey: 'article:skills',
    markdown: '# Skills\nBody', platformIds: ['juejin', 'twitter', 'weibo', 'csdn', 'xiaohongshu', 'toutiao', '51cto'],
  }
  const plan = await createDistributionJob(db, raw, { catchupOrder: 1 })
  await claimCatchupDay(db, Date.now() + 100)
  const run = await createDistributionJob(db, raw, { duplicatePolicy: 'create_new' })
  const agent = { agent: 'T3', model: 'DeepSeek V4.1 Flash' }
  await claimDistributionJob(db, run.id, run.token)
  for (const platformId of raw.platformIds) {
    await reportDistributionResult(db, run.id, run.token, {
      ...agent, platformId, status: platformId === 'csdn' ? 'reviewing' : 'published',
      articleUrl: 'https://example.com/post/' + platformId, notes: platformId === 'juejin' ? '已收稿，审核未通过' : '已收稿',
    })
  }
  await reportDistributionRetro(db, run.id, run.token, { ...agent, summary: '七个平台已收稿', issues: [] })
  await finishDistributionJob(db, run.id, run.token)
  const { jobs: [job] } = await listDistributionJobs(db, { status: 'done' })
  assert.equal(job?.id, run.id)
  await createDistributionJob(db, { ...ARTICLE, contentKey: 'article:normal' })
  await createDistributionJob(db, { ...raw, contentKey: 'article:second', url: 'https://2aran.com/articles/second' }, { catchupOrder: 2 })
  const scoped = await listDistributionJobs(db, { catchupOnly: true, limit: 1 })
  assert.equal(scoped.total, 2)
  assert.equal(scoped.progressCounts.all, 2)
  assert.equal(scoped.jobs[0].id, run.id)
  assert.equal(scoped.jobs[0].results.length, 7)
  assert.equal((await listDistributionJobs(db, { catchupOnly: true, status: 'pending' })).total, 1)
  assert.ok(job.memberIds.includes(plan.id))
  assert.equal(job.passCount, 1)
  assert.equal(job.tokenExpiresAt, 0)
  assert.equal(distributionProgress(job).published, 7)
  assert.equal(job.results.find((r) => r.platformId === 'juejin').notes, '已收稿，审核未通过')
  assert.equal((await listDistributionJobs(db, { status: 'pending' })).total, 2)
  assert.equal((await distributionHistory(db)).backlog[0].complete, true)
  await assert.rejects(claimDistributionJob(db, plan.id, plan.token), /CATCHUP_ALREADY_COMPLETE/)
  await assert.rejects(reissueDistributionJobToken(db, plan.id), /JOB_NOT_ACTIVE/)
})

test('create 接受 ISO plannedAt，建单表单不再隐式落成 now', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-22T12:00:00+08:00')
  const plannedIso = '2026-12-23T06:30:00+08:00'
  const created = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'iso-plan', platformIds: ['juejin'], plannedAt: plannedIso },
    { invokedBy: 'grokbot_schedule', now },
  )
  assert.equal(created.plannedAt, Date.parse(plannedIso))
  assert.notEqual(created.plannedAt, now)
})

test('claim_pending 按 planned_at 到期顺序认领，跨建单者并记录 claimed_by', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-23T07:00:00+08:00')
  const early = Date.parse('2026-12-23T06:30:00+08:00')
  const mid = Date.parse('2026-12-23T06:45:00+08:00')
  const future = Date.parse('2026-12-24T06:30:00+08:00')
  const byBot = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'claim-a', platformIds: ['juejin'], plannedAt: mid },
    { invokedBy: 'grokbot_schedule', now: now - 86400000 },
  )
  const byT3 = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'claim-b', platformIds: ['csdn'], plannedAt: early },
    { invokedBy: 't3_schedule', now: now - 86400000 },
  )
  await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'claim-future', platformIds: ['juejin'], plannedAt: future },
    { invokedBy: 'grokbot_schedule', now },
  )
  const first = await claimPendingDistributionJob(db, { claimedBy: 't3_schedule', now })
  assert.equal(first.job.id, byT3.id)
  assert.equal(first.job.invokedBy, 't3_schedule')
  assert.equal(first.job.claimedBy, 't3_schedule')
  assert.ok(first.token)
  const row = db.sqlite.prepare('SELECT claimed_by, invoked_by FROM distribution_jobs WHERE id = ?').get(byT3.id)
  assert.equal(row.claimed_by, 't3_schedule')
  assert.equal(row.invoked_by, 't3_schedule')
  const second = await claimPendingDistributionJob(db, { claimedBy: 't3_schedule', now })
  assert.equal(second.job.id, byBot.id)
  assert.equal(second.job.invokedBy, 'grokbot_schedule')
  assert.equal(second.job.claimedBy, 't3_schedule')
  const none = await claimPendingDistributionJob(db, { claimedBy: 't3_schedule', now })
  assert.equal(none.job, null)
})

test('claim_pending 不认领补发计划行，claim_catchup 仍独立', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-20T08:00:00+08:00')
  const plan = await createDistributionJob(db, { ...ARTICLE, contentKey: 'catchup-only' }, { catchupOrder: 1, now })
  const pending = await claimPendingDistributionJob(db, { claimedBy: 't3_schedule', now })
  assert.equal(pending.job, null)
  const catchup = await claimCatchupDay(db, now)
  assert.equal(catchup.job.id, plan.id)
})

test('补发顺序可超过 10，import 省略 order 时自动追加', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-15T08:00:00+08:00')
  for (let order = 1; order <= 10; order += 1) {
    await createDistributionJob(
      db,
      { ...ARTICLE, contentKey: `catchup-${order}`, url: `https://2aran.com/articles/c-${order}` },
      { catchupOrder: order, now },
    )
  }
  assert.equal(await getNextCatchupOrder(db), 11)
  const eleventh = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'catchup-11', url: 'https://2aran.com/articles/c-11' },
    { catchupOrder: 11, now },
  )
  assert.equal(eleventh.plannedAt, now + 10 * 24 * 60 * 60 * 1000)
})

test('merge_pending_catchup 同篇多批并入补发只占一条 backlog', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-17T10:00:00+08:00')
  const batchA = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'merge-article', platformIds: ['juejin'], plannedAt: now },
    { invokedBy: 'grokbot_schedule', now },
  )
  const batchB = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'merge-article', platformIds: ['csdn'], plannedAt: now + 1000 },
    { invokedBy: 'grokbot_schedule', now, duplicatePolicy: 'create_new' },
  )
  for (let order = 1; order <= 10; order += 1) {
    await createDistributionJob(
      db,
      { ...ARTICLE, contentKey: `filled-${order}`, url: `https://2aran.com/articles/f-${order}` },
      { catchupOrder: order, now },
    )
  }
  const merged = await mergePendingJobsIntoCatchup(db, [batchA.id, batchB.id], {
    now: now + 2000,
    catchupBatchId: '00000000-0000-4000-a000-000000000001',
  })
  assert.equal(merged.merged.length, 2)
  assert.deepEqual(
    merged.merged.map((item) => [item.id, item.catchupOrder, item.anchor]),
    [[batchA.id, 11, true], [batchB.id, 11, false]],
  )
  const status = (id) => db.sqlite.prepare('SELECT status, catchup_order FROM distribution_jobs WHERE id = ?').get(id)
  assert.equal(status(batchA.id).status, 'pending')
  assert.equal(status(batchA.id).catchup_order, 11)
  assert.equal(status(batchB.id).status, 'pending')
  assert.equal(status(batchB.id).catchup_order, null)
  assert.equal((await claimPendingDistributionJob(db, { claimedBy: 't3_schedule', now: now + 999999 })).job, null)
  const { backlog } = await distributionHistory(db)
  assert.equal(backlog.filter((item) => item.order === 11).length, 1)
  assert.equal(backlog.find((item) => item.order === 11).id, batchA.id)
  const { jobs } = await listDistributionJobs(db)
  const record = jobs.find((job) => job.contentKey === 'merge-article')
  assert.equal(record.passes.length, 1)
  assert.equal(record.passes[0].id, batchA.id)
  assert.ok(!record.passes.some((pass) => pass.id === batchB.id), '同篇并入补发平台批不出现在普通领取批次')
})

test('merge_pending_catchup 多篇各一批各占一条补发顺序', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-17T10:00:00+08:00')
  const one = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'merge-one', platformIds: ['juejin'], plannedAt: now },
    { now },
  )
  const two = await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'merge-two', platformIds: ['csdn'], plannedAt: now + 1000 },
    { now },
  )
  const merged = await mergePendingJobsIntoCatchup(db, [one.id, two.id], { catchupBatchTitle: '测试并入批次' })
  assert.deepEqual(merged.merged.map((item) => item.catchupOrder), [1, 2])
  const { backlog } = await distributionHistory(db)
  assert.equal(backlog.length, 2)
})

test('claim_catchup 按最早未完结补发批次领取', async () => {
  const db = await createD1()
  const now = Date.parse('2026-12-20T08:00:00+08:00')
  const { createCatchupBatch } = await import('../lib/distribution/catchupBatches.js')
  const older = await createCatchupBatch(db, { title: '首批补发' }, now - 2000)
  const newer = await createCatchupBatch(db, { title: '次批补发' }, now - 1000)
  const oldJob = await createDistributionJob(db, { ...ARTICLE, contentKey: 'batch-old' }, { catchupOrder: 1, catchupBatchId: older.id, now })
  await createDistributionJob(
    db,
    { ...ARTICLE, contentKey: 'batch-new', url: 'https://2aran.com/articles/batch-new' },
    { catchupOrder: 1, catchupBatchId: newer.id, now },
  )
  const claimed = await claimCatchupDay(db, now)
  assert.equal(claimed.job.id, oldJob.id)
  assert.equal(claimed.batchId, older.id)
})
