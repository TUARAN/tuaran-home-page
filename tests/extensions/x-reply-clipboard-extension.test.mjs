import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const taxonomy = require('../../tools/x-reply-clipboard-extension/actionTaxonomy.js')
const loop = require('../../tools/x-reply-clipboard-extension/loop.js')
const mutual = require('../../tools/x-reply-clipboard-extension/mutual.js')
const poster = require('../../tools/x-reply-clipboard-extension/poster.js')
const articleDraft = require('../../tools/x-reply-clipboard-extension/articleDraft.js')
const postImage = require('../../tools/x-reply-clipboard-extension/postImage.js')
const context = require('../../tools/x-reply-clipboard-extension/context.js')
const background = require('../../tools/x-reply-clipboard-extension/background.js')
const autoLike = require('../../tools/x-reply-clipboard-extension/autoLike.js')
const receipt = require('../../tools/x-reply-clipboard-extension/receipt.js')
// The default model goes through the site proxy, which needs the community invite code.
globalThis.XrcCommunityReceipt = { ...receipt, async readSecret() { return 'test-secret' } }
const devUpdate = require('../../tools/x-reply-clipboard-extension/devUpdate.js')
const extensionDir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const contentSourceForHelpers = await readFile(new URL('content.js', extensionDir), 'utf8')
function contentSnippet(pattern, name) {
  const found = contentSourceForHelpers.match(pattern)?.[0]
  if (!found) throw new Error(`content.js snippet not found: ${name}`)
  return found
}
// Flow/today task lists are filtered per account market (zh vs en). The
// extracted helpers below are the real filters; the fixtures model a zh
// (non-English-market) account unless a test sets __xrcEnglishMarket.
const ACCOUNT_TASK_HELPERS = `
  function isEnglishMarketAccount() { return globalThis.__xrcEnglishMarket === true; }
  ${contentSnippet(/  const ZH_ONLY_POSTER_TASKS = Object\.freeze\(\[[^\]]*\]\);/, 'ZH_ONLY_POSTER_TASKS')}
  ${contentSnippet(/  function posterTasksForAccount\(entries\) \{[\s\S]*?\n  \}/, 'posterTasksForAccount')}
  ${contentSnippet(/  function flowTasksForAccount\(\) \{[\s\S]*?\n  \}/, 'flowTasksForAccount')}
  ${contentSnippet(/  function todayTasksForAccount\(\) \{[\s\S]*?\n  \}/, 'todayTasksForAccount')}
`
const USER_STATE_HELPERS = `${ACCOUNT_TASK_HELPERS}
  const USER_STATE_LABELS = Object.freeze({
    running: "运行中", waiting: "等待中", needs: "需处理", stopped: "已停止",
    starting: "启动中", stopping: "停止中"
  });
  function userStateLabelForTask(status) {
    if (status === "running") return USER_STATE_LABELS.running;
    if (status === "waiting" || status === "stopping") return USER_STATE_LABELS.waiting;
    if (status === "blocked" || status === "unknown") return USER_STATE_LABELS.needs;
    return USER_STATE_LABELS.stopped;
  }
  function isScheduleWaitReason(reason) {
    const text = String(reason || "").trim();
    if (!text || /已手动停止|未参与排班|站长后台已停止/u.test(text)) return false;
    return /等待下次排班|等待间隔|短轮已结束|本轮动作已完成|已转入单页签排班|更高优先级|安全轮换|等待下次运行|排队中|等待安排|夜间回关|等待精品|等待卡片|等待每周|点赞短轮/u.test(text);
  }
  function formatUserStateAction(stateLabel, actionLabel) { return \`\${stateLabel} · \${actionLabel}\`; }
  function formatFlowPrompt(nowLabel, nextLabel, actionLabel) {
    return [nowLabel, nextLabel, actionLabel].filter(Boolean).join(" · ");
  }
  function formatCountdown(milliseconds) {
    const totalSeconds = Math.max(0, Math.ceil((Number(milliseconds) || 0) / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const parts = [];
    if (hours > 0) parts.push(\`\${hours} 小时\`);
    if (minutes > 0 || hours > 0) parts.push(\`\${minutes} 分\`);
    parts.push(\`\${seconds} 秒\`);
    return parts.join(" ");
  }
  function soonestWaitMs() { return 0; }
  function scheduleWaitFlowModel({ confirming = false } = {}) {
    const waitMs = soonestWaitMs();
    const eta = waitMs > 0 ? \`约 \${formatCountdown(waitMs)}后继续\` : "";
    if (confirming) {
      return {
        label: "后台调度中",
        hint: "正在确认当前任务是否已启动，确认后开始执行。",
        status: "waiting", action: "", canStop: true,
        title: "后台正在调度，并确认页内任务是否已启动；确认后开始执行。需要全停时点右上角「暂停全部」。"
      };
    }
    return {
      label: "后台调度中",
      hint: eta ? \`等待下一项到期，\${eta}。\` : "等待下一项到期后自动切换。",
      status: "waiting", action: "", canStop: true,
      title: "后台正在调度；暂无到期任务，到期后会自动切换。需要全停时点右上角「暂停全部」。"
    };
  }
`

test('article drafts keep a source link and stay unpublished copy', () => {
  const draft = articleDraft.cleanArticle(JSON.stringify({
    title: '模型发布了一项新能力',
    body: '甲'.repeat(420),
    sourceUrl: 'https://example.com/story',
  }))
  assert.equal(draft.title, '模型发布了一项新能力')
  assert.equal(draft.sourceUrl, 'https://example.com/story')
  const text = articleDraft.articleBodyText('## 做法\n\n先核对标题。', draft.sourceUrl)
  assert.match(text, /做法/)
  assert.match(text, /来源：https:\/\/example.com\/story/)
  assert.equal(articleDraft.dailyCount({ day: articleDraft.dayKey(Date.parse('2026-10-30T12:00:00+08:00')), count: 3 }, Date.parse('2026-10-30T18:00:00+08:00')), 3)
  assert.equal(articleDraft.intervalMs('slow', () => 0), 50 * 60000)
  assert.equal(articleDraft.draftSavedStatus('已保存'), true)
  assert.equal(articleDraft.draftSavedStatus('保存中'), false)
  assert.throws(() => articleDraft.cleanArticle('{"title":"短","body":"太短","sourceUrl":"https://example.com"}'), /文章内容不完整/)
})

test('scheduled post formats favor compact text and keep blank lines', async () => {
  assert.deepEqual(poster.choosePostFormat(() => 0.79), { mediaMode: 'text', lengthMode: 'compact' })
  assert.equal(poster.choosePostFormat(() => 0.899).lengthMode, 'compact')
  assert.deepEqual(Array.from(postImage.CARD_VARIANTS), ['paper', 'editorial', 'highlight', 'gradient'])
  assert.equal(poster.withPostFormat({ mediaMode: 'image', imageStyle: 'text-card', cardVariant: 'highlight', lengthMode: 'regular', text: '已保存稿' }).mediaMode, 'text')
  assert.equal(poster.withPostFormat({ mediaMode: 'image', imageStyle: 'text-card', lengthMode: 'regular', text: '旧待发稿' }).mediaMode, 'text')
  assert.deepEqual(poster.choosePostFormat(() => 0.8), { mediaMode: 'text', lengthMode: 'compact' })
  assert.deepEqual(poster.choosePostFormat(() => 0.9), { mediaMode: 'text', lengthMode: 'regular' })
  assert.deepEqual(poster.choosePostFormat(() => 0.49, 0, 'premium'), { mediaMode: 'image', imageStyle: 'text-card', cardVariant: 'paper', lengthMode: 'regular' })
  assert.deepEqual(poster.choosePostFormat(() => 0.5, 0, 'premium'), { mediaMode: 'image', imageStyle: 'text-card', cardVariant: 'paper', lengthMode: 'regular' })
  assert.equal(poster.withPostFormat({ text: '第一段标题。\n\n后面一句。', mediaMode: 'text' }, 'premium').mediaMode, 'image')
  assert.equal(poster.withPostFormat({ text: '第一段标题。\n\n后面一句。', mediaMode: 'text' }, 'premium').imageStyle, 'text-card')
  assert.deepEqual(poster.choosePostFormat(() => 0.99, 1, 'x'), { mediaMode: 'image', imageStyle: 'text-card', cardVariant: 'editorial', lengthMode: 'regular' })
  assert.equal(poster.withPostFormat({ text: '第一行判断。\n\n后面一句。', mediaMode: 'text' }, 'x').mediaMode, 'image')
  assert.equal(poster.withPostFormat({ text: '第一行判断。\n\n后面一句。', mediaMode: 'text' }, 'x').imageStyle, 'text-card')
  assert.deepEqual(Array.from(poster.PREMIUM_SLOT_TIMES), ['08:00', '14:00', '20:00'])
  assert.equal(poster.PREMIUM_DAILY_LIMIT, 3)
  assert.deepEqual(poster.cardSlotTimes(1), ['12:00'])
  assert.deepEqual(poster.cardSlotTimes(10).length, 10)
  assert.equal(poster.normalizeCardDailyQuota(7), 3)
  assert.equal(poster.nextPremiumPostAt(Date.parse('2026-10-28T09:30:00+08:00'), 3), Date.parse('2026-10-28T14:00:00+08:00'))
  assert.equal(poster.nextPremiumPostAt(Date.parse('2026-10-28T13:00:00+08:00'), 1), Date.parse('2026-10-29T12:00:00+08:00'))
  assert.equal(postImage.cardHeadline('第一句说明新闻。\n\n第二句表态。'), '第一句说明新闻。')
  assert.equal(postImage.cardBody('第一句说明新闻。\n\n第二句表态。'), '第二句表态。')
  assert.equal(poster.formatCompactPost('具体事件发生了。\n自己的观点。\n一句短评。'), '具体事件发生了。\n\n自己的观点。\n\n一句短评。')
  const original = '这家店把常用商品价格又涨了一轮，附近不少老顾客开始换地方买，真没必要把熟客当成不会算账的人。'
  const compact = poster.formatCompactPost(original)
  assert.equal(compact, original)
  assert.equal(compact.split('\n\n').length, 1)
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  assert.match(source, /imageStyle === "text-card"/)
  assert.match(source, /await attachPostImage\(existing, item\)/)
  assert.match(source, /if \(state\.imageStatus === "配图预览未确认"\) return "image-unconfirmed"/)
  assert.match(source, /if \(composerHasMedia\(\)\) \{/)
  assert.match(source, /POST_KIND_PREMIUM/)
  assert.match(source, /nextPremiumPostAt/)
})

test('premium posting skips missed slots instead of publishing the daily quota in a burst', async () => {
  assert.equal(poster.shanghaiDateKey(Date.parse('2026-10-27T10:00:00+08:00')), '2026-10-27')
  assert.equal(poster.nextPremiumPostAt(Date.parse('2026-10-27T07:00:00+08:00'), 3), Date.parse('2026-10-27T08:00:00+08:00'))
  assert.equal(poster.nextPremiumPostAt(Date.parse('2026-10-27T08:00:00+08:00'), 3), Date.parse('2026-10-27T08:00:00+08:00'))
  assert.equal(poster.nextPremiumPostAt(Date.parse('2026-10-27T08:30:00+08:00'), 3), Date.parse('2026-10-27T14:00:00+08:00'))
  assert.equal(poster.nextPremiumPostAt(Date.parse('2026-10-27T18:00:00+08:00'), 3), Date.parse('2026-10-27T20:00:00+08:00'))
  assert.equal(poster.nextPremiumPostAt(Date.parse('2026-10-27T20:30:00+08:00'), 3), Date.parse('2026-10-28T08:00:00+08:00'))
  assert.equal(poster.nextPremiumPostAt(Date.parse('2026-10-27T20:00:00+08:00') + 1, 3), Date.parse('2026-10-28T08:00:00+08:00'))
  assert.equal(poster.nextPremiumPostAt(Date.parse('2026-10-27T12:30:00+08:00'), 1), Date.parse('2026-10-28T12:00:00+08:00'))
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  assert.match(source, /async function ensureSources\(\) \{[\s\S]*?if \(state\.postKind !== POST_KIND_PREMIUM\) state\.nextPostAt = 0;/)
  assert.match(source, /async function startNow\(\) \{[\s\S]*?state\.postKind === POST_KIND_PREMIUM/)
})

test('all text-card layouts render the headline and body into a PNG file', async () => {
  const draws = []
  const positions = []
  const canvas = {
    getContext: () => ({
      createLinearGradient: () => ({ addColorStop() {} }),
      fillRect() {}, beginPath() {}, roundRect() {}, rect() {}, arc() {}, fill() {},
      measureText: (value) => ({ width: value.length * 28 }),
      fillText: (value, _x, y) => { draws.push(value); positions.push(y) },
    }),
    toBlob: (done) => done({ size: 2000 }),
  }
  const sandbox = vm.createContext({
    document: { createElement: () => canvas },
    File: class { constructor(parts, name, options) { this.parts = parts; this.name = name; this.type = options.type } },
  })
  vm.runInContext(await readFile(new URL('postImage.js', extensionDir), 'utf8'), sandbox)
  for (const variant of postImage.CARD_VARIANTS) {
    draws.length = 0
    positions.length = 0
    const file = await sandbox.XInteractionPostImage.createPostCard('消息第一句。\n\n观点第二句。', '新闻话题', variant)
    assert.equal(file.type, 'image/png')
    assert.match(file.name, /^post-card-\d+\.png$/)
    assert.ok(draws.includes('新闻话题'))
    assert.ok(draws.includes('消息第一句。'))
    assert.ok(draws.includes('观点第二句。'))
    assert.ok(positions.every((y) => y >= 0 && y < 675))
    positions.length = 0
    await sandbox.XInteractionPostImage.createPostCard(`标题${'这是一条比较长的新闻描述'.repeat(8)}。\n\n正文${'这句话也很长'.repeat(20)}`, '新闻话题', variant)
    assert.ok(positions.every((y) => y >= 0 && y < 675))
  }
})

test('X theme cards draw exactly two centered lines', async () => {
  const drawn = []
  const canvas = {
    getContext: () => ({
      textAlign: 'left',
      createLinearGradient: () => ({ addColorStop() {} }),
      fillRect() {}, beginPath() {}, roundRect() {}, rect() {}, arc() {}, fill() {},
      measureText: (value) => ({ width: Array.from(String(value)).length * 40 }),
      fillText(value, x) { drawn.push({ value, x, align: this.textAlign }) },
    }),
    toBlob: (done) => done({ size: 2000 }),
  }
  const sandbox = vm.createContext({
    document: { createElement: () => canvas },
    File: class { constructor(parts, name, options) { this.parts = parts; this.name = name; this.type = options.type } },
  })
  vm.runInContext(await readFile(new URL('postImage.js', extensionDir), 'utf8'), sandbox)
  await sandbox.XInteractionPostImage.createPostCard('第一行判断。\n\n第二行看法。', '星链', 'paper', { align: 'center' })
  const lines = drawn.filter((item) => item.value === '第一行判断。' || item.value === '第二行看法。')
  assert.equal(lines.length, 2)
  assert.ok(lines.every((item) => item.align === 'center' && item.x === 600))
})

test('automation retries wait 10, 20, 30 minutes and keep increasing', () => {
  assert.deepEqual([1, 2, 3, 4].map(loop.automationCooldownMs), [600000, 1200000, 1800000, 2400000])
  assert.deepEqual([1, 2, 3, 4, 5].map(loop.replyRiskCooldownMs), [1, 2, 4, 8, 8].map((hours) => hours * 3600000))
})

test('follow and post tasks stay active while their automation cooldown grows', async () => {
  for (const filename of ['mutual.js', 'poster.js']) {
    const source = await readFile(new URL(filename, extensionDir), 'utf8')
    const helper = source.match(/  function coolDownForRisk\(\) \{[\s\S]*?\n  \}/)?.[0]
    assert.ok(helper)
    const state = { running: true, stopping: false, mode: 'unfollow', riskCooldownUntil: 0, riskRetries: 0, cooldownUntil: 0, nextPostAt: 0 }
    const sandbox = vm.createContext({
      state, root: { XReplyClipboardLoop: loop }, Date: { now: () => 1000 },
      sessionStorage: { setItem() {} }, emit() {}, reportMutualAction() {}, formatClock: () => '10:00', savePublishList() {},
    })
    vm.runInContext(`${helper}\nglobalThis.cool = coolDownForRisk`, sandbox)
    assert.equal(sandbox.cool(), true)
    assert.equal(state.running, true)
    assert.equal(state.riskCooldownUntil, 601000)
    assert.equal(sandbox.cool(), false)
    state.riskCooldownUntil = 0
    assert.equal(sandbox.cool(), true)
    assert.equal(state.riskCooldownUntil, 1201000)
  }
})

test('follow risk retry count restores from extension storage after its tab closes', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const reset = source.match(/  async function reset\(mode, onUpdate\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(reset)
  const now = Date.now()
  const state = { seenHandles: new Set(), skippedHandles: new Set(), acknowledgedRateLimits: new Set() }
  const context = vm.createContext({
    state,
    Date: { now: () => now },
    followStorage: () => ({ async get() { return { 'xrcMutualRisk:unfollow': { until: now + 1200000, retries: 2, updatedAt: now } } } }),
    sessionStorage: { getItem() { return null } },
  })
  vm.runInContext(`${reset}\nglobalThis.restoreRisk = reset`, context)
  await context.restoreRisk('unfollow', () => {})
  assert.equal(state.riskRetries, 2)
  assert.equal(state.riskCooldownUntil, now + 1200000)
})

test('removed frequency settings stay out of the settings hub', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const hub = source.slice(source.indexOf('<section class="xrc-hub"'), source.indexOf('<section class="xrc-hub"') + 6500)
  assert.ok(hub.includes('设置中心'))
  assert.doesNotMatch(hub, /xrc-speed-section xrc-pace-row/)
  assert.doesNotMatch(hub, /data-xrc-post-pace-label/)
})

test('task window hints distinguish opening, jumping, and current window', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const hintDefinition = source.match(/  function taskTabHint\(mode\) \{[\s\S]*?\n  \}/)?.[0]
  const deskDefinition = source.match(/  function scheduleDashboardActive\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(hintDefinition)
  assert.ok(deskDefinition)
  const context = vm.createContext({
    TASK_MODE_LABELS: { timeline: '评论帖子', notifications: '回复评论', 'likes-posts': '点赞帖子' },
    openTaskTabs: {},
    taskSchedule: { enabled: false },
    pluginRuntime: { tasks: [] },
    currentTaskKey: () => 'timeline',
    flowTaskOverview: () => ({ tasks: [] }),
  })
  vm.runInContext(`${deskDefinition}\n${hintDefinition}\nglobalThis.hint = taskTabHint`, context)
  assert.equal(context.hint('notifications'), '尚未启动，点击打开回复评论页面')
  context.openTaskTabs = { notifications: 42 }
  assert.equal(context.hint('notifications'), '可以跳转到已打开的回复评论页面')
  assert.equal(context.hint('timeline'), '当前评论帖子页面')
  context.taskSchedule.enabled = true
  assert.equal(context.hint('notifications'), '查看回复评论详情，不改变排班或执行页签')
  assert.match(source, /button\.title = taskTabHint\(button\.dataset\.xrcReplyTab\)/)
  assert.match(source, /button\.title = taskTabHint\(`likes-\$\{button\.dataset\.xrcLikeTab\}`\)/)
})

test('comment home opens /home when X root has no loaded timeline', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  async function openTaskTab\(mode\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const navigations = []
  const state = { status: '' }
  const context = vm.createContext({
    state,
    validTaskKey: (mode) => mode,
    TASK_MODE_LABELS: { timeline: '评论首页' },
    currentTaskKey: () => 'timeline',
    document: { querySelector: () => null },
    sessionStorage: { removeItem: () => {} },
    window: { location: { pathname: '/', assign: (url) => navigations.push(url) } },
    renderPanel: () => {},
  })
  vm.runInContext(`${definition}\nglobalThis.openTask = openTaskTab`, context)
  await context.openTask('timeline')
  assert.deepEqual(navigations, ['/home'])
  assert.match(state.status, /正在打开 \/home/)
  assert.match(source, /xrcTimelineHomeRecovery[\s\S]*window\.location\.replace\("\/home\?xrcAssistant=timeline&xrcStart=1"\)/)
  assert.match(source, /X 首页仍未加载，已停止自动刷新/)
})

test('task window state drops closed tabs before showing jump hints', async () => {
  const previousChrome = globalThis.chrome
  let saved = { timeline: 12, notifications: 42 }
  globalThis.chrome = {
    storage: { session: {
      async get() { return { xrcTaskTabs: saved } },
      async set(value) { saved = value.xrcTaskTabs },
    } },
    tabs: { async get(tabId) {
      if (tabId === 42) throw new Error('No tab')
      return { id: tabId }
    } },
  }
  try {
    const result = await background.getOpenTaskTabs()
    assert.deepEqual(result.tabs, { timeline: 12 })
    assert.deepEqual(saved, { timeline: 12 })
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('the only remaining X tab becomes the schedule tab', async () => {
  const previousChrome = globalThis.chrome
  const local = {
    xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: '', workTabId: 99, items: {} },
    xrcPluginRuntime: { tasks: {}, flow: {} },
  }
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) { return { [key]: local[key] } },
        async set(value) { Object.assign(local, value) },
      },
      session: { async get() { return { xrcTaskTabs: {} } }, async set() {} },
    },
    tabs: {
      async get(id) { if (id === 99) throw new Error('No tab'); return { id } },
      async query() { return [{ id: 7, url: 'https://x.com/home' }] },
    },
  }
  try {
    const only = await background.taskTabRole({ tab: { id: 7 } })
    assert.equal(only.owned, true)
    assert.equal(only.ownerTabId, 7)
    assert.equal(local.xrcTaskSchedule.workTabId, 7)
    globalThis.chrome.tabs.query = async () => [{ id: 7, url: 'https://x.com/home' }, { id: 8, url: 'https://x.com/explore' }]
    local.xrcTaskSchedule.workTabId = 0
    const oneOfMany = await background.taskTabRole({ tab: { id: 7 } })
    assert.equal(oneOfMany.owned, false)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a manually opened X tab stays a spectator while the registered tab owns the schedule', async () => {
  const previousChrome = globalThis.chrome
  const local = {
    xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 12, items: {} },
    xrcPluginRuntime: { tasks: { timeline: { tabId: 12, phase: 'running' } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { timeline: 12 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: { async get(id) { return { id, url: 'https://x.com/home' } } },
  }
  try {
    const spectator = await background.taskTabRole({ tab: { id: 34 } })
    assert.equal(spectator.owned, false)
    assert.equal(spectator.ownerTabId, 12)
    assert.equal(spectator.ownerMode, 'timeline')
    assert.equal(spectator.ownerActive, true)
    const worker = await background.taskTabRole({ tab: { id: 12 } })
    assert.equal(worker.owned, true)
    local.xrcTaskSchedule.enabled = false
    session.xrcTaskTabs.notifications = 41
    const pluginOpened = await background.taskTabRole({ tab: { id: 41 } })
    assert.equal(pluginOpened.owned, true)
  } finally {
    globalThis.chrome = previousChrome
  }
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function shouldResumeInTab\(role, pendingLaunch\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const context = vm.createContext({})
  vm.runInContext(`${definition}\nglobalThis.shouldResume = shouldResumeInTab`, context)
  assert.equal(context.shouldResume({ owned: false }, null), false)
  assert.equal(context.shouldResume({ owned: true }, null), true)
  assert.equal(context.shouldResume({ owned: false }, { mode: 'timeline', start: true }), true)
  const claim = source.match(/  async function keepSpectatorOnOwner\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(claim)
  const guard = vm.createContext({
    spectatorTab: true, tabRole: { ownerTabId: 12, tabId: 34 }, state: { status: '' },
    loadTabRole: async () => {}, renderPanel: () => {},
  })
  vm.runInContext(`${claim}\nglobalThis.guardStart = keepSpectatorOnOwner`, guard)
  assert.equal(await guard.guardStart(), false)
  assert.equal(guard.spectatorTab, false)
  assert.doesNotMatch(guard.state.status, /另一个页签/)
  guard.spectatorTab = true
  guard.tabRole.ownerTabId = 0
  assert.equal(await guard.guardStart(), false)
  assert.equal(guard.spectatorTab, false)
  assert.match(source, /if \(!spectatorTab && saved\.running && !launchedStart\)/)
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  assert.match(backgroundSource, /if \(!probe\?\.ok \|\| !probe\.scheduleEnabled\) continue/)
  assert.match(backgroundSource, /return waiting\[0\] \|\| null;/)
  assert.match(backgroundSource, /manualStartTabId/)
  assert.match(backgroundSource, /preferSenderTab/)
})

test('local extension update waits for idle tasks, then reloads registered X tabs once', async () => {
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  const contentSource = await readFile(new URL('content.js', extensionDir), 'utf8')
  assert.match(backgroundSource, /importScripts\("workbenchBridge\.js", "interactionAgentPool\.js", "kolMarketSources\.js", "marketProfile\.js", "leaderboard\.js", "kolRoster\.js"/)
  assert.match(backgroundSource, /XrcLocalDevUpdate\?\.install\?\.\(\);/)
  assert.match(backgroundSource, /whenIdle: async \(\) => \{[\s\S]{0,440}applyLocalDevUpdate\(\)/)
  assert.match(contentSource, /data-xrc-dev-update/)
  assert.match(contentSource, /data-xrc-dev-update-now/)
  assert.match(contentSource, /xrc-dev-update-apply/)
  assert.match(backgroundSource, /xrc-dev-update-apply/)
  const values = {}
  const reloadedTabs = []
  const badges = []
  let installed = '3.29.3'
  let extensionReloads = 0
  let busy = true
  const chromeApi = {
    runtime: {
      getManifest: () => ({ version: installed }),
      getURL: (path) => `chrome-extension://test/${path}`,
      reload: () => { extensionReloads += 1 },
    },
    storage: { local: {
      async get(key) { return { [key]: values[key] } },
      async set(value) { Object.assign(values, value) },
      async remove(key) { delete values[key] },
    } },
    action: { async setBadgeText(value) { badges.push(value.text) }, async setBadgeBackgroundColor() {} },
    tabs: {
      async get(id) { return { id, url: id === 7 ? 'https://x.com/home' : 'https://example.com/' } },
      async reload(id) { reloadedTabs.push(id) },
    },
  }
  const args = {
    chromeApi,
    fetchApi: async () => ({ ok: true, json: async () => ({ version: '3.30.0' }) }),
    readRuntime: async () => ({ tasks: busy ? { timeline: { tabId: 7 } } : {}, flow: { phase: busy ? 'running' : 'idle' } }),
    taskTabs: async () => ({ tabs: { timeline: 7, poster: 8 } }),
    reload: () => { extensionReloads += 1 },
  }
  assert.equal(devUpdate.compareVersions('3.30.0', '3.29.3'), 1)
  assert.equal((await devUpdate.check({ ...args, now: 1000 })).phase, 'available')
  assert.equal((await devUpdate.check({ ...args, now: 62000 })).phase, 'waiting')
  assert.equal(extensionReloads, 0)
  busy = false
  assert.equal((await devUpdate.check({ ...args, now: 63000 })).phase, 'applying')
  assert.equal(extensionReloads, 1)
  installed = '3.30.0'
  assert.equal(await devUpdate.finishReload(chromeApi, 64000), true)
  assert.deepEqual(reloadedTabs, [7])
  assert.equal(values[devUpdate.RELOAD_KEY], undefined)
  assert.equal(values[devUpdate.STATUS_KEY].phase, 'updated')
  assert.ok(badges.includes('NEW'))
  assert.equal(badges.at(-1), '')
})

test('failed local extension reload does not repeatedly restart Chrome tasks', async () => {
  const values = { [devUpdate.RELOAD_KEY]: { version: '3.30.0', at: 1000, tabs: [7] } }
  let reloads = 0
  const chromeApi = {
    runtime: { getManifest: () => ({ version: '3.29.3' }), getURL: (path) => `chrome-extension://test/${path}` },
    storage: { local: {
      async get(key) { return { [key]: values[key] } },
      async set(value) { Object.assign(values, value) },
      async remove(key) { delete values[key] },
    } },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
  }
  assert.equal(await devUpdate.finishReload(chromeApi, 2000), false)
  assert.equal(values[devUpdate.STATUS_KEY].phase, 'failed')
  const result = await devUpdate.check({
    chromeApi, now: 3000,
    fetchApi: async () => ({ ok: true, json: async () => ({ version: '3.30.0' }) }),
    readRuntime: async () => ({ tasks: {} }), taskTabs: async () => ({ tabs: {} }),
    reload: () => { reloads += 1 },
  })
  assert.equal(result.phase, 'failed')
  assert.equal(reloads, 0)
})

test('a failed version switch still attempts to restore tasks that were stopped for the update', async () => {
  const values = { [devUpdate.RELOAD_KEY]: { version: '3.32.6', at: 1000, tabs: [7], resumeModes: { 7: 'timeline' } } }
  const resumes = {}
  const reloaded = []
  const chromeApi = {
    runtime: { getManifest: () => ({ version: '3.32.5' }) },
    storage: {
      local: { async get(key) { return { [key]: values[key] } }, async set(value) { Object.assign(values, value) }, async remove(key) { delete values[key] } },
      session: { async set(value) { Object.assign(resumes, value) } },
    },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
    tabs: { async get(id) { return { id, url: 'https://x.com/home' } }, async reload(id) { reloaded.push(id) } },
  }
  assert.equal(await devUpdate.finishReload(chromeApi, 2000), false)
  assert.deepEqual(reloaded, [7])
  assert.equal(resumes['xrcPendingTab:7'].start, true)
  assert.match(values[devUpdate.STATUS_KEY].error, /已尝试恢复原任务/)
})

test('manual local update waits for active tasks instead of interrupting them', async () => {
  const values = {}
  let reloads = 0
  const chromeApi = {
    runtime: { getManifest: () => ({ version: '3.31.0' }), getURL: (path) => `chrome-extension://test/${path}` },
    storage: { local: {
      async get(key) { return { [key]: values[key] } },
      async set(value) { Object.assign(values, value) },
      async remove(key) { delete values[key] },
    } },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
  }
  const result = await devUpdate.applyNow({
    chromeApi,
    fetchApi: async () => ({ ok: true, json: async () => ({ version: '3.32.0' }) }),
    readRuntime: async () => ({ tasks: { timeline: { tabId: 7, phase: 'running' }, 'likes-posts': { tabId: 8, phase: 'paused' } }, flow: { phase: 'running' } }),
    taskTabs: async () => ({ tabs: { timeline: 7, notifications: 8 } }),
    now: () => 1000,
    reload: () => { reloads += 1 },
  })
  assert.equal(result.ok, true)
  assert.equal(result.phase, 'waiting')
  assert.equal(reloads, 0)
  assert.equal(values[devUpdate.RELOAD_KEY], undefined)
  assert.equal(values[devUpdate.STATUS_KEY].phase, 'waiting')
  assert.equal((await devUpdate.check({
    chromeApi, now: 62000,
    fetchApi: async () => ({ ok: true, json: async () => ({ version: '3.32.0' }) }),
    readRuntime: async () => ({ tasks: {}, flow: { phase: 'idle' } }),
    taskTabs: async () => ({ tabs: { timeline: 7, notifications: 8 } }),
    reload: () => { reloads += 1 },
  })).phase, 'applying')
  assert.equal(reloads, 1)
})

test('manual update stops active tasks, reloads the extension, and restores only previously active modes', async () => {
  const values = {}
  const resumes = {}
  const reloaded = []
  const navigated = []
  let active = true
  let stops = 0
  let reloads = 0
  let installed = '3.32.5'
  const chromeApi = {
    runtime: { getManifest: () => ({ version: installed }), getURL: (path) => `chrome-extension://test/${path}` },
    storage: {
      local: {
        async get(key) { return { [key]: values[key] } },
        async set(value) { Object.assign(values, value) },
        async remove(key) { delete values[key] },
      },
      session: { async set(value) { Object.assign(resumes, value) } },
    },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
    tabs: {
      async get(id) { return { id, url: id === 8 ? 'https://x.com/notifications' : 'https://x.com/home' } },
      async reload(id) { reloaded.push(id) },
      async update(id, options) { navigated.push([id, options.url]) },
    },
  }
  const result = await devUpdate.applyNow({
    chromeApi, force: true,
    fetchApi: async () => ({ ok: true, json: async () => ({ version: '3.32.6' }) }),
    readRuntime: async () => ({ tasks: active ? { timeline: { tabId: 7, phase: 'running' }, 'likes-posts': { tabId: 8, phase: 'paused' } } : {}, flow: { phase: active ? 'running' : 'paused' } }),
    taskTabs: async () => ({ tabs: { timeline: 7, 'likes-posts': 8, poster: 9 } }),
    stopTasks: async () => { stops += 1; active = false; values.xrcPluginRuntime = { startedAt: null, tasks: {}, flow: { phase: 'paused' } }; return { ok: true } },
    now: () => 1000,
    reload: () => { reloads += 1 },
  })
  assert.equal(result.phase, 'applying')
  assert.equal(stops, 1)
  assert.equal(reloads, 1)
  assert.deepEqual(values[devUpdate.RELOAD_KEY].resumeModes, { 7: 'timeline', 8: 'likes-posts' })
  assert.deepEqual(values[devUpdate.RELOAD_KEY].tabs, [7, 8, 9])
  installed = '3.32.6'
  assert.equal(await devUpdate.finishReload(chromeApi, 2000), true)
  assert.equal(values.xrcPluginRuntime.flow.phase, 'idle')
  assert.deepEqual(reloaded, [7, 9])
  assert.deepEqual(navigated, [[8, 'https://x.com/home']])
  assert.equal(resumes['xrcPendingTab:7'].start, true)
  assert.equal(resumes['xrcPendingTab:8'].start, true)
  assert.equal(resumes['xrcPendingTab:9'], undefined)
})

test('manual update restores stopped tasks if it cannot prepare the new version', async () => {
  const values = {}
  const resumes = {}
  const reloaded = []
  let active = true
  const chromeApi = {
    runtime: { getManifest: () => ({ version: '3.32.5' }), getURL: (path) => `chrome-extension://test/${path}` },
    storage: {
      local: { async get(key) { return { [key]: values[key] } }, async set(value) { Object.assign(values, value) }, async remove(key) { delete values[key] } },
      session: { async set(value) { Object.assign(resumes, value) } },
    },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
    tabs: { async get(id) { return { id, url: 'https://x.com/home' } }, async reload(id) { reloaded.push(id) } },
  }
  const result = await devUpdate.applyNow({
    chromeApi, force: true,
    fetchApi: async () => ({ ok: true, json: async () => ({ version: '3.32.6' }) }),
    readRuntime: async () => ({ tasks: active ? { timeline: { tabId: 7, phase: 'running' } } : {}, flow: { phase: active ? 'running' : 'paused' } }),
    stopTasks: async () => { active = false; return { ok: true } },
    taskTabs: async () => { throw new Error('任务窗口读取失败') },
    now: () => 1000,
  })
  assert.equal(result.ok, false)
  assert.deepEqual(reloaded, [7])
  assert.equal(resumes['xrcPendingTab:7'].start, true)
  assert.match(result.error, /已尝试恢复原任务/)
})

test('version check marks the installed local version as latest', async () => {
  const values = {}
  const chromeApi = {
    runtime: { getManifest: () => ({ version: '3.32.6' }), getURL: (path) => `chrome-extension://test/${path}` },
    storage: { local: { async get(key) { return { [key]: values[key] } }, async set(value) { Object.assign(values, value) } } },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
  }
  const result = await devUpdate.check({
    chromeApi, now: 1000,
    fetchApi: async () => ({ ok: true, json: async () => ({ version: '3.32.6' }) }),
  })
  assert.equal(result, null)
  assert.deepEqual(values[devUpdate.STATUS_KEY], { version: '3.32.6', phase: 'latest', at: 1000 })
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  assert.match(source, /data-xrc-version-badge data-state="checking"/)
  assert.match(source, /badge\.textContent = newer \? "有新版本"[^\n]*"最新版"/)
  assert.match(source, /button\.hidden = phase === "updated" \|\| phase === "latest"/)
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  assert.match(backgroundSource, /stopTasks: pauseAllTasks,[\s\S]*?force: true/)
})

test('manual local update leaves tasks running when no newer version exists', async () => {
  let stops = 0
  const chromeApi = {
    runtime: { getManifest: () => ({ version: '3.32.0' }), getURL: (path) => `chrome-extension://test/${path}` },
    storage: { local: { async get() { return {} }, async set() {} } },
  }
  const result = await devUpdate.applyNow({
    chromeApi, fetchApi: async () => ({ ok: true, json: async () => ({ version: '3.32.0' }) }),
    readRuntime: async () => ({}), taskTabs: async () => ({}), stopTasks: async () => { stops += 1 },
  })
  assert.equal(result.ok, false)
  assert.equal(stops, 0)
  assert.match(result.error, /没有比当前扩展更新的版本/)
})

test('manual local update reloads immediately when all tasks are idle', async () => {
  const values = {}
  let reloads = 0
  const chromeApi = {
    runtime: { getManifest: () => ({ version: '3.32.0' }), getURL: (path) => `chrome-extension://test/${path}` },
    storage: { local: {
      async get(key) { return { [key]: values[key] } },
      async set(value) { Object.assign(values, value) },
      async remove(key) { delete values[key] },
    } },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
  }
  const result = await devUpdate.applyNow({
    chromeApi, fetchApi: async () => ({ ok: true, json: async () => ({ version: '3.32.1' }) }),
    readRuntime: async () => ({ tasks: {}, flow: { phase: 'idle' } }),
    taskTabs: async () => ({ tabs: { timeline: 7 } }),
    now: () => 1000, reload: () => { reloads += 1 },
  })
  assert.equal(result.phase, 'applying')
  assert.equal(reloads, 1)
  assert.deepEqual(values[devUpdate.RELOAD_KEY], { version: '3.32.1', at: 1000, tabs: [7], resumeModes: {}, resumeSchedule: false })
})

test('manual local update restores the single-tab schedule after reloading', async () => {
  const values = { xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 7, items: {} } }
  let runtime = { tasks: { timeline: { tabId: 7, phase: 'running' } }, flow: { phase: 'running' } }
  const reloaded = []
  const chromeApi = {
    runtime: { getManifest: () => ({ version: '4.0.0' }), getURL: (path) => `chrome-extension://test/${path}` },
    storage: {
      local: { async get(key) { return { [key]: values[key] } }, async set(value) { Object.assign(values, value) }, async remove(key) { delete values[key] } },
      session: { async set() {} },
    },
    tabs: { async get(id) { return { id, url: 'https://x.com/home' } }, async reload(id) { reloaded.push(id) } },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
  }
  const result = await devUpdate.applyNow({
    chromeApi, fetchApi: async () => ({ ok: true, json: async () => ({ version: '4.0.1' }) }),
    readRuntime: async () => runtime, taskTabs: async () => ({ tabs: { timeline: 7 } }),
    stopTasks: async () => { values.xrcTaskSchedule.enabled = false; runtime = { tasks: {}, flow: { phase: 'paused' } }; return { ok: true } },
    force: true, now: () => 1000, reload: () => {},
  })
  assert.equal(result.phase, 'applying')
  assert.equal(values[devUpdate.RELOAD_KEY].resumeSchedule, true)
  assert.deepEqual(values[devUpdate.RELOAD_KEY].resumeModes, {})
  chromeApi.runtime.getManifest = () => ({ version: '4.0.1' })
  assert.equal(await devUpdate.finishReload(chromeApi, 1500), true)
  assert.equal(values.xrcTaskSchedule.enabled, true)
  assert.deepEqual(reloaded, [7])
})

test('local update refreshes task tabs with resume intents without pausing them', async () => {
  const values = { [devUpdate.RELOAD_KEY]: { version: '3.32.1', at: 1000, tabs: [7, 8], resumeModes: { 7: 'timeline', 8: 'likes-posts' } } }
  const resumes = {}
  const reloaded = []
  const navigated = []
  const chromeApi = {
    runtime: { getManifest: () => ({ version: '3.32.1' }), getURL: (path) => `chrome-extension://test/${path}` },
    storage: { local: {
      async get(key) { return { [key]: values[key] } },
      async set(value) { Object.assign(values, value) },
      async remove(key) { delete values[key] },
    }, session: { async set(value) { Object.assign(resumes, value) } } },
    action: { async setBadgeText() {}, async setBadgeBackgroundColor() {} },
    tabs: {
      async get(id) { return { id, url: id === 7 ? 'https://x.com/home' : 'https://x.com/notifications' } },
      async reload(id) { reloaded.push(id) },
      async update(id, options) { navigated.push([id, options.url]) },
    },
  }
  assert.equal(await devUpdate.finishReload(chromeApi, 2000), true)
  assert.deepEqual(reloaded, [7])
  assert.deepEqual(navigated, [[8, 'https://x.com/home']])
  assert.deepEqual(resumes['xrcPendingTab:7'], { mode: 'timeline', path: '/home', start: true, at: 2000 })
  assert.deepEqual(resumes['xrcPendingTab:8'], { mode: 'likes-posts', path: '/home', start: true, at: 2000 })
  assert.equal(values[devUpdate.RELOAD_KEY], undefined)
  assert.equal(values[devUpdate.STATUS_KEY].phase, 'updated')
})

test('task close only removes the registered window shown by the arrow', async () => {
  const previousChrome = globalThis.chrome
  let tabs = { timeline: 11, notifications: 22, 'likes-posts': 33 }
  let runtime = { startedAt: 1, tasks: { timeline: { tabId: 11 }, notifications: { tabId: 22 } }, flow: { phase: 'running' } }
  let schedule = { enabled: false, items: {} }
  const removed = []
  globalThis.chrome = {
    storage: {
      session: {
        async get() { return { xrcTaskTabs: tabs } },
        async set(value) { tabs = value.xrcTaskTabs },
      },
      local: {
        async get() { return { xrcPluginRuntime: runtime, xrcTaskSchedule: schedule } },
        async set(value) {
          if (value.xrcPluginRuntime) runtime = value.xrcPluginRuntime
          if (value.xrcTaskSchedule) schedule = value.xrcTaskSchedule
        },
      },
    },
    tabs: {
      async remove(tabId) { removed.push(tabId) },
    },
  }
  try {
    await assert.rejects(background.closeTaskTab('notifications', 99, { tab: { id: 11 } }), /任务窗口已变化/)
    await assert.rejects(background.closeTaskTab('timeline', 11, { tab: { id: 11 } }), /不能从当前任务窗口关闭自己/)
    assert.deepEqual(removed, [])
    const result = await background.closeTaskTab('notifications', 22, { tab: { id: 11 } })
    assert.equal(result.closed, true)
    assert.deepEqual(removed, [22])
    assert.deepEqual(tabs, { timeline: 11, 'likes-posts': 33 })
    assert.equal(runtime.tasks.notifications, undefined)
    assert.deepEqual(runtime.tasks.timeline, { tabId: 11 })
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('each concrete task tab owns its own jump and close control', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  for (const [attribute, mode] of [
    ['reply', 'timeline'], ['reply', 'notifications'],
    ['like', 'posts'], ['like', 'replies'],
    ['mutual', 'unfollow'], ['mutual', 'followBack'],
  ]) {
    assert.match(source, new RegExp(`<div class="xrc-subtask-slot"><button[^>]*data-xrc-${attribute}-tab="${mode}"[^>]*>[\\s\\S]*?<\\/button><button class="xrc-task-tab-close"[^>]*data-xrc-task-close`))
  }
  assert.doesNotMatch(source, /data-xrc-task-close="(reply|likes|mutual|poster)"/)
  assert.match(source, /close\.dataset\.xrcTargetMode = openedElsewhere \? mode : ""/)
  assert.match(source, /close\.dataset\.xrcTargetTabId = openedElsewhere \? String\(tabId\) : ""/)
  assert.match(css, /\.xrc-subtask-slot\.is-open button\[role="tab"\]::after \{[\s\S]*?content: "↗"/)
  assert.match(css, /\.xrc-subtask-slot\.is-open:hover \.xrc-task-tab-close/)
  assert.doesNotMatch(source, /xrc-open-mark|xrc-close-mark/)
})

test('settings hub page toggles as a dedicated overlay instead of a fold-down header menu', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  const definition = source.match(/  function syncHubPage\(panel\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const hub = { hidden: true }
  const toggle = { attributes: {}, setAttribute(name, value) { this.attributes[name] = value } }
  const panel = { querySelector(selector) { return {
    '[data-xrc-hub]': hub,
    '[data-xrc-hub-open]': toggle,
  }[selector] } }
  const context = vm.createContext({ hubOpen: true })
  vm.runInContext(`${definition}\nglobalThis.sync = syncHubPage`, context)
  context.sync(panel)
  assert.equal(hub.hidden, false)
  assert.equal(toggle.attributes['aria-expanded'], 'true')
  context.hubOpen = false
  context.sync(panel)
  assert.equal(hub.hidden, true)
  assert.equal(toggle.attributes['aria-expanded'], 'false')
  assert.match(source, /data-xrc-hub hidden aria-label="设置中心"/)
  assert.match(source, /data-xrc-hub-open[^>]*aria-label="设置中心"/)
  assert.doesNotMatch(source, /data-xrc-header-menu|data-xrc-actions-toggle/)
  assert.match(css, /\.xrc-hub \.xrc-menu-grid/)
  assert.doesNotMatch(css, /xrc-header-menu|xrc-actions-toggle/)
})

test('flow overview distinguishes executing, waiting, missing, and stale tasks', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const context = vm.createContext({
    FLOW_TASKS: [['timeline', '评论帖子'], ['notifications', '回复评论'], ['mutual-unfollow', '清理未回关'], ['mutual-followBack', '回关粉丝'], ['poster', '纯文字帖'], ['poster-premium', '精品发帖'], ['likes-posts', '点赞帖子'], ['likes-replies', '点赞评论']],
    FLOW_STALE_MS: 90000,
    taskSchedule: { enabled: false, items: {} },
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${definition}\nglobalThis.overview = flowTaskOverview`, context)
  const now = Date.now()
  const result = context.overview({ tasks: {
    timeline: { phase: 'running', updatedAt: now - 1000 },
    notifications: { phase: 'paused', updatedAt: now - 1000 },
    'mutual-unfollow': { phase: 'running', updatedAt: now - 91000 },
    poster: { phase: 'running', updatedAt: now - 1000 },
  } }, now)
  assert.deepEqual(JSON.parse(JSON.stringify(result.counts)), { running: 2, waiting: 1, missing: 4, stopping: 0, unknown: 1, blocked: 0 })
  assert.equal(result.text, '4 项已排班（2 项运行中，1 项等待中，1 项需处理） · 4 项未排班')
  assert.equal(result.scheduledCount, 4)
  assert.equal(result.unscheduledCount, 4)
  assert.equal(result.scheduledRunning, 2)
  assert.equal(result.scheduledWaiting, 1)
  assert.equal(result.scheduledNeeds, 1)
  assert.match(source, /data-xrc-flow-overview hidden/)
  assert.match(source, /function paintHomeScheduleCards\(/)
  assert.match(source, /if \(overview\) overview\.hidden = false/)
  assert.match(source, /Date\.now\(\) - Number\(task\.updatedAt \|\| 0\) < 30000/)
})

test('home schedule uses compact task-card carousel with unscheduled cards', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  const definition = source.match(/  function flowTaskDot\(task, alerts, accountHandle\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const context = vm.createContext({ userStateLabelForTask: (status) => status })
  vm.runInContext(`${definition}\nglobalThis.indicator = flowTaskDot`, context)
  const missing = { key: 'timeline', label: '评论首页', status: 'missing', inSchedule: false }
  const blocked = { key: 'notifications', label: '评论回复', status: 'blocked', inSchedule: true }
  const stopped = { key: 'poster', label: '热点发帖', status: 'stopped', inSchedule: true }
  assert.equal(context.indicator(missing, [], 'me').state, 'missing')
  assert.equal(context.indicator(blocked, [], 'me').state, 'needs')
  assert.equal(context.indicator({ ...missing, inSchedule: true }, [], 'me').state, 'waiting')
  assert.equal(context.indicator(stopped, [], 'me').state, 'waiting')
  const alert = { task: 'timeline', accountHandle: 'me', message: '重试耗尽' }
  assert.equal(context.indicator(missing, [alert], 'me').state, 'missing')
  assert.equal(context.indicator({ ...missing, inSchedule: true, status: 'waiting' }, [alert], 'me').state, 'alert')
  assert.match(context.indicator({ ...missing, inSchedule: true, status: 'waiting' }, [alert], 'me').title, /执行报警 · 重试耗尽/)
  assert.equal(context.indicator({ ...missing, inSchedule: true, status: 'waiting' }, [alert], 'another').state, 'waiting')
  assert.match(source, /function flowTaskDot\(/)
  assert.doesNotMatch(source, /data-xrc-flow-dots/)
  assert.match(source, /function listHomeScheduleCardModels\(/)
  assert.match(source, /function paintHomeScheduleCards\(/)
  assert.match(source, /function syncHomeScheduleCarousel\(/)
  assert.match(source, /HOME_SCHEDULE_VISIBLE = 3/)
  assert.match(source, /data-xrc-schedule-carousel/)
  assert.match(source, /data-xrc-schedule-dots/)
  assert.match(source, /xrc-home-schedule-card/)
  assert.match(source, /phase === "off" \? "未排班"/)
  assert.match(source, /phase === "off"\s*\?\s*"可添加"/)
  assert.match(source, /展开任务卡 · \$\{model\.title\}/)
  assert.match(source, /Keep mode for off \/ 未排班 cards/)
  assert.match(source, /const mode = card\.dataset\.mode;\s*if \(mode\) openScheduleBoard\(mode\);/)
  assert.doesNotMatch(source, /if \(mode\) openTaskSubpage\(mode\);\s*else openScheduleBoard\(\);/)
  assert.match(css, /\.xrc-home-schedule-card \{\s*[^}]*flex: 0 0 var\(--xrc-schedule-card-width, 30%\);/)
  assert.match(css, /\.xrc-home-schedule-card-status \{\s*[^}]*font-size: 10px;/)
  assert.match(source, /--xrc-schedule-card-width/)
  assert.match(source, /viewport\.clientWidth/)
  assert.match(css, /\.xrc-home-schedule-dots \[data-xrc-schedule-dot\]\.is-active/)
  assert.match(css, /\.xrc-home-schedule-card\[data-phase="next"\]/)
  assert.match(css, /\.xrc-home-schedule-card\[data-phase="now"\]/)
  assert.match(css, /\.xrc-home-schedule-card\[data-phase="off"\]/)
  assert.match(css, /\.xrc-home-actions \{\s*[^}]*padding-left: 0;/)
  assert.match(css, /\.xrc-task-live-main \{\s*[^}]*padding-left: 0;/)
  assert.match(css, /\.xrc-task-live-actions \{\s*[^}]*padding-left: 0;/)
  assert.match(css, /\.xrc-flow-status \{\s*[^}]*padding: 2px 0 0;/)
  assert.match(css, /\.xrc-home-schedule-actions[\s\S]{0,80}\{\s*[^}]*padding-left: 0;/)
  assert.doesNotMatch(source, /data-xrc-schedule-on/)
  assert.doesNotMatch(source, /xrc-home-schedule-total/)
  assert.doesNotMatch(source, /xrc-home-schedule-states/)
  assert.match(css, /\.xrc-task-live-actions \{\s*[^}]*justify-content: flex-start;/)

})

test('schedule-enabled idle and gap-wait tasks face as waiting, not stopped', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const pulse = source.match(/  function scheduleItemPulse\(mode, preview, overviewTask\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition && pulse)
  const now = Date.now()
  const modes = ['notifications', 'timeline', 'poster-premium', 'poster', 'likes-posts', 'likes-replies', 'mutual-followBack', 'mutual-targetFollow', 'mutual-unfollow']
  const context = vm.createContext({
    FLOW_TASKS: modes.map((mode) => [mode, mode]),
    FLOW_STALE_MS: 90000,
    taskSchedule: {
      enabled: true,
      current: 'timeline',
      items: {
        'likes-posts': { manualStopped: true, reason: '本次 3 轮已完成，等待下次排班', resumeAt: now + 45 * 60000 },
        poster: { manualStopped: true, reason: '已手动停止' },
        'likes-replies': { manualStopped: true, reason: '已手动停止' },
      },
      rules: Object.fromEntries(modes.map((mode) => [mode, { enabled: true, priority: 5 }])),
      timeline: { future: modes.filter((mode) => mode !== 'timeline').map((mode) => ({ mode, status: 'scheduled', readyAt: now + 60000 })) },
    },
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${definition}\n${pulse}\nglobalThis.overview = flowTaskOverview; globalThis.pulse = scheduleItemPulse`, context)
  const result = context.overview({ tasks: {
    timeline: { phase: 'running', updatedAt: now },
  } }, now)
  assert.equal(result.counts.running, 1)
  assert.equal(result.counts.missing, 2)
  assert.equal(result.counts.waiting, 6)
  assert.equal(result.text, '7 项已排班（1 项运行中，6 项等待中） · 2 项未排班')
  assert.equal(result.tasks.find((task) => task.key === 'likes-posts').status, 'waiting')
  assert.equal(result.tasks.find((task) => task.key === 'notifications').status, 'waiting')
  assert.equal(result.tasks.find((task) => task.key === 'poster').status, 'missing')
  assert.equal(context.pulse('likes-posts', { current: 'timeline' }, { status: 'waiting' }), 'waiting')
  assert.equal(context.pulse('poster', { current: 'timeline' }, { status: 'missing' }), 'stopped')
  assert.equal(context.pulse('notifications', { current: 'timeline' }, { status: 'waiting' }), 'waiting')
})

test('flow overview counts configured tasks as scheduled even while the whole flow is paused', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const context = vm.createContext({
    FLOW_TASKS: [['timeline', '评论首页'], ['notifications', '评论回复'], ['kol', '评论大V']],
    FLOW_STALE_MS: 90000,
    taskSchedule: { enabled: false, items: { kol: { manualStopped: true } }, rules: {
      timeline: { enabled: true }, notifications: { enabled: true }, kol: { enabled: true },
    } },
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${definition}\nglobalThis.overview = flowTaskOverview`, context)
  const result = context.overview({ flow: { phase: 'paused' }, tasks: {} })
  assert.equal(result.text, '2 项已排班（0 项运行中，2 项等待中） · 1 项未排班')
  assert.equal(result.tasks.find((task) => task.key === 'kol').inSchedule, false)
})

test('flow detail dialog lists all seven tasks using the overview statuses', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  const css = await readFile(new URL('content.css', extensionDir), 'utf8') + await readFile(new URL('panelFrame.css', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const readable = source.match(/  function readableTaskLimitReason\(reason\) \{[\s\S]*?\n  \}/)?.[0]
  const cardNoteHelpers = [
    source.match(/  const DEFAULT_SCHEDULE_PRIORITY = Object\.freeze\(\{[\s\S]*?\}\);/)?.[0],
    source.match(/  function schedulePriorityFor\(mode, rule\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function schedulePriorityLabel\(priority\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function scheduleWindowLabel\(window\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function schedulePaceLabel\(minGapMs\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function isRedundantScheduleDetail\(label, detail\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function joinScheduleFields\(entries\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function formatScheduleCardNote\(task, wait\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function formatDeskPastNote\(latest\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function formatDeskDispatchNote\(\{ nextEntry, preview, waitMs \}\) \{[\s\S]*?\n  \}/)?.[0],
  ].join('\n')
  const waitInfo = source.match(/  function scheduledWaitInfo\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const focusDeferred = source.match(/  function scheduleManualFocusDeferred\(now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const readiness = source.match(/  function scheduleReadinessAt\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const details = source.match(/  function paintFlowDetails\(panel = document\.getElementById\(PANEL_ID\)\) \{[\s\S]*?\n  \}/)?.[0]
  const schedulePreview = source.match(/  function schedulePreview\(now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const taskActionCount = source.match(/  function taskActionCount\(mode, count\) \{[\s\S]*?\n  \}/)?.[0]
  const taskCategories = source.match(/  const TAXONOMY = [^\n]+\n  const TASK_CATEGORIES = [^\n]+/)?.[0]
  const todayTasks = source.match(/  const TODAY_TASKS = \[[\s\S]*?\n  \];/)?.[0]
  const taskCategory = source.match(/  function taskCategory\(mode\) \{[\s\S]*?\n  \}/)?.[0]
  const scheduleBoard = source.match(/  function paintScheduleBoard\(dialog\) \{[\s\S]*?\n  \}/)?.[0]
  const scheduleDesk = source.match(/  function paintScheduleDesk\(panel = document\.getElementById\(PANEL_ID\)\) \{[\s\S]*?\n  \}/)?.[0]
  const schedulePulse = source.match(/  function scheduleItemPulse\(mode, preview, overviewTask\) \{[\s\S]*?\n  \}/)?.[0]
  const scheduleCardHelpers = [
    source.match(/  function schedulePriorityOptionsMarkup\(\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function taskSectionHead\(title, hint = ""\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function taskScheduleConfigMarkup\(mode, label\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function defaultSchedulePriority\(mode\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function syncScheduleCardRuleControls\(row, mode\) \{[\s\S]*?\n  \}/)?.[0],
  ].join('\n')
  assert.ok(overview && readable && cardNoteHelpers.includes('formatScheduleCardNote') && waitInfo && readiness && details && schedulePreview && taskActionCount && taskCategories && todayTasks && taskCategory && scheduleBoard && scheduleDesk && schedulePulse)
  assert.doesNotMatch(source, /data-xrc-schedule-config-open/)
  assert.match(source, /data-xrc-task-schedule-config/)
  assert.match(source, /xrc-task-section-head/)
  assert.match(source, /taskSectionHead\("运行"/)
  assert.doesNotMatch(source, /data-xrc-task-config/)
  assert.doesNotMatch(source, /focusTaskScheduleConfig/)
  assert.match(source, /xrc-schedule-card-enable/)
  assert.doesNotMatch(source, /scheduleCardExpandedMode/)
  assert.doesNotMatch(source, /data-xrc-schedule-expand/)
  assert.doesNotMatch(source, /xrc-schedule-card-config-go/)
  assert.match(source, /collectAndSaveScheduleRules/)
  assert.doesNotMatch(source, /data-xrc-desk-globals/)
  assert.doesNotMatch(source, /data-xrc-flow-stop/)
  assert.doesNotMatch(source, /scheduleRuleRowsMarkup/)
  assert.doesNotMatch(source, /data-xrc-schedule-slice/)
  assert.doesNotMatch(source, /data-xrc-schedule-history/)
  assert.doesNotMatch(source, /单项最长占用/)
  assert.doesNotMatch(source, /本机记录/)
  assert.doesNotMatch(source, /全流程停止/)
  assert.doesNotMatch(source, /查看单页签排班说明/)
  assert.match(source, /Who is ready soonest becomes/)
  assert.match(source, /Title stays「正在调度中」/)
  assert.match(source, /deskOwnsCountdown/)
  assert.match(css, /当前最重（绿，含「正在调度中」）/)
  assert.match(css, /never paint「当前」green cards yellow/)
  assert.match(css, /须写在 pulse 之后/)
  assert.match(css, /Empty hint row used to leave a blank band/)
  assert.match(css, /same 12px gap above and below the status line/)
  const list = { replaceChildren(...children) { this.children = children } }
  const total = { textContent: '' }
  const makeNode = () => {
    const node = {
      className: '',
      title: '',
      tabIndex: 0,
      hidden: false,
      dataset: {},
      children: [],
      classList: {
        _owner: null,
        toggle(name, force) {
          const owner = this._owner
          const parts = new Set(String(owner.className || '').split(/\s+/u).filter(Boolean))
          const on = force == null ? !parts.has(name) : Boolean(force)
          if (on) parts.add(name)
          else parts.delete(name)
          owner.className = [...parts].join(' ')
        },
      },
      get textContent() {
        return this.children.length
          ? this.children.map((child) => child.textContent || '').join('')
          : this._text || ''
      },
      set textContent(value) {
        this.children = []
        this._text = String(value ?? '')
      },
      setAttribute(name, value) { this[name] = value },
      replaceChildren(...children) {
        this.children = []
        this._text = ''
        this.append(...children)
      },
      append(...children) {
        for (const child of children) {
          if (typeof child === 'string') {
            const text = makeNode()
            text.textContent = child
            text.parentNode = this
            this.children.push(text)
            continue
          }
          child.parentNode = this
          this.children.push(child)
        }
      },
      appendChild(child) {
        if (child.parentNode) {
          const siblings = child.parentNode.children
          const at = siblings.indexOf(child)
          if (at >= 0) siblings.splice(at, 1)
        }
        child.parentNode = this
        this.children.push(child)
        return child
      },
      insertBefore(child, reference) {
        if (child.parentNode) {
          const siblings = child.parentNode.children
          const at = siblings.indexOf(child)
          if (at >= 0) siblings.splice(at, 1)
        }
        child.parentNode = this
        if (!reference) this.children.push(child)
        else {
          const at = this.children.indexOf(reference)
          this.children.splice(at < 0 ? this.children.length : at, 0, child)
        }
        return child
      },
      remove() {
        if (!this.parentNode) return
        const siblings = this.parentNode.children
        const at = siblings.indexOf(this)
        if (at >= 0) siblings.splice(at, 1)
        this.parentNode = null
      },
      replaceWith(next) {
        if (!this.parentNode) return
        const siblings = this.parentNode.children
        const at = siblings.indexOf(this)
        if (at >= 0) siblings.splice(at, 1, next)
        next.parentNode = this.parentNode
        this.parentNode = null
      },
      querySelector(selector) {
        const walk = (items) => {
          for (const item of items) {
            if (selector === '.xrc-schedule-item-body strong' && item.tagName === 'STRONG') return item
            if (selector === '.xrc-schedule-item-body small' && item.tagName === 'SMALL') return item
            if (selector === '.xrc-schedule-item-status' && item.className === 'xrc-schedule-item-status') return item
            if (selector === '.xrc-schedule-item-side' && item.className === 'xrc-schedule-item-side') return item
            if (selector === '.xrc-schedule-item-head' && item.className === 'xrc-schedule-item-head') return item
            if (selector === '[data-xrc-inspect-task]' && item.dataset?.xrcInspectTask) return item
            if (selector === '[data-xrc-schedule-enabled]' && item.dataset?.xrcScheduleEnabled) return item
            if (selector === '[data-xrc-schedule-priority]' && 'xrcSchedulePriority' in (item.dataset || {})) return item
            if (selector === '[data-xrc-schedule-window]' && 'xrcScheduleWindow' in (item.dataset || {})) return item
            const nested = walk(item.children || [])
            if (nested) return nested
          }
          return null
        }
        return walk(this.children || [])
      },
    }
    node.classList._owner = node
    return node
  }
  const scheduleList = {
    children: [],
    querySelectorAll(selector) {
      if (selector !== '.xrc-schedule-item') return []
      return this.children.filter((item) => item.className === 'xrc-schedule-item')
    },
    insertBefore(child, reference) {
      if (child.parentNode) {
        const siblings = child.parentNode.children
        const at = siblings.indexOf(child)
        if (at >= 0) siblings.splice(at, 1)
      }
      child.parentNode = this
      if (!reference) this.children.push(child)
      else {
        const at = this.children.indexOf(reference)
        this.children.splice(at < 0 ? this.children.length : at, 0, child)
      }
      return child
    },
  }
  const historyList = { replaceChildren(...children) { this.children = children } }
  const deskPast = { textContent: '' }
  const deskPastRow = { hidden: false }
  const deskNow = { textContent: '' }
  const deskNowNote = { textContent: '' }
  const deskNowStatus = { textContent: '' }
  const deskNowRow = { hidden: true, dataset: { pulse: 'waiting' } }
  const board = { querySelector(selector) {
    return selector === '[data-xrc-schedule-list]' ? scheduleList
      : selector === '[data-xrc-schedule-history]' ? historyList
      : null
  } }
  const desk = { querySelector(selector) {
    return selector === '[data-xrc-desk-past]' ? deskPast
      : selector === '[data-xrc-desk-past-row]' ? deskPastRow
      : selector === '[data-xrc-desk-now]' ? deskNow
      : selector === '[data-xrc-desk-now-note]' ? deskNowNote
      : selector === '[data-xrc-desk-now-status]' ? deskNowStatus
      : selector === '[data-xrc-desk-now-row]' ? deskNowRow
      : selector === '[data-xrc-schedule-board]' ? board
      : null
  } }
  const dialog = { hidden: false, querySelector(selector) {
    return selector === '[data-xrc-flow-details-list]' ? list
      : selector === '[data-xrc-flow-details-total]' ? total
      : selector === '[data-xrc-schedule-board]' ? board
      : null
  } }
  const panel = { querySelector(selector) {
    return selector === '[data-xrc-schedule-desk]' ? desk
      : selector === '[data-xrc-flow-details]' ? dialog
      : dialog
  } }
  const now = Date.now()
  const context = vm.createContext({
    InteractionTaxonomy: taxonomy,
    FLOW_TASKS: [['notifications', '回复评论'], ['timeline', '评论帖子'], ['poster-premium', '精品发帖'], ['poster', '纯文字帖'], ['likes-posts', '点赞帖子'], ['likes-replies', '点赞评论'], ['mutual-followBack', '回关粉丝'], ['mutual-targetFollow', '关注候选'], ['mutual-unfollow', '清理未回关']],
    FLOW_STALE_MS: 90000,
    TASK_MODE_LABELS: { timeline: '评论帖子', notifications: '回复评论', 'mutual-targetFollow': '关注候选' },
    scheduleRuleEnabled: (_mode, rule) => rule?.enabled !== false,
    scheduleReadinessAt: () => 0,
    scheduleLoaded: true,
    deskHome: true,
    selectedTaskMode: 'timeline',
    validTaskKey: (mode) => mode || 'timeline',
    formatClock: () => '01:00',
    formatScheduleTime: () => '10/28 22:57',
    taskSchedule: { enabled: false, items: {} },
    pluginRuntime: { flow: { phase: 'running' }, tasks: {
      timeline: { phase: 'running', updatedAt: now },
      notifications: { phase: 'paused', updatedAt: now },
      poster: { phase: 'running', updatedAt: now - 91000 },
    } },
    PANEL_ID: 'x-reply-clipboard-panel',
    syncTargetFollowHandlesField: async () => {},
    syncKolHandlesField: async () => {},
    document: {
      getElementById() { return null },
      createElement(tag) {
        const node = makeNode()
        node.tagName = String(tag || 'div').toUpperCase()
        if (tag === 'input') node.type = 'checkbox'
        return node
      },
      createTextNode(value) {
        const node = makeNode()
        node.tagName = '#TEXT'
        node.textContent = String(value ?? '')
        return node
      },
    },
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${overview}\n${readable}\n${cardNoteHelpers}\n${waitInfo}\n${focusDeferred}\n${readiness}\n${schedulePreview}\n${taskActionCount}\n${taskCategories}\n${todayTasks}\n${taskCategory}\n${schedulePulse}\n${scheduleCardHelpers}\n${scheduleBoard}\n${scheduleDesk}\n${details}\nglobalThis.paint = paintFlowDetails; globalThis.countLabel = taskActionCount`, context)
  // USER_STATE_HELPERS stubs soonestWaitMs to 0; desk countdown needs a real wait.
  context.soonestWaitMs = () => 451000
  assert.equal(context.countLabel('timeline', 12), '12 条回复')
  assert.equal(context.countLabel('notifications', 3), '3 条回复')
  assert.equal(context.countLabel('likes-posts', 4), '4 个点赞')
  assert.equal(context.countLabel('likes-replies', 5), '5 个点赞')
  context.paint(panel)
  assert.equal(list.children.length, 9)
  assert.deepEqual(Array.from(list.children, (row) => row.children[3].dataset.xrcFlowTaskOpen), ['notifications', 'timeline', 'poster-premium', 'poster', 'likes-posts', 'likes-replies', 'mutual-followBack', 'mutual-targetFollow', 'mutual-unfollow'])
  assert.equal(list.children[0].children[3].textContent, '查看')
  assert.equal(list.children[0].children[0].textContent, '回复评论')
  assert.equal(list.children[0].children[1].textContent, '等待中')
  assert.equal(list.children[1].children[1].textContent, '运行中')
  assert.equal(list.children[2].children[1].textContent, '已停止')
  assert.equal(list.children[3].children[1].textContent, '需处理')
  assert.match(total.textContent, /3 项已排班（1 项运行中，1 项等待中，1 项需处理） · 6 项未排班/)
  assert.equal(scheduleList.children.length, 9)
  const firstScheduleRow = scheduleList.children[0]
  assert.equal(firstScheduleRow.dataset.pulse, 'running')
  assert.ok(firstScheduleRow.children.some((child) => child.className === 'xrc-schedule-orbit-dot'))
  context.taskSchedule = { enabled: true, items: { poster: { blocked: true, reason: 'risk-blocked' }, timeline: { resumeAt: now + 60000, reason: '任务状态未响应，等待自动复查' } } }
  context.taskSchedule.current = 'notifications'
  context.taskSchedule.dueModes = ['notifications', 'likes-posts', 'likes-replies']
  context.pluginRuntime.tasks.timeline = { phase: 'unknown', updatedAt: now }
  context.waitHeadline = (prefix, ms) => ms > 0 ? `${prefix} · 约 1 分 0 秒` : prefix
  context.paint(panel)
  assert.match(scheduleList.children[0].querySelector('.xrc-schedule-item-body strong').textContent, /当前任务|回复评论/)
  assert.equal(scheduleList.children[0].dataset.phase, 'now')
  assert.equal(scheduleList.children.find((row) => row.dataset.mode === 'timeline'), firstScheduleRow)
  const nowGo = scheduleList.children[0].querySelector('[data-xrc-inspect-task]')
  assert.equal(nowGo?.textContent, '查看')
  assert.equal(nowGo?.dataset.xrcInspectTask, 'notifications')
  assert.equal(scheduleList.children[0].querySelector('[data-xrc-schedule-config-open]'), null)
  assert.ok(scheduleList.children[0].querySelector('[data-xrc-schedule-enabled]'))
  assert.equal(list.children[0].children[1].textContent, '等待中')
  assert.equal(list.children[3].children[1].textContent, '需处理')
  // The desk shows queue order while highlighting the next task to become eligible.
  context.taskSchedule.current = ''
  context.pluginRuntime.tasks = {}
  context.taskSchedule.queue = ['likes-posts', 'poster', 'notifications']
  context.taskSchedule.dueModes = []
  context.taskSchedule.timeline = {
    history: [],
    future: [
      { mode: 'likes-posts', status: 'scheduled', readyAt: now + 40 * 60000 },
      { mode: 'poster', status: 'scheduled', readyAt: now + 15 * 1000 },
      { mode: 'notifications', status: 'scheduled', readyAt: now + 8 * 60000 },
      { mode: 'timeline', status: 'stopped', readyAt: 0 },
    ],
  }
  context.taskSchedule.items = {
    'likes-posts': { resumeAt: now + 40 * 60000, reason: '等待下次运行' },
    poster: { resumeAt: now + 15 * 1000, reason: '等待下次运行时间' },
    notifications: { resumeAt: now + 8 * 60000, reason: '本次计划已完成' },
    timeline: { manualStopped: true },
  }
  context.taskSchedule.rules = {
    'likes-posts': { enabled: true, priority: 3 },
    poster: { enabled: true, priority: 2 },
    notifications: { enabled: true, priority: 3 },
    timeline: { enabled: true, priority: 3 },
  }
  context.paint(panel)
  const waitingModes = scheduleList.children
    .filter((row) => row.dataset.phase === 'next' || row.dataset.phase === 'candidate')
    .map((row) => row.dataset.mode)
  assert.deepEqual(waitingModes.slice(0, 3), ['likes-posts', 'poster', 'notifications'])
  assert.equal(scheduleList.children.find((row) => row.dataset.mode === 'poster')?.dataset.phase, 'next')
  assert.equal(scheduleList.children.find((row) => row.dataset.mode === 'poster')?.dataset.warmth, '0')
  assert.equal(scheduleList.children.find((row) => row.dataset.mode === 'notifications')?.dataset.warmth, '2')
  assert.equal(scheduleList.children.find((row) => row.dataset.mode === 'likes-posts')?.dataset.warmth, '1')
  assert.equal(deskNowRow.hidden, false)
  assert.equal(deskNow.textContent, '正在调度中')
  assert.match(deskNowNote.textContent, /下一：/)
  assert.match(deskNowNote.textContent, /剩余：约 7 分 31 秒/)
  assert.match(deskNowNote.textContent, /预计：/)
  context.taskSchedule.items.timeline = { manualStopped: true }
  context.pluginRuntime.tasks.timeline = { phase: 'running', detail: '正在评论', updatedAt: now }
  context.pluginRuntime.flow.phase = 'paused'
  context.paint(panel)
  assert.equal(list.children[1].children[1].textContent, '运行中')
  assert.doesNotMatch(total.textContent, /全流程已暂停/)
  context.pluginRuntime.tasks.timeline.phase = 'paused'
  context.paint(panel)
  assert.equal(list.children[1].children[1].textContent, '已停止')
  assert.match(total.textContent, /全流程已暂停/)
  assert.match(source, /data-xrc-desk-home/)
  assert.doesNotMatch(source, /data-xrc-timeline-current/)
  assert.match(source, /<h3>已排班 <small data-xrc-queue-count>/)
  assert.match(source, /<h3>未排班 <small>勾选加入排班<\/small>/)
  assert.match(source, /data-xrc-schedule-desk/)
  const deskStart = source.indexOf('class="xrc-body xrc-schedule-desk"')
  const deskMarkup = source.slice(deskStart, source.indexOf('data-xrc-task-subnav data-xrc-task-subpage', deskStart))
  assert.ok(deskStart >= 0 && deskMarkup.includes('data-xrc-schedule-subnav'))
  assert.doesNotMatch(deskMarkup, /data-xrc-library-toggle|收起并锁定|增减任务|data-xrc-execution-alerts|data-xrc-alerts-latest/)
  assert.ok(deskMarkup.indexOf('aria-label="已排班"') < deskMarkup.indexOf('aria-label="未排班"'))
  assert.match(source, /plateHead\("04", "执行报警"\)/)
  assert.match(source, /data-xrc-alerts-desk/)
  assert.match(source, /data-xrc-alerts-latest/)
  assert.match(source, /data-xrc-alerts-analysis/)
  assert.match(source, /data-xrc-alerts-advice/)
  assert.match(source, /data-xrc-alerts-groups/)
  assert.match(source, /data-xrc-schedule-board aria-label="实时排班情况"/)
  assert.match(source, /data-xrc-inspect-task/)
  assert.doesNotMatch(source, /data-xrc-schedule-config-open/)
  assert.doesNotMatch(source, /data-xrc-schedule-expand/)
  assert.doesNotMatch(source, /data-xrc-focus-execution/)
  assert.match(source, /dataset\.pulse/)
  assert.match(css, /data-pulse="waiting"/)
  assert.match(css, /data-pulse="running"/)
  assert.match(css, /data-pulse="stopped"/)
  assert.match(css, /xrc-border-breathe/)
  assert.match(css, /xrc-dot-orbit/)
  assert.match(css, /left:\s*calc\(100% - 12px\)/)
  assert.match(css, /--xrc-orbit-tempo/)
  assert.match(css, /xrc-schedule-orbit-dot/)
  assert.match(css, /xrc-schedule-wait-dots/)
  assert.match(css, /xrc-ellipsis-bounce/)
  assert.match(source, /xrc-schedule-wait-dots/)
  assert.match(source, /xrc-schedule-orbit-dot/)
  assert.match(source, /Upsert in place/)
  assert.ok(css.lastIndexOf('data-pulse="running"') > css.indexOf('.xrc-schedule-board .xrc-schedule-item {'))
  assert.match(css, /\[data-desk="task"\]\[data-assistant-mode="poster-xhs"\] \.xrc-post-body/)
  assert.match(css, /\[data-desk="task"\]\[data-assistant-mode="timeline"\] \.xrc-reply-body/)
  assert.match(css, /\[data-desk="task"\]\[data-assistant-mode="poster"\] \.xrc-post-body/)
  assert.match(css, /\[data-desk="task"\] \.xrc-reply-tabs/)
  assert.match(css, /\[data-desk="task"\] \.xrc-post-tabs/)
  assert.doesNotMatch(css, /\[data-desk="task"\] \.xrc-reply-body,\s*\n#x-reply-clipboard-panel\[data-desk="task"\]\[data-assistant-mode="likes-posts"\]/)
  assert.match(backgroundSource, /dueModes: viewSchedule\.enabled \? dueTaskModes\(viewSchedule\) : \[\]/)
  assert.match(backgroundSource, /strategyVersion\) >= 4/)
  assert.match(source, /Number\(taskSchedule\.strategyVersion\) >= 4/)
  assert.match(source, /openTaskSubpage\(/)
  assert.match(source, /openScheduleDesk\(/)
  assert.match(source, /function taskBodySelector\(/)
  assert.doesNotMatch(source, /绿边跑马灯=运行中/)
})

test('paused flow wins over stale stopping task records', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const definition = source.match(/  function flowButtonModel\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(overview && definition)
  const context = vm.createContext({
    FLOW_TASKS: [['timeline', '评论帖子'], ['notifications', '回复评论'], ['mutual-unfollow', '清理未回关'], ['mutual-followBack', '回关粉丝'], ['poster', '纯文字帖'], ['poster-premium', '精品发帖'], ['likes-posts', '点赞帖子'], ['likes-replies', '点赞评论']],
    FLOW_STALE_MS: 90000,
    flowStarting: false,
    flowStopping: false,
    taskSchedule: { enabled: false, items: {} },
    pluginRuntime: { flow: { phase: 'paused', updatedAt: Date.now() }, tasks: { timeline: { phase: 'stopping' } } },
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${overview}\n${definition}\nglobalThis.model = flowButtonModel`, context)
  assert.equal(context.model().label, '启动排班')
  assert.equal(context.model().hint, '全流程已暂停，可重新启动。')
  assert.equal(context.model().action, 'start')
  context.pluginRuntime.tasks.timeline = { phase: 'paused', updatedAt: Date.now() }
  assert.equal(context.model().label, '启动排班')
  context.pluginRuntime.tasks.timeline = { phase: 'stopping' }
  context.pluginRuntime.flow = { phase: 'stopping', updatedAt: Date.now() - 20000 }
  context.pluginRuntime.tasks.timeline.updatedAt = Date.now() - 20000
  assert.equal(context.model().label, '停止超时')
  assert.equal(context.model().action, '')
  assert.equal(context.model().canStop, true)
})

test('a running task remains visible when an old paused flow marker survives reload', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const definition = source.match(/  function flowButtonModel\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(overview && definition)
  const context = vm.createContext({
    FLOW_TASKS: [['timeline', '评论帖子'], ['notifications', '回复评论'], ['mutual-unfollow', '清理未回关'], ['mutual-followBack', '回关粉丝'], ['poster', '纯文字帖'], ['poster-premium', '精品发帖'], ['likes-posts', '点赞帖子'], ['likes-replies', '点赞评论']],
    FLOW_STALE_MS: 90000,
    flowStarting: false,
    flowStopping: false,
    taskSchedule: { enabled: false, items: {} },
    pluginRuntime: { flow: { phase: 'paused', updatedAt: Date.now() }, tasks: { timeline: { phase: 'running', updatedAt: Date.now() } } },
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${overview}\n${definition}\nglobalThis.model = flowButtonModel`, context)
  assert.equal(context.model().label, '运行中')
  assert.equal(context.model().action, '')
  assert.equal(context.model().canStop, true)
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  assert.match(backgroundSource, /if \(phase !== "stopping"\)/)
})

test('flow button starts missing tasks when only two tasks are waiting', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const definition = source.match(/  function flowButtonModel\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(overview && definition)
  const now = Date.now()
  const context = vm.createContext({
    FLOW_TASKS: [['timeline', '评论帖子'], ['notifications', '回复评论'], ['mutual-unfollow', '清理未回关'], ['mutual-followBack', '回关粉丝'], ['poster', '纯文字帖'], ['poster-premium', '精品发帖'], ['likes-posts', '点赞帖子'], ['likes-replies', '点赞评论']],
    FLOW_STALE_MS: 90000,
    flowStarting: false,
    flowStopping: false,
    taskSchedule: { enabled: true, items: Object.fromEntries(['mutual-unfollow', 'mutual-followBack', 'poster', 'poster-premium', 'likes-posts', 'likes-replies'].map((mode) => [mode, { manualStopped: true }])) },
    pluginRuntime: { flow: { phase: 'running', updatedAt: now }, tasks: {
      timeline: { phase: 'paused', updatedAt: now },
      notifications: { phase: 'paused', updatedAt: now },
    } },
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${overview}\n${definition}\nglobalThis.model = flowButtonModel`, context)
  assert.equal(context.model().label, '启动未运行')
  assert.equal(context.model().action, 'start')
  context.taskSchedule.current = 'timeline'
  assert.equal(context.model().label, '后台调度中')
  assert.equal(context.model().action, '')
  assert.equal(context.model().canStop, true)
  assert.equal(context.model().hint, '正在确认当前任务是否已启动，确认后开始执行。')
  context.taskSchedule.current = ''
  context.taskSchedule.items = {}
  assert.equal(context.model().label, '后台调度中')
  assert.equal(context.model().hint, '等待下一项到期后自动切换。')
  context.pluginRuntime.tasks.timeline.phase = 'running'
  assert.equal(context.model().label, '运行中')
  assert.equal(context.model().action, '')
  assert.equal(context.model().canStop, true)
})

test('a waiting post alone does not make the global button say pause all', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const definition = source.match(/  function flowButtonModel\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(overview && definition)
  const now = Date.now()
  const context = vm.createContext({
    FLOW_TASKS: [['timeline', '评论帖子'], ['notifications', '回复评论'], ['mutual-unfollow', '清理未回关'], ['mutual-followBack', '回关粉丝'], ['poster', '纯文字帖'], ['poster-premium', '精品发帖'], ['likes-posts', '点赞帖子'], ['likes-replies', '点赞评论']],
    FLOW_STALE_MS: 90000,
    flowStarting: false,
    flowStopping: false,
    taskSchedule: { enabled: false, items: {} },
    pluginRuntime: { flow: { phase: 'running', updatedAt: now }, tasks: { poster: { phase: 'paused', updatedAt: now, detail: '等待下一条发布' } } },
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${overview}\n${definition}\nglobalThis.model = flowButtonModel`, context)
  assert.equal(context.model().label, '启动未运行')
  assert.equal(context.model().action, 'start')
  assert.equal(context.model().status, 'waiting')
})

test('flow button and detail agree across active, stale, stopped, and blocked states', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const definition = source.match(/  function flowButtonModel\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(overview && definition)
  const modes = ['timeline', 'notifications', 'mutual-unfollow', 'mutual-followBack', 'mutual-targetFollow', 'poster', 'poster-premium', 'likes-posts', 'likes-replies']
  const now = Date.now()
  const context = vm.createContext({
    FLOW_TASKS: modes.map((mode) => [mode, mode]),
    FLOW_STALE_MS: 90000,
    flowStarting: false,
    flowStopping: false,
    taskSchedule: { enabled: true, items: {} },
    pluginRuntime: { flow: { phase: 'running', updatedAt: now }, tasks: {} },
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${overview}\n${definition}\nglobalThis.model = flowButtonModel; globalThis.overview = flowTaskOverview`, context)
  const read = () => ({ label: context.model().label, hint: context.model().hint, action: context.model().action, canStop: context.model().canStop, counts: JSON.parse(JSON.stringify(context.overview(context.pluginRuntime, now).counts)) })

  context.taskSchedule.items = Object.fromEntries(modes.map((mode) => [mode, { manualStopped: true }]))
  assert.equal(read().label, '启动未运行')
  context.pluginRuntime.tasks.poster = { phase: 'running', updatedAt: now }
  assert.equal(read().counts.running, 1)
  assert.deepEqual({ label: read().label, action: read().action, canStop: read().canStop }, { label: '运行中', action: '', canStop: true })
  context.taskSchedule.items.poster = { blocked: true }
  assert.equal(read().counts.running, 1)

  context.pluginRuntime.tasks = {}
  context.taskSchedule.items = Object.fromEntries(modes.map((mode) => [mode, { blocked: true }]))
  assert.deepEqual({ label: read().label, action: read().action, canStop: read().canStop }, { label: '需处理', action: '', canStop: true })
  context.taskSchedule.enabled = false
  assert.deepEqual({ label: read().label, action: read().action }, { label: '需处理', action: '' })
  context.taskSchedule.enabled = true
  context.taskSchedule.items = {}
  assert.equal(read().label, '后台调度中')
  assert.equal(read().action, '')
  assert.equal(read().hint, '等待下一项到期后自动切换。')
  context.pluginRuntime.flow.phase = 'stopping'
  assert.equal(read().label, '正在停止')

  context.taskSchedule.enabled = false
  context.pluginRuntime.flow = { phase: 'running', updatedAt: now }
  context.pluginRuntime.tasks.poster = { phase: 'running', updatedAt: now - 91000 }
  assert.equal(read().counts.unknown, 1)
  assert.equal(read().label, '检查并启动')
  context.pluginRuntime.flow.phase = 'paused'
  assert.equal(read().label, '启动排班')
  context.pluginRuntime.flow = { phase: 'running', updatedAt: now }
  context.pluginRuntime.tasks.poster = { phase: 'stopping', updatedAt: now - 91000 }
  assert.equal(read().counts.stopping, 1)
  assert.equal(read().label, '停止超时')
  assert.equal(read().canStop, true)
  context.pluginRuntime.flow.phase = 'paused'
  assert.equal(read().counts.missing, 9)
  assert.equal(read().label, '启动排班')
  context.pluginRuntime.tasks = {}
  context.pluginRuntime.flow = { phase: 'stopped', updatedAt: now }
  assert.deepEqual({ label: read().label, action: read().action }, { label: '启动排班', action: 'start' })
  context.pluginRuntime.flow = {}
  assert.deepEqual({ label: read().label, action: read().action }, { label: '启动排班', action: 'start' })
  context.flowStarting = true
  assert.deepEqual({ label: read().label, action: read().action }, { label: '启动中', action: '' })
  context.flowStarting = false
  context.flowStopping = true
  assert.deepEqual({ label: read().label, action: read().action }, { label: '正在停止', action: '' })
  assert.match(source, /toggle\.textContent = mode === "pause" \? "暂停全部" : "启动已选任务"/)
  assert.match(source, /data-xrc-schedule-toggle/)
  assert.doesNotMatch(source, /data-xrc-flow-stop/)
  assert.match(source, /data-xrc-flow-hint/)
})

test('all seven scheduled task buttons use the same waiting state as the flow detail', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const waitInfo = source.match(/  function scheduledWaitInfo\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const control = source.match(/  function scheduledTaskButtonState\(mode, localActive, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const deskDefinition = source.match(/  function scheduleDashboardActive\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(overview && waitInfo && control && deskDefinition)
  const modes = ['timeline', 'notifications', 'mutual-unfollow', 'mutual-followBack', 'poster', 'poster-premium', 'likes-posts', 'likes-replies']
  const now = Date.now()
  const context = vm.createContext({
    FLOW_TASKS: modes.map((mode) => [mode, mode]),
    FLOW_STALE_MS: 90000,
    deskHome: true,
    selectedTaskMode: '',
    taskSchedule: {
      enabled: true,
      dueModes: modes,
      timeline: { future: modes.map((mode) => ({ mode, status: 'ready' })) },
      items: { poster: { resumeAt: now + 60000, reason: '轮换等待' } },
    },
    pluginRuntime: { flow: { phase: 'running' }, tasks: {} },
    formatClock: () => '01:00',
    formatCountdown: () => '1 分 0 秒',
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${deskDefinition}\n${overview}\n${waitInfo}\n${control}\nglobalThis.control = scheduledTaskButtonState`, context)
  for (const mode of modes) {
    const expected = mode === 'poster'
      ? '等待中 · 约 1 分 0 秒 · 点击查看'
      : '等待中 · 点击查看'
    assert.equal(context.control(mode, false, now).label, expected)
    assert.equal(context.control(mode, false, now).action, 'inspect')
    assert.equal(context.control(mode, true, now), null)
  }
  assert.match(context.control('poster', false, now).title, /轮换等待，还剩 约 1 分 0 秒/)
  context.deskHome = false
  context.selectedTaskMode = 'poster'
  assert.equal(context.control('poster', false, now).action, 'start')
  assert.equal(context.control('poster', false, now).label, '等待中 · 约 1 分 0 秒 · 立即开启当前任务')
  assert.match(context.control('poster', false, now).title, /会先停止再开启这项/)
  context.deskHome = true
  context.taskSchedule.items.poster.manualStopped = true
  assert.equal(context.control('poster', false, now).label, '已停止 · 点击启动')
  context.deskHome = false
  assert.equal(context.control('poster', false, now).label, '已停止 · 立即开启当前任务')
  context.deskHome = true
  context.taskSchedule.items.poster.manualStopped = false
  context.taskSchedule.items.poster.blocked = true
  assert.equal(context.control('poster', false, now).label, '需处理 · 点击启动')
  context.deskHome = false
  assert.equal(context.control('poster', false, now).label, '需处理 · 立即开启当前任务')
  context.deskHome = true
  context.taskSchedule.items.poster.blocked = false
  context.taskSchedule.items.poster.resumeAt = 0
  context.pluginRuntime.tasks.poster = { phase: 'running', updatedAt: now }
  assert.equal(context.control('poster', false, now).label, '运行中 · 点击查看')
  assert.equal(context.control('poster', false, now).action, 'inspect')
  context.pluginRuntime.tasks.poster = { phase: 'paused', updatedAt: now }
  context.taskSchedule.enabled = false
  assert.equal(context.control('poster', false, now).label, '等待中 · 点击查看')
  assert.equal(context.control('poster', false, now).action, 'focus')
  context.taskSchedule.strategyVersion = 4
  assert.equal(context.control('poster', false, now).action, 'inspect')
  context.taskSchedule.strategyVersion = 5
  assert.equal(context.control('poster', false, now).action, 'inspect')
  context.taskSchedule.strategyVersion = undefined
  context.pluginRuntime.tasks.poster = { phase: 'running', updatedAt: now - 91000 }
  assert.equal(context.control('poster', false, now).label, '需处理 · 点击查看')
  assert.equal(context.control('timeline', false, now), null)

  context.taskSchedule.enabled = true
  context.deskHome = false
  context.selectedTaskMode = 'notifications'
  context.taskSchedule.current = 'notifications'
  context.taskSchedule.startedAt = now - 30000
  context.pluginRuntime.tasks = { notifications: { phase: 'starting', updatedAt: now } }
  const starting = context.control('notifications', false, now)
  assert.equal(starting.label, '启动中 · 已重启 0 次 · 约 1 分 0 秒')
  assert.equal(starting.action, 'none')
  assert.equal(starting.disabled, true)
  assert.equal(starting.busy, true)
  assert.match(starting.title, /满 3 次后跳过这项任务/)
  context.taskSchedule.items.notifications = { reloadAttempts: 2 }
  assert.equal(context.control('notifications', false, now).label, '启动中 · 已重启 2 次 · 约 1 分 0 秒')
  context.taskSchedule.startedAt = 0
  assert.equal(context.control('notifications', false, now).label, '启动中 · 已重启 2 次')
})

test('single task click refreshes background schedule before acting on a stale start label', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  async function stopScheduledWaitingTask\(mode, localActive, \{ continueAfterStart = false \} = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  assert.match(source, /确定立即开启/)
  assert.match(source, /会停止正在执行的/)
  assert.match(source, /立即开启当前任务/)
  const actions = []
  const busyModes = new Set()
  const context = vm.createContext({
    taskSchedule: { enabled: false, items: {} }, pluginRuntime: { tasks: {} }, state: {},
    TASK_MODE_LABELS: { 'likes-posts': '点赞帖子', timeline: '评论帖子' },
    setTaskActionBusy(mode, busy) {
      if (busy) busyModes.add(mode)
      else busyModes.delete(mode)
    },
    readRuntimeMessage: async () => ({ runtime: { tasks: {} }, schedule: { enabled: true, items: actions.includes('xrc-task-manual-start')
      ? { 'likes-posts': { manualStopped: false, resumeAt: 0, manualRequestedAt: Date.now() } }
      : {} } }),
    scheduledTaskButtonState: () => ({ action: 'start' }),
    confirmOpenViewedTask: () => true,
    sendExtensionMessage: async (message) => { actions.push(message.type); return { ok: true } },
    renderPanel() {},
  })
  vm.runInContext(`${definition}\nglobalThis.stopWaiting = stopScheduledWaitingTask`, context)
  assert.equal(await context.stopWaiting('likes-posts', false), true)
  assert.deepEqual(actions, ['xrc-task-manual-start'])
  assert.equal(context.taskSchedule.items['likes-posts'].manualStopped, false)
  assert.equal(context.taskSchedule.items['likes-posts'].resumeAt, 0)

  context.confirmOpenViewedTask = () => false
  actions.length = 0
  assert.equal(await context.stopWaiting('likes-posts', false), true)
  assert.deepEqual(actions, [])
  assert.match(context.state.status, /已取消开启/)

  context.scheduledTaskButtonState = () => ({ action: 'focus' })
  context.sendTaskMessage = async (type) => { actions.push(type); return { ok: true } }
  context.loadOpenTaskTabs = async () => {}
  context.TASK_MODE_LABELS = { 'likes-posts': '点赞帖子' }
  assert.equal(await context.stopWaiting('likes-posts', false), true)
  assert.equal(actions.at(-1), 'xrc-task-open')

  context.scheduledTaskButtonState = () => ({ action: 'inspect' })
  context.openScheduleBoard = (mode) => { actions.push(`inspect:${mode}`) }
  assert.equal(await context.stopWaiting('likes-posts', false), true)
  assert.equal(actions.at(-1), 'inspect:likes-posts')
  assert.match(context.state.status, /排班未改变/)

  context.readRuntimeMessage = async () => { throw new Error('后台暂不可用') }
  assert.equal(await context.stopWaiting('likes-posts', false), true)
  assert.match(context.state.status, /无法确认后台任务状态/)
})

test('starting the inspected reply targets that task while another task owns the shared tab', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const toggle = source.match(/  async function onToggle\(\{ scheduledStart = false, requestedMode = "", kolLaunchHandle = "" \} = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(toggle)
  const requested = []
  const context = vm.createContext({
    state: { running: false, loopPromise: null },
    keepSpectatorOnOwner: async () => false,
    validTaskKey: (mode) => mode,
    currentTaskKey: () => 'likes-replies',
    stopScheduledWaitingTask: async (mode, localActive) => {
      requested.push({ mode, localActive })
      return true
    },
  })
  vm.runInContext(`${toggle}\nglobalThis.toggle = onToggle`, context)
  await context.toggle({ requestedMode: 'notifications' })
  assert.deepEqual(requested, [{ mode: 'notifications', localActive: false }])
  assert.match(source, /else onToggle\(\{ requestedMode \}\)/)
  assert.match(source, /toggleLikes\(\{ requestedMode: viewTaskKey\(\) \}\)/)
  assert.match(source, /onPosterToggle\(\{ requestedMode: viewTaskKey\(\) \}\)/)
})

test('a stopped task start button remains clickable while another task is running', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function syncScheduledTaskButton\(button, mode, localActive\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const context = vm.createContext({
    isTaskActionBusy: () => false,
    scheduledTaskButtonState: () => ({ label: '已停止 · 立即开启当前任务', title: '启动', action: 'start' }),
  })
  vm.runInContext(`${definition}\nglobalThis.syncButton = syncScheduledTaskButton`, context)
  const button = { disabled: true, dataset: {}, textContent: '', title: '' }
  context.syncButton(button, 'mutual-unfollow', false)
  assert.equal(button.disabled, false)
  assert.equal(button.dataset.xrcScheduledAction, 'start')
})

test('failed manual Following scan releases the shared slot even when alert storage fails', async () => {
  const source = await readFile(new URL('background.js', extensionDir), 'utf8')
  const start = source.indexOf('async function completeUnfollowScanFailure(sender, message) {')
  const end = source.indexOf('async function removeRuntimeTab(', start)
  assert.ok(start >= 0 && end > start)
  const plan = { enabled: true, current: 'mutual-unfollow', manualFocusMode: 'mutual-unfollow',
    workTabId: 7, startedAt: 1, accountHandle: 'tuaran', items: { 'mutual-unfollow': {} } }
  let inactive = false
  let ticks = 0
  const context = vm.createContext({
    readTaskSchedule: async () => plan, saveTaskSchedule: async () => {}, recordScheduleSegment: () => {},
    updatePluginRuntime: async (message) => { inactive = message.mode === 'mutual-unfollow' && message.active === false },
    recordExecutionAlert: async () => { throw new Error('storage offline') },
    tickTaskSchedule: async () => { ticks += 1 },
  })
  vm.runInContext(`let scheduleWork = Promise.resolve();\n${source.slice(start, end)}`, context)
  await context.completeUnfollowScanFailure({ tab: { id: 7 } }, { reason: 'X 列表重试耗尽', attempts: 3 })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(plan.current, '')
  assert.equal(plan.manualFocusMode, '')
  assert.ok(plan.items['mutual-unfollow'].resumeAt > Date.now())
  assert.equal(inactive, true)
  assert.equal(ticks, 1)
})

test('stopped manual unfollow candidates remain exportable as JSON', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  async function exportUnfollowReview\([\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  let exportedBlob
  let download
  const state = { mutual: { running: false }, status: '' }
  const context = vm.createContext({
    mutualApi: { loadUnfollowReview: async () => ({ running: false, unfollowReview: [{ handle: 'saved1', reason: 'notFollowingBack', addedAt: 1 }] }) },
    state, currentAccountHandle: () => 'tuaran', lastKnownAccountHandle: '', renderPanel: () => {},
    URL: { createObjectURL(blob) { exportedBlob = blob; return 'blob:test' }, revokeObjectURL() {} },
    Blob, Date,
    document: { createElement() { return { click() { download = { href: this.href, name: this.download } } } } },
    window: { setTimeout() {} },
  })
  vm.runInContext(`${definition}\nglobalThis.exportList = exportUnfollowReview`, context)
  await context.exportList()
  assert.match(download.name, /x-unfollow-review-tuaran-/)
  const payload = JSON.parse(await exportedBlob.text())
  assert.equal(payload.items[0].handle, 'saved1')
  assert.match(state.status, /已导出 1 个/)
  assert.match(source, /data-xrc-unfollow-export/)
})

test('a stopped reply subpage does not display or edit the running reply task state', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  assert.match(source, /const showStatus = viewingLiveReply && \(state\.running/)
  assert.match(source, /const replyActive = viewingLiveReply && Boolean\(plan/)
  assert.match(source, /const replyWait = !viewingLiveReply \|\| replyScheduleOwnsWait \? "" : replyWaitCopy\(\)/)
  const buttonDefinition = source.match(/  function setRunningButton\(button\) \{[\s\S]*?\n  \}/)?.[0]
  const paceDefinition = source.match(/  async function selectSchedulePace\(pace\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(buttonDefinition)
  assert.ok(paceDefinition)
  const button = { dataset: {}, disabled: false, title: '', textContent: '' }
  const state = { running: true, loopPromise: {}, stopping: true, schedulePace: 'medium', replyPaceBaseline: 'medium', riskCooldownUntil: Date.now() + 60000 }
  const context = vm.createContext({
    state,
    taskSchedule: { rules: { timeline: { pace: 'slow' }, notifications: { pace: 'medium' } }, sliceSeconds: 30 },
    viewAssistantMode: () => 'timeline',
    viewTaskKey: () => 'timeline',
    currentTaskKey: () => 'notifications',
    replyWaitCopy: () => { throw new Error('other task wait was read') },
    isTaskActionBusy: () => false,
    USER_STATE_LABELS: { stopped: '已停止', running: '运行中', waiting: '等待中', starting: '启动中', stopping: '正在停止' },
    formatUserStateAction: (label, action) => `${label} · ${action}`,
    syncScheduledTaskButton: () => {},
    loopApi: { scheduleProfile: (pace) => ({ id: pace }) },
    applySchedulePace: () => { throw new Error('other task pace was changed') },
    writeSaved: () => { throw new Error('other task progress was saved') },
    renderPanel: () => {},
    persistSchedulePace: () => { throw new Error('other task global pace was changed') },
    sendExtensionMessage: async ({ rules }) => ({ rules, sliceSeconds: 30 }),
  })
  vm.runInContext(`${buttonDefinition}\n${paceDefinition}\nglobalThis.paintButton = setRunningButton; globalThis.selectPace = selectSchedulePace`, context)
  context.paintButton(button)
  assert.equal(button.textContent, '已停止 · 点击启动')
  assert.equal(button.disabled, false)
  await context.selectPace('fast')
  assert.equal(context.taskSchedule.rules.timeline.pace, 'fast')
  assert.equal(context.taskSchedule.rules.notifications.pace, 'medium')
  assert.equal(state.schedulePace, 'medium')
})

test('running reply speed change asks first and applies the new plan without losing completed replies', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  async function selectSchedulePace\(pace\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const state = {
    running: true, loopPromise: {}, stopping: false, schedulePace: 'turbo',
    completedRounds: 4, pageCount: 18, total: 100, errors: 2, replyPaceBaseline: 'turbo',
    riskCooldownUntil: Date.now() + 60000,
  }
  let confirmed = false
  let saves = 0
  const context = vm.createContext({
    state,
    taskSchedule: { rules: { timeline: { pace: 'turbo' } }, sliceSeconds: 30 },
    viewTaskKey: () => 'timeline',
    currentTaskKey: () => 'timeline',
    TASK_MODE_LABELS: { timeline: '评论首页' },
    pluginConfirm: async () => confirmed,
    loopApi: {
      scheduleProfile: (pace) => ({ id: pace, label: pace === 'slow' ? '慢' : '超快' }),
      createRunPlan: () => ({ pace: 'slow', rounds: 2, roundTargets: [3, 3], total: 6 }),
    },
    boundaryPlanKey: () => 1,
    applySchedulePace: (pace) => { state.schedulePace = pace },
    writeSaved: () => { saves += 1 },
    renderPanel: () => {},
    persistSchedulePace: async () => {},
    sendExtensionMessage: async ({ rules }) => ({ rules, sliceSeconds: 30 }),
  })
  vm.runInContext(`${definition}\nglobalThis.selectPace = selectSchedulePace`, context)
  await context.selectPace('slow')
  assert.equal(state.schedulePace, 'turbo')
  assert.equal(saves, 0)
  confirmed = true
  await context.selectPace('slow')
  assert.equal(state.schedulePace, 'slow')
  assert.equal(state.replyPaceBaseline, 'slow')
  assert.equal(state.completedRounds, 1)
  assert.equal(state.pageCount, 18)
  assert.equal(state.total, 100)
  assert.ok(state.riskCooldownUntil > Date.now())
  assert.equal(context.taskSchedule.rules.timeline.pace, 'slow')
  assert.equal(saves, 1)
})

test('inspecting another task keeps the live runtime mode and only changes the view', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helpers = [
    source.match(/  function validAssistantMode\(value\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function validTaskKey\(value\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function mutualTaskKey\(mode = state\.mutualMode\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function currentTaskKey\(\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function anyLocalTaskRunning\(\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function viewTaskKey\(\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function viewAssistantMode\(\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function assistantModeForTask\(mode\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function isPosterMode\(mode = state\.assistantMode\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function openTaskSubpage\(mode\) \{[\s\S]*?\n  \}/)?.[0],
  ].join('\n')
  assert.match(source, /Body visibility follows the inspected card/)
  assert.match(source, /do not hijack the live runtime assistantMode|Only retarget the runtime assistant/)
  assert.ok(helpers.includes('viewAssistantMode') && helpers.includes('openTaskSubpage'))
  const session = new Map()
  const context = vm.createContext({
    ASSISTANT_MODES: new Set(['timeline', 'notifications', 'likes-posts', 'likes-replies', 'mutual', 'poster', 'poster-premium']),
    PANEL_ID: 'x-reply-clipboard-panel',
    state: { assistantMode: 'poster', mutualMode: 'unfollow', poster: { running: true }, running: false, loopPromise: null },
    likeState: { running: false, stopping: false },
    selectedTaskMode: 'poster',
    deskHome: true,
    sessionStorage: {
      setItem(key, value) { session.set(key, String(value)) },
      getItem(key) { return session.has(key) ? session.get(key) : null },
    },
    document: { querySelector() { return null }, getElementById() { return null } },
    postApi: { setPostKind() { context.kindSet = true } },
    renderPanel() { context.rendered = true },
    refreshScheduleView() { return Promise.resolve() },
    taskBodySelector(mode) { return mode },
  })
  vm.runInContext(`${helpers}\nglobalThis.open = openTaskSubpage; globalThis.viewMode = viewAssistantMode; globalThis.viewKey = viewTaskKey; globalThis.liveKey = currentTaskKey`, context)
  context.open('notifications')
  assert.equal(context.deskHome, false)
  assert.equal(context.selectedTaskMode, 'notifications')
  assert.equal(context.viewMode(), 'notifications')
  assert.equal(context.viewKey(), 'notifications')
  assert.equal(context.state.assistantMode, 'poster')
  assert.equal(context.liveKey(), 'poster')
  assert.equal(context.rendered, true)
  assert.equal(session.get('xrcSelectedTaskMode'), 'notifications')
  assert.equal(session.get('xrcDeskHome'), '0')
})

test('inspecting another follow task preserves the running follow task and scrolls its own detail', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const names = ['validAssistantMode', 'validTaskKey', 'validMutualMode', 'mutualTaskKey', 'currentTaskKey',
    'anyLocalTaskRunning', 'viewTaskKey', 'viewAssistantMode', 'assistantModeForTask', 'isPosterMode',
    'taskBodySelector', 'openTaskSubpage']
  const definitions = names.map((name) => source.match(new RegExp(`  function ${name}\\([^]*?\\n  \\}`))?.[0])
  assert.ok(definitions.every(Boolean))
  const state = { assistantMode: 'mutual', mutualMode: 'followBack', mutual: { running: true, mode: 'followBack' } }
  const session = new Map()
  const context = vm.createContext({
    state, likeState: { running: false, stopping: false }, taskSchedule: { enabled: true, current: 'mutual-followBack' },
    selectedTaskMode: 'mutual-followBack', deskHome: false,
    ASSISTANT_MODES: new Set(['timeline', 'notifications', 'likes-posts', 'likes-replies', 'mutual', 'poster', 'poster-premium']),
    PANEL_ID: 'x-reply-clipboard-panel',
    sessionStorage: { setItem(key, value) { session.set(key, value) } },
    document: { querySelector() { return null }, getElementById() { return null } },
    renderPanel() {}, refreshScheduleView() { return Promise.resolve() },
  })
  vm.runInContext(`${definitions.join('\n')}\nglobalThis.open = openTaskSubpage; globalThis.live = currentTaskKey; globalThis.view = viewTaskKey; globalThis.body = taskBodySelector`, context)
  context.open('mutual-unfollow')
  assert.equal(context.view(), 'mutual-unfollow')
  assert.equal(context.live(), 'mutual-followBack')
  assert.equal(state.mutualMode, 'followBack')
  assert.equal(context.body(context.view()), '.xrc-mutual-body')
  assert.equal(session.get('xrcSelectedTaskMode'), 'mutual-unfollow')
})

test('a reserved schedule slot waits until its page confirms the loop', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const waitInfo = source.match(/  function scheduledWaitInfo\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const notice = source.match(/  function taskScheduleNotice\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(overview && waitInfo && notice)
  const now = Date.now()
  const context = vm.createContext({
    FLOW_TASKS: [['timeline', '评论帖子'], ['notifications', '回复评论'], ['mutual-unfollow', '清理未回关'], ['mutual-followBack', '回关粉丝'], ['poster', '纯文字帖'], ['poster-premium', '精品发帖'], ['likes-posts', '点赞帖子'], ['likes-replies', '点赞评论']],
    FLOW_STALE_MS: 90000,
    taskSchedule: { enabled: true, current: 'timeline', items: { timeline: { reason: '等待后台调度' } } },
    pluginRuntime: { tasks: {} },
    formatClock: () => '01:00',
    waitHeadline: (prefix, ms) => ms > 0 ? `${prefix} · 约 1 分 0 秒` : prefix,
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${overview}\n${waitInfo}\n${notice}\nglobalThis.overview = flowTaskOverview; globalThis.notice = taskScheduleNotice`, context)
  const result = context.overview({ tasks: {} }, now)
  assert.equal(result.tasks.find((task) => task.key === 'timeline').status, 'waiting')
  assert.equal(result.tasks.find((task) => task.key === 'notifications').status, 'waiting')
  assert.equal(context.notice('timeline', now).title, '启动中')
  context.pluginRuntime.tasks.timeline = { phase: 'running', updatedAt: now }
  assert.equal(context.overview({ tasks: context.pluginRuntime.tasks }, now).tasks.find((task) => task.key === 'timeline').status, 'running')
  assert.equal(context.notice('timeline', now), null)
  context.taskSchedule.items.timeline.resumeAt = now + 60000
  context.pluginRuntime.tasks.timeline = { phase: 'paused', updatedAt: now, waitUntil: now + 60000 }
  assert.equal(context.overview({ tasks: context.pluginRuntime.tasks }, now).tasks.find((task) => task.key === 'timeline').status, 'waiting')
  assert.match(context.notice('timeline', now).detail, /到期后自动继续/)
})

test('a live reply loop stays running when storage still says the task is starting', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const desk = source.match(/  function deskPluginRuntime\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(overview && desk)
  const runtimeGet = backgroundSource.match(/if \(message\?\.type === "xrc-runtime-get"\) \{[\s\S]*?\n    \}/)?.[0]
  assert.ok(runtimeGet)
  assert.doesNotMatch(runtimeGet, /verifyTaskRuntime/)
  const now = Date.now()
  const context = vm.createContext({
    FLOW_TASKS: [['timeline', '评论首页'], ['notifications', '评论回复']],
    FLOW_STALE_MS: 90000,
    taskSchedule: { enabled: true, current: 'timeline', rules: { timeline: { enabled: true }, notifications: { enabled: true } }, items: {} },
    pluginRuntime: { tasks: { timeline: { phase: 'starting', updatedAt: now, detail: '等待执行页回报启动结果' } } },
    spectatorTab: false,
    currentTaskKey: () => 'timeline',
    currentTaskPhase: () => 'running',
    currentTaskDetail: () => '从首页推荐顶部开始，向下评论',
    currentTaskWaitUntil: () => 0,
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${overview}\n${desk}\nglobalThis.painted = () => flowTaskOverview(deskPluginRuntime())`, context)
  const painted = context.painted()
  assert.equal(painted.tasks.find((task) => task.key === 'timeline').status, 'running')
  assert.match(painted.text, /1 项运行中/)
  context.currentTaskPhase = () => ''
  context.pluginRuntime = { tasks: { timeline: { phase: 'starting', updatedAt: now } } }
  assert.equal(context.painted().tasks.find((task) => task.key === 'timeline').status, 'waiting')
})

test('waiting copy explains queue, platform cooldown, and fixed posting slot', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  const definition = source.match(/  function scheduledWaitInfo\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const now = Date.now()
  const context = vm.createContext({
    FLOW_STALE_MS: 90 * 1000,
    FLOW_TASKS: [['timeline', '评论帖子'], ['notifications', '回复评论'], ['poster-premium', '精品发帖']],
    taskSchedule: { current: 'timeline', items: {}, timeline: { future: [] } },
    pluginRuntime: { tasks: { timeline: { phase: 'running' } } },
  })
  vm.runInContext(`${definition}\nglobalThis.waitInfo = scheduledWaitInfo`, context)
  const queued = context.waitInfo('notifications', now)
  assert.equal(queued.label, '排队中')
  assert.equal(queued.waitingFor, '评论帖子')
  context.taskSchedule.items.notifications = { reason: 'X 提示疑似自动化，第 2 次冷却后自动重试', resumeAt: now + 60000 }
  const limited = context.waitInfo('notifications', now)
  assert.equal(limited.label, 'X 限制冷却')
  assert.equal(limited.detail, 'X 提示疑似自动化，第 2 次冷却后自动重试')
  assert.equal(limited.remaining, 60000)
  context.taskSchedule.items.timeline = { reason: 'X 提示疑似自动化，评论三项共用冷却', resumeAt: now + 10 * 60000 }
  context.pluginRuntime.tasks.timeline = { phase: 'starting', detail: '正在装载执行页' }
  context.taskSchedule.startedAt = now - 30000
  assert.equal(context.waitInfo('timeline', now).kind, 'cooldown')
  assert.equal(context.waitInfo('timeline', now).remaining, 10 * 60000)
  context.taskSchedule.items.timeline = {}
  context.taskSchedule.timeline.future = [{ mode: 'poster-premium', readyAt: now + 3600000 }]
  assert.equal(context.waitInfo('poster-premium', now).label, '等待卡片档位')
  context.pluginRuntime.tasks.timeline = { phase: 'starting' }
  context.taskSchedule.startedAt = now - 30000
  const starting = context.waitInfo('timeline', now)
  assert.equal(starting.kind, 'starting')
  assert.equal(starting.label, '正在启动')
  assert.equal(starting.detail, '等待执行页回报启动结果')
  context.pluginRuntime.tasks.timeline = { phase: 'stopped', detail: '已看完最近 4 小时的回复，本次确认 0 条', updatedAt: now }
  const finished = context.waitInfo('timeline', now)
  assert.equal(finished.kind, 'next-run')
  assert.equal(finished.label, '本次已完成')
  assert.match(finished.detail, /4 小时/)
  assert.equal(starting.remaining, 60000)
  context.pluginRuntime.tasks.timeline.detail = '正在装载执行页'
  context.taskSchedule.items.timeline = { resumeAt: now + 20000 }
  assert.equal(context.waitInfo('timeline', now).detail, '正在装载执行页')
  context.taskSchedule.startedAt = 0
  assert.equal(context.waitInfo('timeline', now).remaining, 0)
  assert.match(css, /xrc-task-schedule-notice\[data-state="waiting"\] strong::before/)
  assert.match(css, /prefers-reduced-motion: reduce/)
})

test('timeline startup copy names the current step and explains the recovery countdown', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const waitInfo = source.match(/  function scheduledWaitInfo\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const startupCopy = source.match(/  function confirmingStartCopy\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(waitInfo && startupCopy)
  const now = Date.now()
  const context = vm.createContext({
    taskSchedule: { enabled: true, current: 'timeline', startedAt: now - 30000,
      items: { timeline: { recoveryAttempts: 1, reloadAttempts: 1, lastStartError: '执行页未确认' } }, timeline: { future: [] } },
    pluginRuntime: { tasks: { timeline: { phase: 'starting', detail: '正在装载执行页' } } },
    FLOW_STALE_MS: 90000,
    formatCountdown: () => '1 分钟',
  })
  vm.runInContext(`${waitInfo}\n${startupCopy}\nglobalThis.copy = confirmingStartCopy`, context)
  const copy = context.copy('timeline', now)
  assert.match(copy, /已重启 1 次/)
  assert.match(copy, /当前步骤：正在装载执行页/)
  assert.match(copy, /1 分钟后再次检查/)
  assert.match(copy, /重启满 3 次后跳过这项任务/)
})

test('comment status shows the real restriction deadline before startup confirmation', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const waitInfo = source.match(/  function scheduledWaitInfo\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const startupCopy = source.match(/  function confirmingStartCopy\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(waitInfo && startupCopy)
  const now = Date.now()
  const context = vm.createContext({
    taskSchedule: { enabled: true, current: 'timeline', startedAt: now - 30000,
      items: { timeline: { reason: 'X 提示疑似自动化，评论三项共用冷却', resumeAt: now + 10 * 60000 } }, timeline: { future: [] } },
    pluginRuntime: { tasks: { timeline: { phase: 'starting', detail: '正在装载执行页' } } },
    FLOW_STALE_MS: 90000,
    formatCountdown: () => '10 分钟',
  })
  vm.runInContext(`${waitInfo}\n${startupCopy}\nglobalThis.copy = confirmingStartCopy`, context)
  assert.match(context.copy('timeline', now), /X 提示疑似自动化.*剩余 10 分钟.*其他可运行任务继续排班/)
  assert.doesNotMatch(context.copy('timeline', now), /正在装载执行页|90/)
})

test('schedule card notes separate concise status from scheduling parameters', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helpers = [
    source.match(/  const DEFAULT_SCHEDULE_PRIORITY = Object\.freeze\(\{[\s\S]*?\}\);/)?.[0],
    source.match(/  function schedulePriorityFor\(mode, rule\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function schedulePriorityLabel\(priority\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function scheduleWindowLabel\(window\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function schedulePaceLabel\(minGapMs\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function isRedundantScheduleDetail\(label, detail\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function joinScheduleFields\(entries\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function formatScheduleCardNote\(task, wait\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function formatDeskPastNote\(latest\) \{[\s\S]*?\n  \}/)?.[0],
    source.match(/  function formatDeskDispatchNote\(\{ nextEntry, preview, waitMs \}\) \{[\s\S]*?\n  \}/)?.[0],
  ].join('\n')
  assert.doesNotMatch(helpers.match(/function formatScheduleCardNote[\s\S]*?\n  \}/)?.[0] || '', /优先级/)
  assert.match(helpers, /function formatDeskPastNote/)
  assert.match(helpers, /function formatDeskDispatchNote/)
  const context = vm.createContext({
    taskSchedule: { manualFocusMode: '' },
    formatClock: (ms) => ms === 60000 ? '01:00' : '00:00',
    formatCountdown: () => '13 分 14 秒',
    formatScheduleTime: () => '10/29 08:59',
    taskActionCount: () => '0 条帖子',
    TASK_MODE_LABELS: { timeline: '评论帖子', poster: '纯文字帖' },
  })
  vm.runInContext(`${helpers}\nglobalThis.format = formatScheduleCardNote; globalThis.pastNote = formatDeskPastNote; globalThis.dispatchNote = formatDeskDispatchNote`, context)
  const task = { reason: '', rule: { priority: 9, window: 'all', minGapMs: 0 } }
  assert.equal(
    context.format(task, { label: 'X 限制冷却', detail: '到期自动重试', remaining: 60000 }),
    'X 限制冷却 · 剩余 01:00'
  )
  assert.equal(
    context.format(task, { label: 'X 限制冷却', detail: '风控等待中', remaining: 60000 }),
    'X 限制冷却 · 剩余 01:00'
  )
  assert.equal(
    context.format({ ...task, rule: { priority: 5, window: 'all', minGapMs: 0 } }, { label: '排队中', waitingFor: '评论帖子', detail: '当前项结束后自动轮到', remaining: 0 }),
    '等待「评论帖子」完成'
  )
  assert.equal(
    context.format(task, { label: '本次已完成', detail: '等待下次排班', remaining: 60000 }),
    '等待下次排班 · 剩余 01:00'
  )
  assert.equal(
    context.format(task, { label: '本次已完成', detail: '本次 5 轮已完成，等待下次排班', remaining: 60000 }),
    '等待下次排班 · 剩余 01:00'
  )
  assert.equal(context.format({ ...task, reason: '名单为空，请先配置' }, null), '名单为空，请先配置')
  assert.equal(context.format({ ...task, rule: { ...task.rule, enabled: false } }, null), '可添加到排班')
  assert.equal(
    context.pastNote({ mode: 'poster', startedAt: 1, endedAt: 1, actions: 0, reason: '风控等待中' }),
    '起止：10/29 08:59–10/29 08:59｜完成：0 条帖子｜说明：风控等待中'
  )
  assert.equal(
    context.dispatchNote({
      nextEntry: { mode: 'timeline', status: 'scheduled', readyAt: 2 },
      preview: {},
      waitMs: 451000,
    }),
    '下一：评论帖子｜剩余：约 13 分 14 秒｜预计：10/29 08:59'
  )
})

test('comment, like and poster handoff wait for the target loop before reporting success', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const start = source.match(/  async function startLaunchedTask\(launch\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(start)
  const likeState = { running: false, status: '点赞任务待命' }
  const state = {
    running: false, loopPromise: null, status: '评论任务待命',
    poster: { running: false, status: '发帖任务待命' },
    mutual: { running: false, status: '回关任务待命', mode: '' },
  }
  let releaseLike
  let releasePoster
  let releaseMutual
  const context = vm.createContext({
    likeState, state,
    toggleLikes: async (options) => {
      assert.equal(options.scheduledStart, true)
      await new Promise((resolve) => { releaseLike = resolve })
      likeState.running = true
    },
    onPosterToggle: async (options) => {
      assert.equal(options.scheduledStart, true)
      await new Promise((resolve) => { releasePoster = resolve })
      state.poster.running = true
    },
    onToggle: async (options) => {
      assert.equal(options.scheduledStart, true)
      state.running = true
    },
    onMutualAction: async (mode, options) => {
      assert.equal(options.scheduledStart, true)
      assert.equal(mode, 'followBack')
      await new Promise((resolve) => { releaseMutual = resolve })
      state.mutual.running = true
      state.mutual.mode = mode
    },
    isPosterMode: (mode) => mode === 'poster' || mode === 'poster-premium',
    pendingMutualAutostart: false,
  })
  vm.runInContext(`${start}\nglobalThis.startLaunchedTask = startLaunchedTask`, context)
  let settled = false
  const likeStart = context.startLaunchedTask({ start: true, assistantMode: 'likes-posts' }).then(() => { settled = true })
  await Promise.resolve()
  assert.equal(settled, false)
  releaseLike()
  await likeStart
  assert.equal(likeState.running, true)
  const postStart = context.startLaunchedTask({ start: true, assistantMode: 'poster-premium' })
  await Promise.resolve()
  assert.equal(state.poster.running, false)
  releasePoster()
  await postStart
  assert.equal(state.poster.running, true)
  state.poster.running = false
  context.onPosterToggle = async () => {}
  await assert.rejects(context.startLaunchedTask({ start: true, assistantMode: 'poster' }), /发帖任务待命/)
  await context.startLaunchedTask({ start: true, assistantMode: 'timeline' })
  assert.equal(state.running, true)
  state.running = false
  context.onToggle = async () => {}
  await assert.rejects(context.startLaunchedTask({ start: true, assistantMode: 'timeline' }), /评论任务待命/)
  settled = false
  const mutualStart = context.startLaunchedTask({ start: true, assistantMode: 'mutual', mutualMode: 'followBack' }).then(() => { settled = true })
  await Promise.resolve()
  assert.equal(settled, false)
  releaseMutual()
  await mutualStart
  assert.equal(state.mutual.running, true)
  state.mutual.running = false
  context.onMutualAction = async () => {}
  await assert.rejects(context.startLaunchedTask({ start: true, assistantMode: 'mutual', mutualMode: 'followBack' }), /回关任务待命/)
})

test('scheduled starts bypass manual waiting-button actions', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const likeToggle = source.match(/  async function toggleLikes\(\{ scheduledStart = false, requestedMode = "" \} = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  const posterToggle = source.match(/  async function onPosterToggle\(\{ scheduledStart = false, requestedMode = "" \} = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(likeToggle && posterToggle)
  assert.match(source, /async function onToggle\(\{ scheduledStart = false, requestedMode = "", kolLaunchHandle = "" \} = \{\}\)/)
  assert.match(source, /async function onMutualAction\(mode, \{ scheduledStart = false \} = \{\}\)/)
  assert.match(source, /if \(!scheduledStart && await stopScheduledWaitingTask\(mutualTaskKey\(mode\)/)
  assert.match(source, /await onMutualAction\(launch\.mutualMode, \{ scheduledStart: true \}\)/)
  assert.match(source, /if \(!state\.running\) await onToggle\(\{ scheduledStart: true \}\)/)
  const likeState = { running: false }
  const state = { poster: { running: false }, aiKey: 'test-key', riskPaused: true, posterPace: 'medium' }
  let manualActions = 0
  let starts = 0
  const context = vm.createContext({
    likeState, state,
    currentTaskKey: () => 'likes-posts', posterTaskKey: () => 'poster', posterKindFromMode: () => 'normal', validTaskKey: () => '',
    stopScheduledWaitingTask: async () => { manualActions += 1; return true },
    resumeManuallyStoppedTask: async () => { manualActions += 1; return false },
    getLikeController: () => ({ start() { likeState.running = true; starts += 1 } }),
    postApi: { setPostKind() {}, start() { state.poster.running = true; starts += 1 } },
    flushConfigSave: async () => true, loadAiSettings: async () => {}, modelReady: () => true,
    isTaskUnlimited: () => false,
    registerCurrentTaskTab() {}, updatePosterState() {}, renderPanel() {},
  })
  vm.runInContext(`${likeToggle}\n${posterToggle}\nglobalThis.startLike = toggleLikes; globalThis.startPoster = onPosterToggle`, context)
  await context.startLike({ scheduledStart: true })
  await context.startPoster({ scheduledStart: true })
  assert.equal(starts, 2)
  assert.equal(manualActions, 0)
})

test('handoff cannot report running from another task while the target is idle', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const handoff = source.match(/  async function handoffInPageTask\(mode\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(handoff)
  const state = { running: true, loopPromise: null, mutual: { running: false }, poster: { running: false } }
  const context = vm.createContext({
    state, likeState: { running: false, stopping: false }, deskHome: false, selectedTaskMode: 'notifications',
    launchFromMode: () => ({ taskKey: 'likes-posts', assistantMode: 'likes-posts', start: true }),
    pathReadyForTask: () => true,
    pruneState: { running: false, stopping: false },
    articleState: { running: false, stopping: false },
    forwardState: { running: false, stopping: false },
    communityState: { running: false, stopping: false },
    currentTaskKey: () => 'timeline', stopLocalTasks: () => { state.running = false },
    sessionStorage: { setItem() {} },
    applyTaskTitle() {}, registerCurrentTaskTab: async () => {},
    startLaunchedTask: async () => {}, renderPanel() {}, currentTaskPhase: () => '',
  })
  vm.runInContext(`${handoff}\nglobalThis.handoff = handoffInPageTask`, context)
  const result = await context.handoff('likes-posts')
  assert.equal(result.ok, false)
  assert.match(result.error, /任务未能启动/)
  assert.equal(context.deskHome, false)
  assert.equal(context.selectedTaskMode, 'notifications')
})

test('all seven task panels show the same blocked state with a readable reason', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const overview = source.match(/  function flowTaskOverview\(runtime, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const readable = source.match(/  function readableTaskLimitReason\(reason\) \{[\s\S]*?\n  \}/)?.[0]
  const notice = source.match(/  function taskScheduleNotice\(mode, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(overview && readable && notice)
  const modes = ['timeline', 'notifications', 'mutual-unfollow', 'mutual-followBack', 'poster', 'poster-premium', 'likes-posts', 'likes-replies']
  const context = vm.createContext({
    FLOW_TASKS: modes.map((mode) => [mode, mode]), FLOW_STALE_MS: 90000,
    taskSchedule: { enabled: true, items: Object.fromEntries(modes.map((mode) => [mode, { blocked: true, reason: 'risk-blocked' }])) },
    pluginRuntime: { tasks: {} }, formatClock: () => '01:00',
    waitHeadline: (prefix, ms) => ms > 0 ? `${prefix} · 约 1 分 0 秒` : prefix,
  })
  vm.runInContext(`${USER_STATE_HELPERS}\n${overview}\n${readable}\n${notice}\nglobalThis.notice = taskScheduleNotice`, context)
  for (const mode of modes) {
    const result = context.notice(mode)
    assert.equal(result.status, 'blocked')
    assert.match(result.title, /需处理.*连续受限/)
    assert.match(result.detail, /疑似自动化或账号受限/)
    assert.doesNotMatch(result.detail, /risk-blocked/)
  }
  const paint = source.match(/  function paintTaskScheduleNotice\(panel = document\.getElementById\(PANEL_ID\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(paint)
  const title = { textContent: '' }
  const detail = { textContent: '' }
  const element = { hidden: true, dataset: {}, querySelector: (selector) => selector === 'strong' ? title : detail }
  context.state = { assistantMode: 'timeline' }
  context.deskHome = false
  context.selectedTaskMode = 'timeline'
  context.currentTaskKey = () => 'timeline'
  context.viewTaskKey = () => context.selectedTaskMode || context.currentTaskKey()
  context.viewAssistantMode = () => context.viewTaskKey()
  vm.runInContext(`function isPosterMode(mode) { const current = mode === undefined ? state.assistantMode : mode; return current === "poster" || current === "poster-premium"; }\n${paint}\nglobalThis.paintNotice = paintTaskScheduleNotice`, context)
  context.paintNotice({ querySelector: () => element })
  assert.equal(element.hidden, false)
  assert.equal(element.dataset.state, 'blocked')
  assert.match(title.textContent, /需处理/)
  assert.match(detail.textContent, /疑似自动化或账号受限/)
  context.taskSchedule.accountHandle = 'alpha'
  context.currentAccountHandle = () => 'beta'
  const foreign = context.notice('timeline')
  assert.equal(foreign.status, 'stopped')
  assert.doesNotMatch(foreign.detail, /连续受限|已重启/)
  assert.match(foreign.detail, /登录账号已切换.*重新确认排班/)
  context.currentAccountHandle = () => 'alpha'
  context.taskSchedule.items.timeline.reason = '已重启 3 次，已跳过这项任务'
  const restart = context.notice('timeline')
  assert.match(restart.title, /启动未确认/)
  assert.doesNotMatch(restart.title, /连续受限/)
  assert.equal((source.match(/data-xrc-button-note hidden/g) || []).length, 13)
  assert.doesNotMatch(source, /data-xrc-task-schedule-notice/)
  assert.match(source, /info\.status !== "waiting"/)
  assert.match(source, /paintTaskScheduleNotice\(panel\)/)
  assert.match(source, /openScheduleDesk\(/)
  assert.match(source, /void refreshScheduleView\(\)/)
  assert.match(source, /function scheduleButtonOwnsWait\(/)
  assert.match(source, /replyScheduleOwnsWait && isRiskOrCooldownStatusCopy/)
  assert.match(source, /Do not embed a frozen countdown here/)
})

test('unfinished custom model guide opens model settings and focuses its endpoint field', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function openModelSettingsForKey\(panel(?:, [^\)]*)?\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  let focused = 0
  const panel = { querySelector(selector) {
    assert.equal(selector, '[data-xrc-custom-base-url]')
    return { focus() { focused += 1 } }
  } }
  const context = vm.createContext({
    state: { panelView: 'collapsed', running: false, total: 0 },
    configOpen: false, configPage: 'other', monitorOpen: true, reportOpen: true,
    toolboxOpen: true, hubOpen: true,
    writeSaved() {}, syncConfigMenu() {}, syncMonitorMenu() {}, syncReportPage() {},
    syncToolboxMenu() {}, syncHubPage() {}, renderPanel() {},
  })
  vm.runInContext(`${definition}\nglobalThis.open = openModelSettingsForKey`, context)
  context.open(panel)
  assert.equal(context.configOpen, true)
  assert.equal(context.configPage, 'model')
  assert.equal(context.state.panelView, 'normal')
  assert.equal(focused, 1)
  assert.doesNotMatch(source, /data-xrc-ai-key|xrc-deepseek-global-token/)
})

test('manual restart clears only the selected task stop and restriction flags', async () => {
  const originalChrome = globalThis.chrome
  let schedule = { enabled: false, current: '', items: {
    'likes-posts': { manualStopped: true, blocked: true, resumeAt: 30000, limitedStreak: 3 },
    poster: { resumeAt: 60000, reason: '等待发帖' },
  } }
  globalThis.chrome = {
    storage: { local: {
      async get() { return { xrcTaskSchedule: schedule } },
      async set(value) { schedule = value.xrcTaskSchedule },
    } },
    alarms: { async create() {} },
  }
  try {
    const result = await background.markManualTaskStart('likes-posts')
    assert.equal(result.ok, true)
    assert.equal(schedule.items['likes-posts'].manualStopped, false)
    assert.equal(schedule.items['likes-posts'].blocked, false)
    assert.equal(schedule.items['likes-posts'].resumeAt, 0)
    assert.equal(schedule.items['likes-posts'].limitedStreak, 0)
    assert.ok(schedule.items['likes-posts'].manualRequestedAt > 0)
    assert.equal(schedule.manualFocusMode, 'likes-posts')
    assert.deepEqual(schedule.items.poster, { resumeAt: 60000, reason: '等待发帖' })
  } finally {
    globalThis.chrome = originalChrome
  }
})

test('a manually started task leads while ready, yields during its wait, and releases on manual stop', async () => {
  const originalChrome = globalThis.chrome
  const now = Date.now()
  let schedule = { enabled: false, current: '', items: {
    notifications: {}, timeline: { manualRequestedAt: now - 1000 },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: key === 'xrcTaskSchedule' ? schedule : undefined } },
    async set(value) { if (value.xrcTaskSchedule) schedule = value.xrcTaskSchedule },
  } }, alarms: { async create() {} } }
  try {
    await background.markManualTaskStart('notifications')
    assert.equal(schedule.manualFocusMode, 'notifications')
    assert.equal(schedule.items.timeline.manualRequestedAt, 0)
    const runningPlan = { ...schedule, enabled: true, items: { ...schedule.items, notifications: { ...schedule.items.notifications, resumeAt: 0 } } }
    assert.deepEqual(background.dueTaskModes(runningPlan, now).map(String), ['notifications'])
    runningPlan.rules = { notifications: { enabled: false } }
    assert.deepEqual(background.dueTaskModes(runningPlan, now).map(String), ['notifications'])
    assert.equal(background.scheduleTimeline(runningPlan, now).future.find((entry) => entry.mode === 'notifications').status, 'ready')
    runningPlan.items.notifications.resumeAt = now + 60000
    assert.ok(background.dueTaskModes(runningPlan, now).includes('timeline'))
    assert.notEqual(background.scheduleTimeline(runningPlan, now).future.find((entry) => entry.mode === 'timeline').status, 'held')
    assert.equal(background.scheduledManualFocusMode(runningPlan, now + 60001), 'notifications')
    schedule = { ...runningPlan, enabled: false }
    await background.markManualTaskStop('notifications')
    assert.equal(schedule.manualFocusMode, '')
    assert.ok(background.dueTaskModes({ ...schedule, enabled: true }, now).includes('timeline'))
  } finally {
    globalThis.chrome = originalChrome
  }
})

test('a finished manual task no longer holds the queue or shows the manual-priority notice', async () => {
  const now = Date.now()
  const plan = { enabled: true, current: '', manualFocusMode: 'mutual-unfollow',
    items: { 'mutual-unfollow': { resumeAt: now + 60000, reason: '扫描完成' } },
    rules: { notifications: { enabled: true, window: 'all' } } }
  assert.equal(background.scheduledManualFocusMode(plan, now), '')
  assert.ok(background.dueTaskModes(plan, now).includes('notifications'))
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const deferred = source.match(/  function scheduleManualFocusDeferred\(now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const dispatch = source.match(/  function formatDeskDispatchNote\(\{ nextEntry, preview, waitMs \}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(deferred && dispatch)
  const context = vm.createContext({ taskSchedule: plan, TASK_MODE_LABELS: { notifications: '评论回复' },
    formatCountdown: () => '1 分钟', joinScheduleFields: (entries) => entries.map((entry) => entry.join('：')).join(' · ') })
  vm.runInContext(`${deferred}\n${dispatch}\nglobalThis.deferred = scheduleManualFocusDeferred; globalThis.note = formatDeskDispatchNote`, context)
  assert.equal(context.deferred(now), true)
  assert.doesNotMatch(context.note({ nextEntry: { mode: 'notifications' }, preview: {}, waitMs: 0 }), /手动任务优先/)
})

test('legacy like cooldowns based on old alerts are rechecked after update', async () => {
  const originalChrome = globalThis.chrome
  const schedule = { enabled: true, current: '', items: {
    'likes-posts': { blocked: true, limitedStreak: 3, resumeAt: 9999999, reason: 'automation-restricted' },
    'likes-replies': { resumeAt: 9999999, reason: 'X 点赞次数受限' },
    poster: { resumeAt: 9999999, reason: '等待发帖' },
  } }
  globalThis.chrome = { storage: { local: {
    async get() { return { xrcTaskSchedule: schedule } },
    async set(value) { Object.assign(schedule, value.xrcTaskSchedule) },
  } } }
  try {
    const migrated = await background.readTaskSchedule()
    assert.equal(migrated.likeDetectionVersion, 2)
    for (const mode of ['likes-posts', 'likes-replies']) {
      assert.equal(migrated.items[mode].resumeAt, 0)
      assert.equal(migrated.items[mode].limitedStreak, 0)
      assert.equal(migrated.items[mode].blocked, false)
    }
    assert.deepEqual(migrated.items.poster, schedule.items.poster)
  } finally {
    globalThis.chrome = originalChrome
  }
})

test('scheduled post risk cooldown reports waiting even before the next post deadline', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function currentTaskPhase\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const context = vm.createContext({
    state: { assistantMode: 'poster', poster: { running: true, stopping: false, nextPostAt: 0, riskCooldownUntil: Date.now() + 600000 } },
  })
  vm.runInContext(`function isPosterMode(mode) { const current = mode === undefined ? state.assistantMode : mode; return current === "poster" || current === "poster-premium"; }\n${definition}\nglobalThis.phase = currentTaskPhase`, context)
  assert.equal(context.phase(), 'paused')
})

test('background status reports resident recovery as waiting but manual stops as idle', async () => {
  const source = await readFile(new URL('background.js', extensionDir), 'utf8')
  const provider = source.match(/globalThis\.XrcCommunityReceipt\?\.setRuntimeProvider\(async \(\) => \{[\s\S]*?\n\}\);/)?.[0]
  const waitReason = source.match(/function isScheduleWaitReason\(reason\) \{[\s\S]*?\n\}/)?.[0]
  assert.ok(provider && waitReason)
  let readStatus
  const context = vm.createContext({
    globalThis: { XrcCommunityReceipt: { setRuntimeProvider(callback) { readStatus = callback } } },
    RUNTIME_REPORT_MODES: ['timeline', 'notifications', 'likes-posts', 'poster'],
    readSharedFollowTodayCount: async () => 0,
    RUNTIME_REPORT_STALE_MS: 90_000,
    MAX_TASK_PRIORITY: 10,
    SCHEDULE_PRIORITY_HINT: '按队列轮转；旧优先级分数不影响排班',
    RESIDENT_TASKS: ['timeline', 'notifications'],
    QUEUED_TASKS: ['poster'],
    TASK_TITLE_LABELS: { timeline: '评论帖子', notifications: '回复评论', 'likes-posts': '点赞帖子', poster: '纯文字帖' },
    defaultTaskPriority: (mode) => ({ notifications: 9, timeline: 8, poster: 6, 'likes-posts': 5 }[mode] || 1),
    normalizedTaskRules: () => ({
      timeline: { enabled: true, priority: 8 },
      notifications: { enabled: true, priority: 9 },
      'likes-posts': { enabled: true, priority: 5 },
      poster: { enabled: true, priority: 6 },
    }),
    normalizedSliceSeconds: (value) => [20, 30, 45].includes(Number(value)) ? Number(value) : 30,
    readableLimitCode: (reason) => reason === 'risk-blocked' ? 'X 提示疑似自动化或账号受限' : String(reason || ''),
    STARTING_GRACE_MS: 90_000,
    scheduleTimeline: () => ({ history: [], future: [{ mode: 'notifications', status: 'scheduled', readyAt: Date.now() + 60000, reason: '等待自动恢复' }] }),
    readPluginRuntime: async () => ({
      tasks: {
        // Stale runtime row must not override an explicit manual stop.
        'likes-posts': { phase: 'paused', updatedAt: Date.now(), detail: '旧等待状态' },
      },
      flow: { phase: 'running' },
    }),
    verifyTaskRuntime: async (runtime) => runtime,
    readTaskSchedule: async () => ({ enabled: true, current: '', items: {
      timeline: { manualStopped: true, reason: '已手动停止' },
      notifications: { resumeAt: Date.now() + 60000, reason: '等待自动恢复' },
      'likes-posts': { manualStopped: true, reason: '已手动停止' },
      poster: { blocked: true, reason: '连续受限' },
    }, rules: {} }),
  })
  vm.runInContext(`${waitReason}\n${provider}`, context)
  const report = await readStatus()
  assert.equal(report.phase, 'running')
  assert.equal(report.tasks.find((task) => task.mode === 'timeline').phase, 'idle')
  assert.equal(report.tasks.find((task) => task.mode === 'notifications').phase, 'paused')
  assert.equal(report.tasks.find((task) => task.mode === 'likes-posts').phase, 'idle')
  assert.match(report.tasks.find((task) => task.mode === 'likes-posts').detail, /已手动停止/)
  assert.equal(report.tasks.find((task) => task.mode === 'poster').phase, 'unknown')
  assert.equal(report.schedule.enabled, true)
  assert.equal(report.schedule.next.mode, 'notifications')
  assert.equal(report.schedule.facing.waiting, 1)
  assert.equal(report.schedule.facing.needs, 1)
  assert.equal(report.schedule.facing.stopped, 2)
})

test('starting heartbeat keeps the confirmation deadline and translates a raw limit code', async () => {
  const source = await readFile(new URL('background.js', extensionDir), 'utf8')
  const provider = source.match(/globalThis\.XrcCommunityReceipt\?\.setRuntimeProvider\(async \(\) => \{[\s\S]*?\n\}\);/)?.[0]
  const waitReason = source.match(/function isScheduleWaitReason\(reason\) \{[\s\S]*?\n\}/)?.[0]
  assert.ok(provider && waitReason)
  let readStatus
  const startedAt = Date.now() - 42000
  const context = vm.createContext({
    globalThis: { XrcCommunityReceipt: { setRuntimeProvider(callback) { readStatus = callback } } },
    RUNTIME_REPORT_MODES: ['timeline', 'poster'],
    readSharedFollowTodayCount: async () => 0,
    RUNTIME_REPORT_STALE_MS: 90_000,
    STARTING_GRACE_MS: 90_000,
    MAX_TASK_PRIORITY: 10,
    SCHEDULE_PRIORITY_HINT: '按队列轮转；旧优先级分数不影响排班',
    RESIDENT_TASKS: ['timeline'],
    QUEUED_TASKS: ['poster'],
    TASK_TITLE_LABELS: { timeline: '评论首页', poster: '热点发帖' },
    defaultTaskPriority: () => 8,
    normalizedTaskRules: () => ({
      timeline: { enabled: true, priority: 8 },
      poster: { enabled: true, priority: 7 },
    }),
    normalizedSliceSeconds: () => 30,
    readableLimitCode: (reason) => reason === 'risk-blocked' ? 'X 提示疑似自动化或账号受限' : String(reason || ''),
    scheduleTimeline: () => ({ history: [], future: [] }),
    readPluginRuntime: async () => ({
      tasks: { timeline: { phase: 'starting', updatedAt: Date.now(), detail: '排班已占用共享页签', waitUntil: 0 } },
      flow: { phase: 'running' },
    }),
    verifyTaskRuntime: async (runtime) => runtime,
    readTaskSchedule: async () => ({
      enabled: true,
      current: 'timeline',
      startedAt,
      items: { poster: { blocked: true, reason: 'risk-blocked' } },
      rules: {},
    }),
  })
  vm.runInContext(`${waitReason}\n${provider}`, context)
  const report = await readStatus()
  const timeline = report.tasks.find((task) => task.mode === 'timeline')
  const poster = report.tasks.find((task) => task.mode === 'poster')
  assert.equal(timeline.phase, 'starting')
  assert.equal(timeline.detail, '排班已占用共享页签')
  assert.equal(timeline.waitUntil, startedAt + 90_000)
  assert.equal(poster.phase, 'unknown')
  assert.match(poster.detail, /X 提示疑似自动化或账号受限/)
  assert.doesNotMatch(poster.detail, /risk-blocked/)
})

test('global pause clears the local scheduler flag as soon as background confirms', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  async function pauseAllTasks\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const context = vm.createContext({
    flowStarting: false,
    flowStopping: false,
    taskSchedule: { enabled: true, current: 'poster', items: {} },
    pluginRuntime: { flow: { phase: 'running' }, tasks: { poster: { phase: 'paused' } } },
    state: { status: '' },
    stopLocalTasks() {}, paintFlowButton() {}, renderPanel() {},
    sendExtensionMessage: async () => ({ runtime: { flow: { phase: 'paused' }, tasks: {} } }),
  })
  vm.runInContext(`${definition}\nglobalThis.pause = pauseAllTasks; globalThis.snapshot = () => ({ schedule: taskSchedule, runtime: pluginRuntime })`, context)
  await context.pause()
  assert.equal(context.snapshot().schedule.enabled, false)
  assert.equal(context.snapshot().schedule.current, '')
  assert.equal(context.snapshot().runtime.flow.phase, 'paused')
})

test('header keeps version badge and omits the runtime status line under it', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  assert.match(source, /xrc-version-line/)
  assert.match(source, /data-xrc-version-badge/)
  assert.doesNotMatch(source, /data-xrc-stable-runtime/)
  assert.doesNotMatch(source, /function flowRuntimeLabel/)
  assert.doesNotMatch(source, /xrc-runtime-line/)
  assert.doesNotMatch(css, /xrc-runtime-line/)
})

test('header scrolls labeled version, account and clickable egress IP', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  assert.match(source, /data-xrc-egress-ip/)
  assert.match(source, /xrc-header-meta[\s\S]*?xrc-version-line[\s\S]*?data-xrc-account[\s\S]*?data-xrc-egress-ip/)
  // The brand block holds only the title plus the (hidden by default) market badge added with the EN market pool.
  assert.match(source, /<div class="xrc-brand-copy">\s*<div class="xrc-title">大互动智能体<\/div>\s*<div class="xrc-market-badge" data-xrc-market-badge hidden><\/div>\s*<\/div>/)
  assert.match(css, /\.xrc-header-ticker\s*\{[\s\S]*?animation: xrc-header-ticker-scroll/)
  assert.match(css, /\.xrc-title\s*\{[\s\S]*?font-size: 12px/)
  assert.match(source, /版本：v/)
  assert.match(source, /账号：@/)
  assert.match(source, /IP：\${egressIp}/)
  assert.match(source, /\[false, true\]\.map\(\(repeat\)/)
  assert.match(css, /to \{ transform: translateX\(-50%\); \}/)
  assert.doesNotMatch(source, /data-xrc-header-slide|xrc-header-meta-next/)
  assert.match(source, /xrc-detect-egress-ip/)
  assert.match(source, /function refreshEgressIp/)
  assert.match(source, /function paintEgressIp/)
  assert.match(css, /\.xrc-egress-ip/)
  assert.match(backgroundSource, /xrc-detect-egress-ip/)
  assert.match(backgroundSource, /async function detectEgressIp/)
  assert.equal(background.normalizeEgressIp('203.0.113.9'), '203.0.113.9')
  assert.equal(background.normalizeEgressIp('not-an-ip'), '')
  const ok = await background.detectEgressIp(async () => ({
    ok: true,
    async json() { return { ip: '198.51.100.24' } },
  }))
  assert.deepEqual(ok, { ok: true, ip: '198.51.100.24', source: 'ipify' })
  const fallback = await background.detectEgressIp(async (url) => {
    if (String(url).includes('ipify')) throw new Error('ipify down')
    return { ok: true, async text() { return 'fl=1\nip=2001:db8::1\n' } }
  })
  assert.deepEqual(fallback, { ok: true, ip: '2001:db8::1', source: 'cloudflare-trace' })
})

test('panel theme uses data-theme tokens and a scoped controller', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  const themeSource = await readFile(new URL('panelTheme.js', extensionDir), 'utf8')
  const manifest = JSON.parse(await readFile(new URL('manifest.json', extensionDir), 'utf8'))
  const scripts = manifest.content_scripts[3].js
  assert.ok(scripts.indexOf('panelTheme.js') < scripts.indexOf('content.js'))
  assert.match(source, /data-xrc-theme-toggle/)
  assert.match(source, /XrcPanelTheme/)
  assert.match(source, /xrc-mark-img/)
  assert.match(source, /extensionIconUrl\(48\)/)
  assert.match(source, /icons\/icon\$\{size\}\.png/)
  assert.match(source, /data-xrc-account/)
  assert.match(source, /class="xrc-brand-copy"/)
  assert.match(css, /\.xrc-mark-img/)
  assert.match(css, /\.xrc-brand-copy/)
  assert.ok(manifest.web_accessible_resources[0].resources.includes('icons/icon48.png'))
  assert.match(themeSource, /STORAGE_KEY = "xrcPanelTheme"/)
  assert.match(themeSource, /data-theme/)
  assert.match(css, /#x-reply-clipboard-panel\[data-theme="dark"\]/)
  assert.match(css, /--xrc-elevated:/)
  assert.match(css, /--xrc-home-bg:\s*rgba\(8, 12, 18, 0\.92\)/)
  assert.match(css, /background: var\(--xrc-elevated\)/)
  assert.match(css, /\[data-theme="dark"\] \.xrc-live-tabs \[role="tab"\]\.is-active/)
  assert.match(css, /--xrc-category: #5ee4c4/)
  assert.match(css, /--xrc-muted: #c5ced6/)
  assert.match(source, /xrc-mark-img/)
  assert.match(source, /extensionIconUrl\(48\)/)
  assert.match(source, /icons\/icon\$\{size\}\.png/)
  assert.match(source, /data-xrc-account/)
  assert.match(source, /class="xrc-brand-copy"/)
  assert.match(css, /\.xrc-mark-img/)
  assert.match(css, /\.xrc-brand-copy/)
  assert.ok(manifest.web_accessible_resources[0].resources.includes('icons/icon48.png'))
  assert.doesNotMatch(css, /@media \(prefers-color-scheme: dark\)/)
})

test('limit observations retain per-account windows and deduplicate receipts', async () => {
  const stored = {}
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const base = Date.now() - 20000
    const samples = [
      { id: 'success-001', task: 'timeline-reply', result: 'success', occurredAt: base - 1800000 },
      { id: 'success-002', task: 'notification-reply', result: 'success', occurredAt: base - 240000 },
      { id: 'success-003', task: 'post-like', result: 'success', occurredAt: base - 120000 },
      { id: 'limited-001', task: 'timeline-reply', result: 'limited', occurredAt: base, errorCode: 'risk-blocked' },
    ]
    for (const event of samples) await receipt.recordLimitObservation(event, 'alpha')
    await receipt.recordLimitObservation(samples[0], 'alpha')
    await receipt.recordLimitObservation({ id: 'success-004', task: 'timeline-reply', result: 'success', occurredAt: base - 60000 }, 'beta')
    const analysis = receipt.analyzeLimitObservations(await receipt.limitObservations(), 'alpha')
    assert.equal(analysis.events, 4)
    assert.equal(analysis.replySamples.length, 1)
    assert.deepEqual([analysis.replySamples[0].in10m, analysis.replySamples[0].in30m, analysis.replySamples[0].in1h, analysis.replySamples[0].in24h], [1, 2, 2, 2])
    assert.equal(analysis.replySamples[0].lastGapMs, 240000)
    assert.equal(analysis.replySamples[0].recentMedianGapMs, 1560000)
  } finally { delete globalThis.chrome }
})

test('merge account data consolidates legacy default logs into the active handle', async () => {
  const stored = {
    xrcDailyReports: [
      { date: '2026-10-16', accountHandle: 'default', counts: { comments: 2, likes: 1 }, eventIds: ['old-1'], updatedAt: 10 },
      { date: '2026-10-16', accountHandle: 'tarsixseveneig1', counts: { comments: 3, likes: 4 }, eventIds: ['new-1'], updatedAt: 20 },
    ],
    xrcLimitObservations: [{ id: 'old-limit', accountHandle: 'default', task: 'timeline-reply', result: 'limited', at: 10 }],
    xrcCommunityReport: { accountHandle: 'default', queue: [{ id: 'old-event', accountHandle: 'default' }] },
  }
  const previousChrome = globalThis.chrome
  globalThis.chrome = { storage: { local: {
    async get(keys) {
      const list = Array.isArray(keys) ? keys : [keys]
      return Object.fromEntries(list.map((key) => [key, stored[key]]))
    },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const result = await receipt.mergeAccountData('default', 'tarsixseveneig1')
    assert.equal(result.changed, true)
    assert.deepEqual(stored.xrcDailyReports[0].counts, {
      comments: 5, timelineComments: 0, notificationComments: 0,
      likes: 5, follows: 0, unfollows: 0, followBacks: 0, posts: 0,
      kolComments: 0, prunes: 0, replyPrunes: 0, articleDrafts: 0, siteForwards: 0, communityShares: 0,
    })
    assert.equal(stored.xrcDailyReports[0].accountHandle, 'tarsixseveneig1')
    assert.equal(stored.xrcLimitObservations[0].accountHandle, 'tarsixseveneig1')
    assert.equal(stored.xrcCommunityReport.accountHandle, 'tarsixseveneig1')
    assert.equal(stored.xrcCommunityReport.queue[0].accountHandle, 'tarsixseveneig1')
  } finally { globalThis.chrome = previousChrome }
})

test('daily report totals combine local days and accounts without changing the selected day', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function sumDailyCounts\(reports\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const context = vm.createContext({ REPORT_METRICS: ['comments', 'likes', 'follows', 'unfollows', 'followBacks'] })
  vm.runInContext(`${definition}\nglobalThis.sum = sumDailyCounts`, context)
  const reports = [
    { date: '2026-10-13', accountHandle: 'a', counts: { comments: 2, likes: 3, follows: 1 } },
    { date: '2026-10-14', accountHandle: 'a', counts: { comments: 4, likes: 5, unfollows: 2 } },
    { date: '2026-10-14', accountHandle: 'b', counts: { comments: 7, followBacks: 3 } },
  ]
  const plain = (value) => JSON.parse(JSON.stringify(value))
  assert.deepEqual(plain(context.sum(reports)), { comments: 13, likes: 8, follows: 1, unfollows: 2, followBacks: 3 })
  assert.deepEqual(plain(context.sum(reports.filter((row) => row.date === '2026-10-14'))), { comments: 11, likes: 5, follows: 0, unfollows: 2, followBacks: 3 })
  assert.deepEqual(plain(context.sum(reports.filter((row) => row.date === '2026-10-14' && row.accountHandle === 'a'))), { comments: 4, likes: 5, follows: 0, unfollows: 2, followBacks: 0 })
})

test('daily receipts keep per-task counts and split the three posting modes', async () => {
  const previousChrome = globalThis.chrome
  const stored = {}
  globalThis.chrome = { storage: { local: {
    async get(keys) {
      const list = Array.isArray(keys) ? keys : [keys]
      return Object.fromEntries(list.map((key) => [key, stored[key]]))
    },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const events = [
      { task: 'post-like', targetId: 'liked-post' },
      { task: 'reply-like', targetId: 'liked-reply' },
      { task: 'tweet-post', postKind: 'normal', targetId: 'normal-post' },
      { task: 'tweet-post', postKind: 'premium', targetId: 'premium-post' },
      { task: 'tweet-post', postKind: 'x', targetId: 'x-post' },
      { task: 'article-draft', targetId: 'draft-one' },
      { task: 'reply-prune', targetId: 'deleted-reply' },
    ]
    for (const event of events) await receipt.accept({ ...event, result: 'success', accountHandle: 'account' })
    const [row] = stored.xrcDailyReports
    assert.equal(row.counts.likes, 2)
    assert.equal(row.counts.posts, 3)
    assert.equal(row.counts.articleDrafts, 1)
    assert.equal(row.counts.replyPrunes, 1)
    assert.deepEqual(row.taskCounts, {
      'likes-posts': 1, 'likes-replies': 1,
      poster: 1, 'poster-premium': 1, 'poster-x': 1,
      article: 1, 'prune-replies': 1,
    })
    assert.equal(row.confirmedTimesByTask['likes-posts'].length, 1)
    assert.equal(row.confirmedTimesByTask.poster.length, 1)
    assert.ok(row.confirmedTimesByTask['likes-posts'][0] > 0)
  } finally { globalThis.chrome = previousChrome }
})

test('daily backfill uploads only older reports that changed since the last upload', async () => {
  const previousChrome = globalThis.chrome
  const previousFetch = globalThis.fetch
  const nowDate = receipt.shanghaiDate()
  const stored = {
    xrcCommunityReport: { secret: 'test-secret', deviceId: 'device-12345678', accountHandle: 'account', queue: [] },
    xrcDailyReports: [
      { date: '2026-10-20', accountHandle: 'account', counts: { comments: 3 }, updatedAt: 50, uploadedAt: 100 },
      { date: '2026-10-21', accountHandle: 'account', counts: { comments: 5 }, updatedAt: 200, uploadedAt: 100 },
      { date: '2026-10-22', accountHandle: 'account', counts: { comments: 7 }, updatedAt: 300, uploadedAt: 0 },
      { date: nowDate, accountHandle: 'account', counts: { comments: 9 }, updatedAt: 400, uploadedAt: 0 },
    ],
  }
  const sent = []
  globalThis.chrome = { runtime: { getManifest: () => ({ version: '3.29.0' }) }, storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  globalThis.fetch = async (_url, options) => {
    sent.push(JSON.parse(options.body).dailyReport.date)
    return { ok: true, async json() { return { dailyReportSaved: true } } }
  }
  try {
    const result = await receipt.uploadPendingDailyReports(nowDate)
    assert.equal(result.ok, true)
    assert.equal(result.uploaded, 2)
    assert.deepEqual(sent, ['2026-10-21', '2026-10-22'])
    assert.ok(stored.xrcDailyReports[1].uploadedAt > 0)
    assert.equal(stored.xrcDailyReports[3].uploadedAt, 0)
    assert.equal((await receipt.uploadPendingDailyReports(nowDate)).uploaded, 0)
  } finally {
    globalThis.chrome = previousChrome
    globalThis.fetch = previousFetch
  }
})

test('receipt cleanHandle rejects default placeholder accounts', async () => {
  const previousChrome = globalThis.chrome
  const previousFetch = globalThis.fetch
  const stored = {
    xrcCommunityReport: { secret: 'test-secret', deviceId: 'device-12345678', accountHandle: 'tarsixseveneig1', queue: [] },
    xrcDailyReports: [{ date: '2026-10-21', accountHandle: 'default', counts: { comments: 2 }, updatedAt: 200, uploadedAt: 0 }],
  }
  const bodies = []
  globalThis.chrome = { runtime: { getManifest: () => ({ version: '3.32.16' }) }, storage: { local: {
    async get(keys) {
      const list = Array.isArray(keys) ? keys : [keys]
      return Object.fromEntries(list.map((key) => [key, stored[key]]))
    },
    async set(value) { Object.assign(stored, value) },
  } } }
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(options.body))
    return { ok: true, async json() { return { dailyReportSaved: true, commands: [] } } }
  }
  try {
    const skipped = await receipt.uploadDaily('2026-10-21', 'default')
    assert.equal(skipped.ok, false)
    assert.match(skipped.error, /账号未识别/)
    const accepted = await receipt.accept({ task: 'post-like', result: 'success', targetId: 'tweet-1', accountHandle: 'default' })
    assert.equal(accepted.ok, true)
    assert.equal(stored.xrcCommunityReport.accountHandle, 'tarsixseveneig1')
    assert.equal(stored.xrcCommunityReport.queue[0].accountHandle, '')
    await receipt.syncStatsFromBackground('tarsixseveneig1', { force: true })
    assert.equal(bodies.at(-1).accountHandle, 'tarsixseveneig1')
    assert.equal(bodies.every((body) => body.accountHandle !== 'default'), true)
  } finally {
    globalThis.chrome = previousChrome
    globalThis.fetch = previousFetch
  }
})

test('hourly stats sync uploads dirty daily reports including today', async () => {
  const previousChrome = globalThis.chrome
  const previousFetch = globalThis.fetch
  const nowDate = receipt.shanghaiDate()
  const stored = {
    xrcCommunityReport: { secret: 'test-secret', deviceId: 'device-12345678', accountHandle: 'account', queue: [] },
    xrcDailyReports: [
      { date: '2026-10-21', accountHandle: 'account', counts: { comments: 2 }, updatedAt: 200, uploadedAt: 0 },
      { date: nowDate, accountHandle: 'account', counts: { comments: 4 }, updatedAt: 400, uploadedAt: 0 },
    ],
  }
  const bodies = []
  globalThis.chrome = { runtime: { getManifest: () => ({ version: '3.32.14' }) }, storage: { local: {
    async get(keys) {
      const list = Array.isArray(keys) ? keys : [keys]
      return Object.fromEntries(list.map((key) => [key, stored[key]]))
    },
    async set(value) { Object.assign(stored, value) },
  } } }
  globalThis.fetch = async (_url, options) => {
    bodies.push(JSON.parse(options.body))
    return { ok: true, async json() { return { dailyReportSaved: true, commands: [] } } }
  }
  try {
    const monitor = await receipt.heartbeatFromBackground('account')
    assert.equal(monitor.ok, true)
    assert.equal(monitor.mode, 'monitor')
    assert.equal(bodies.every((body) => !body.dailyReport && Array.isArray(body.events) && body.events.length === 0), true)
    const result = await receipt.syncStatsFromBackground('account', { force: true })
    assert.equal(result.ok, true)
    assert.equal(result.daily.uploaded, 2)
    assert.deepEqual(bodies.filter((body) => body.dailyReport).map((body) => body.dailyReport.date), ['2026-10-21', nowDate])
    assert.ok(stored.xrcDailyReports.every((row) => row.uploadedAt > 0))
  } finally {
    globalThis.chrome = previousChrome
    globalThis.fetch = previousFetch
  }
})

test('daily report panel relies on automatic sync instead of manual upload or pull', async () => {
  const content = await readFile(new URL('content.js', extensionDir), 'utf8')
  const console_ = await readFile(new URL('../../app/(x)/x-workbench/ops/PluginConsole.jsx', extensionDir), 'utf8')
  assert.match(content, /次数统计约每小时/)
  assert.match(content, /立即更新监控状态/)
  assert.match(content, /data-xrc-community-stats-sync/)
  assert.match(content, /data-xrc-daily-schedule/)
  assert.doesNotMatch(content, /data-xrc-daily-upload(?!-|[a-z])/)
  assert.doesNotMatch(content, /data-xrc-daily-pull/)
  assert.doesNotMatch(content, /data-xrc-daily-upload-pending/)
  assert.doesNotMatch(content, /同步云端/)
  assert.doesNotMatch(content, /上传当日报告/)
  // X 的监控与排班在 X 站后台；主站后台不再保留插件监控页。
  assert.match(console_, /插件状态/)
  assert.match(console_, /排班/)
  assert.match(console_, /schedule-set/)
  assert.match(console_, /task-start/)
  assert.match(console_, /task-stop/)
  assert.match(console_, /flow-start/)
  assert.match(console_, /flow-pause/)
  assert.match(console_, /ext-update/)
  assert.match(console_, /动作明细/)
  assert.match(console_, /最近指令/)
  assert.doesNotMatch(console_, /LIVE_POLL_INTERVAL_MS/)
  assert.doesNotMatch(console_, /FULL_REFRESH_INTERVAL_MS/)
})

test('daily upload alarm starts at tomorrow 09:00 Shanghai time and retries failed uploads', async () => {
  const previousChrome = globalThis.chrome
  const previousFetch = globalThis.fetch
  const stored = {
    xrcCommunityReport: { secret: 'test-secret', deviceId: 'device-12345678', accountHandle: 'account', queue: [] },
    xrcDailyReports: [{ date: '2026-10-21', accountHandle: 'account', counts: { comments: 1 }, updatedAt: 1, uploadedAt: 0 }],
  }
  const alarms = []
  globalThis.chrome = { alarms: { async create(name, options) { alarms.push({ name, when: options.when }) } }, storage: { local: {
    async get(keys) { return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map((key) => [key, stored[key]])) },
    async set(value) { Object.assign(stored, value) },
  } } }
  globalThis.fetch = async () => ({ ok: false, status: 503 })
  try {
    assert.equal(new Date(receipt.tomorrowShanghaiNine(Date.parse('2026-10-23T00:00:00Z'))).toISOString(), '2026-10-24T01:00:00.000Z')
    const result = await receipt.installDailyUploadSchedule()
    assert.equal(result.ok, false)
    assert.equal(result.failedDate, '2026-10-21')
    assert.ok(alarms.some((alarm) => alarm.name === 'xrc-daily-upload' && alarm.when > Date.now()))
    assert.equal(stored.xrcDailyReports[0].uploadedAt, 0)
    assert.equal(stored.xrcDailyUploadSchedule.lastResult.ok, false)
  } finally {
    globalThis.chrome = previousChrome
    globalThis.fetch = previousFetch
  }
})

test('cumulative report counts use one decimal only when needed and keep exact daily counts', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function formatCompactCount\(value\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const context = vm.createContext({})
  vm.runInContext(`${definition}\nglobalThis.compact = formatCompactCount`, context)
  for (const [value, expected] of [[0, '0'], [999, '999'], [1000, '1k'], [1099, '1k'], [1100, '1.1k'], [1204, '1.2k'], [9999, '9.9k'], [10000, '10k'], [10100, '10.1k'], [999999, '999.9k'], [1000000, '1m'], [1200000, '1.2m']]) {
    assert.equal(context.compact(value), expected)
  }
  assert.match(source, /format: formatCompactCount/)
  assert.match(source, /counts.follows \+= counts.followBacks/)
})

test('background reset clears task state while retaining API credentials and logs', async () => {
  const saved = {
    xrcAiSettings: { apiKey: 'sk-12345678', baiApiKey: 'sk-bai-test-key', mobileOfficeToken: 'office-token', replyPrompt: 'old custom prompt' },
    xrcCommunityReport: { secret: 'receipt-secret', deviceId: 'device-123', queue: [{ id: 'old-event' }] },
    xrcDailyReports: [{ date: '2026-10-15', counts: { comments: 3 } }],
    xrcLimitObservations: [{ id: 'limit-event', result: 'limited' }],
    xrcPluginRuntime: { tasks: { timeline: { tabId: 11 } } },
    xrcPosterPublishList: [{ text: 'old draft' }],
    xrcPosterHistoryV2: { published: ['old-post'] },
    'xrcAutoLikeSeen:test:posts': ['123'],
  }
  const prepared = []
  const reloaded = []
  const session = { xrcTaskTabs: { timeline: 11 }, 'xrcPendingTab:11': { mode: 'timeline' }, xrcOther: { keep: true } }
  globalThis.chrome = {
    storage: {
      local: {
        async get(keys) { return keys === null ? { ...saved } : Object.fromEntries(keys.map((key) => [key, saved[key]])) },
        async remove(keys) { for (const key of keys) delete saved[key] },
        async set(value) { Object.assign(saved, value) },
      },
      session: {
        async get() { return { ...session } },
        async remove(keys) { for (const key of keys) delete session[key] },
      },
    },
    tabs: {
      async query() { return [{ id: 11 }, { id: 22 }] },
      async sendMessage(tabId, message) { prepared.push([tabId, message.type]); return { ok: true } },
      async reload(tabId) { reloaded.push(tabId) },
    },
  }
  try {
    const result = await background.resetExtensionState({ tab: { id: 11 } })
    assert.equal(result.ok, true)
    assert.deepEqual(prepared, [[11, 'xrc-reset-prepare'], [22, 'xrc-reset-prepare']])
    assert.deepEqual(reloaded, [22])
    const resetContent = await readFile(new URL('content.js', extensionDir), 'utf8')
    assert.match(resetContent, /已重置。模型配置仍在。刷新后从默认排班重新开始。[\s\S]{0,240}location\.reload\(\)/)
    assert.match(resetContent, /xrc-notifications-background-open/)
    assert.match(resetContent, /booting: true/)
    assert.deepEqual(saved.xrcAiSettings, { apiKey: 'sk-12345678', baiApiKey: 'sk-bai-test-key', mobileOfficeToken: 'office-token', replyPrompt: 'old custom prompt' })
    assert.deepEqual(saved.xrcCommunityReport, { secret: 'receipt-secret', deviceId: 'device-123', queue: [{ id: 'old-event' }] })
    assert.deepEqual(saved.xrcDailyReports, [{ date: '2026-10-15', counts: { comments: 3 } }])
    assert.deepEqual(saved.xrcLimitObservations, [{ id: 'limit-event', result: 'limited' }])
    assert.match(saved.xrcResetEpoch, /^\d+-/)
    assert.equal(saved.xrcPluginRuntime, undefined)
    assert.equal(saved.xrcPosterPublishList, undefined)
    assert.equal(saved.xrcPosterHistoryV2, undefined)
    assert.equal(saved['xrcAutoLikeSeen:test:posts'], undefined)
    assert.equal(session.xrcTaskTabs, undefined)
    assert.equal(session['xrcPendingTab:11'], undefined)
    assert.deepEqual(session.xrcOther, { keep: true })
  } finally {
    delete globalThis.chrome
  }
})

test('task detail names the task that is actually running', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const copy = source.match(/  function occupantStatusCopy\(\{[\s\S]*?\n  function occupantStatusSuffix/)?.[0]?.replace(/\n  function occupantStatusSuffix$/, '\n')
  assert.ok(copy)
  assert.match(source, /paintTaskOccupant\(panel\)/)
  assert.match(source, /function occupantStatusSuffix\(/)
  assert.match(source, /occupantStatusSuffix\(mode, \{ running: Boolean\(runningMode\), starting, now \}\)/)
  assert.match(source, /剩余 \$\{formatClock\(wait\.remaining\)\}/)
  const context = vm.createContext({
    TASK_MODE_LABELS: { timeline: '评论首页', notifications: '评论回复' },
  })
  vm.runInContext(`${copy}\nglobalThis.copy = occupantStatusCopy`, context)
  assert.equal(context.copy({ loaded: false }), '正在运行：读取中')
  assert.equal(context.copy({ enabled: false }), '正在运行：排班已暂停')
  assert.equal(context.copy({}), '当前没有任务在执行')
  assert.equal(context.copy({ runningMode: 'timeline', currentMode: 'notifications' }), '正在运行：评论首页')
  assert.equal(context.copy({ currentMode: 'notifications', starting: true }), '正在启动：评论回复')
  assert.equal(context.copy({ currentMode: 'notifications' }), '当前占用：评论回复')
  assert.equal(context.copy({ currentMode: 'notifications', suffix: '等待下次运行 · 剩余 45:17' }), '当前占用：评论回复 · 等待下次运行 · 剩余 45:17')
  assert.equal(context.copy({ runningMode: 'timeline', suffix: '第 2 轮 · 5/35' }), '正在运行：评论首页 · 第 2 轮 · 5/35')
})

test('main flow keeps only the start and details controls', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  assert.match(source, /data-xrc-flow-start/)
  assert.match(source, /data-xrc-desk-home/)
  assert.match(source, /data-xrc-schedule-desk/)
  assert.doesNotMatch(source, /xrc-desk-legend/)
  assert.match(source, /<b>任务操作<\/b><i aria-hidden="true">›<\/i><strong data-xrc-task-subnav-label>任务<\/strong>/)
  assert.match(source, /function scrollPanelToTaskSubpage\(panel\)/)
  assert.match(source, /scrollPanelToTaskSubpage\(panel\)/)
  assert.match(source, /data-xrc-task-live-row[\s\S]{0,520}data-xrc-live-tab="now"[\s\S]{0,220}data-xrc-live-tab="next"[\s\S]{0,220}<div class="xrc-task-live-main">\s*<p class="xrc-task-live" data-xrc-task-live>正在运行：读取中<\/p>\s*<\/div>\s*<div class="xrc-task-live-actions xrc-home-actions">\s*<button type="button" class="xrc-home-action" data-xrc-open-home-task>查看详情<\/button>[\s\S]*?data-xrc-task-manual-pause>暂停任务<\/button>/)
  assert.doesNotMatch(source, /data-xrc-home-detail-label/)
  assert.match(source, /data-xrc-today-plate[\s\S]*data-xrc-today-tab="\$\{category\.id\}"[\s\S]*data-xrc-today-tasks/)
  assert.match(source, /function syncHomeTodayTabs\(/)
  assert.match(source, /homeTodayCategory = "talk"/)
  assert.doesNotMatch(source, /plateHead\("01", "今日大互动"\)|plateHead\("02", "任务详情数据"\)/)
  assert.match(source, /data-xrc-live-tab="now"[^>]*>当前正在执行<\/button>[\s\S]*data-xrc-live-tab="next"[^>]*>下一个待执行<\/button>[\s\S]*plateHead\("03", "排班与设置"\)[\s\S]*plateHead\("04", "执行报警"\)/)
  assert.match(source, /function homeLiveModes\(/)
  assert.match(source, /function nextOccupantStatusCopy\(/)
  assert.match(source, /function syncHomeLiveTabs\(/)
  assert.doesNotMatch(source, /data-xrc-home-detail[>\s]|class="[^"]*xrc-home-detail/)
  assert.match(source, /class="xrc-plate xrc-home-schedule" data-xrc-home-schedule/)
  assert.match(source, /class="xrc-plate xrc-home-alerts" data-xrc-home-alerts/)
  assert.match(source, /data-xrc-task-subnav[\s\S]{0,520}data-xrc-task-subnav-label>任务<\/strong>/)
  assert.doesNotMatch(source, /data-xrc-task-subnav[\s\S]{0,120}<b>0[45]<\/b>/)
  assert.doesNotMatch(source, /六类今天做了多少|每一项今天做了多少，可以左右滑动|绿点在跑，黄点在等，红点要处理|这一页正在执行的事|点开看这一项怎么跑/)

  assert.match(source, /class="xrc-home-action" data-xrc-schedule-open>打开看板</)
  assert.match(source, /data-xrc-docs-target="xrc-docs-flow"[^>]*>查看排班介绍</)
  assert.match(source, /class="xrc-home-action" data-xrc-alerts-open>查看详情</)
  assert.match(source, /class="xrc-home-schedule-actions xrc-home-actions"/)

  assert.match(source, /data-xrc-schedule-close/)
  assert.match(source, /data-xrc-schedule-subnav/)
  assert.match(source, /data-xrc-alerts-desk/)
  assert.match(source, /data-xrc-alerts-close/)
  assert.match(source, /function openScheduleBoard\(focusMode = ""\)/)
  assert.match(source, /function focusScheduleDeskTask\(/)
  assert.match(source, /function openAlertsBoard\(\)/)
  assert.match(source, /function scrollPanelToScheduleSubpage\(panel\)/)
  assert.match(source, /scrollPanelToScheduleSubpage\(panel\)/)
  assert.match(source, /scheduleDeskOpen \? "schedule" : alertsDeskOpen \? "alerts"/)
  assert.match(source, /<small>BOARD<\/small>\s*<strong>看板<\/strong>\s*<span data-xrc-workspace-feedback/)
  assert.match(source, /<b>执行报警<\/b><i aria-hidden="true">›<\/i><strong>报警详情<\/strong>/)
  assert.doesNotMatch(source, /排班子页|报警子页/)
  assert.match(source, /data-xrc-schedule-close aria-label="关闭看板">×<\/button>/)
  assert.match(source, /class="xrc-subpage-body xrc-schedule-desk-body"/)
  const refreshPage = source.match(/async function refreshOccupiedPage\(\) \{[\s\S]*?\n  \}/)?.[0] || ''
  assert.match(refreshPage, /type: "xrc-task-page-refresh"/)
  assert.match(refreshPage, /\["running", "starting", "occupied"\]/)
  assert.match(refreshPage, /window\.location\.reload\(\)/)
  assert.match(refreshPage, /paintRefreshFailure/)
  assert.doesNotMatch(refreshPage, /xrc-start-reload/)
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  assert.match(backgroundSource, /async function forceReloadTaskTab\(tabId, destination, currentUrl = ""\)/)
  assert.match(backgroundSource, /bypassCache: true/)
  const subnav = source.match(/<div class="xrc-task-subnav[^"]*"[\s\S]*?<\/div>/)?.[0]
  assert.ok(subnav)
  assert.match(subnav, /class="xrc-task-subnav-back xrc-subpage-back" data-xrc-desk-back[^>]*>← 返回看板<\/button>/)
  assert.doesNotMatch(subnav, /data-xrc-task-manual-pause|data-xrc-task-live|data-xrc-task-page-refresh/)
  assert.doesNotMatch(source, /class="xrc-task-back" data-xrc-desk-back/)
  assert.match(source, /type: "xrc-task-manual-stop", mode, stopTab: true/)
  assert.doesNotMatch(source, /xrc-task-docs-row/)
  assert.doesNotMatch(source, /data-xrc-reset-state|data-xrc-flow-help|data-xrc-reset-confirm/)
  assert.match(source, /data-xrc-header-reset/)
  assert.match(source, /重置本机任务记录？/)
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  assert.match(css, /\.xrc-home-action\s*\{/)
  assert.match(css, /\.xrc-live-tabs \[role="tab"\]\.is-active/)
  assert.match(css, /\.xrc-task-live-row \.xrc-task-live\s*\{[^}]*font-size: 12px;[^}]*text-overflow: ellipsis;[^}]*white-space: nowrap;/)
  assert.match(css, /\.xrc-task-live-row \.xrc-task-live::before\s*\{[^}]*display: inline-block;[^}]*vertical-align: middle;/)
  assert.match(css, /#x-reply-clipboard-panel\s*\{[^}]*max-height: min\(560px, calc\(100vh - 36px\)\);/)
  assert.match(css, /\.xrc-body\s*\{[^}]*max-height: none;[^}]*overflow: visible;/)
  assert.match(css, /backdrop-filter: blur\(22px\)/)
  assert.match(css, /\[data-desk="task"\] \.xrc-task-subnav:not\(\[hidden\]\)[\s\S]{0,480}border-radius: 14px 14px 0 0;/)
  assert.match(css, /\[data-desk="task"\] \.xrc-task-subnav:not\(\[hidden\]\)\s*\{[^}]*width: auto;[^}]*margin: 8px 12px 0;/)
  assert.match(css, /Horizontal margin must not stack with width:100%/)
  assert.match(css, /\[data-desk="task"\]\[data-view="expanded"\] \.xrc-stats\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\);/)
  assert.match(css, /\[data-desk="task"\]\[data-view="expanded"\] \.xrc-stats > \.xrc-level-card/)
  assert.match(css, /\[data-desk="task"\] \.xrc-home-schedule,\s*#x-reply-clipboard-panel\[data-desk="task"\] \.xrc-home-alerts,\s*#x-reply-clipboard-panel\[data-desk="task"\] \.xrc-today-strip,\s*#x-reply-clipboard-panel\[data-desk="task"\] \.xrc-task-live-row,\s*#x-reply-clipboard-panel\[data-desk="task"\] \.xrc-workspace-nav \{ display: none !important; \}/)
  assert.match(css, /\[data-xrc-page="schedule"\] \.xrc-today-strip,[\s\S]*?\.xrc-workspace-nav \{[\s\S]*?display: none !important;/)
  assert.match(css, /\[data-xrc-page="alerts"\] \.xrc-alerts-desk\s*\{[^}]*display: grid;/)
  assert.match(css, /\.xrc-plate-head > \.xrc-subpage-title,\s*#x-reply-clipboard-panel \.xrc-plate-head > \.xrc-task-subnav-title/)
  assert.match(css, /Beat `\.xrc-plate-head > span \{ display: grid \}`/)
  assert.match(css, /\.xrc-plate-head > \.xrc-subpage-title[\s\S]{0,260}display: inline-flex;[\s\S]{0,80}flex-direction: row;/)
  assert.match(css, /\.xrc-plate-head \.xrc-subpage-title > b[\s\S]{0,280}font-size: 15px;/)
  assert.match(css, /\.xrc-plate-head \.xrc-subpage-title > strong[\s\S]{0,200}font-size: 13px;/)
  assert.match(css, /\.xrc-subpage-title > i/)
  assert.match(css, /\.xrc-task-subnav-title > b/)
  assert.match(css, /--xrc-home-bg:\s*rgba\(255, 255, 255, 0\.92\);/)
  assert.match(css, /--xrc-subpage-bg:\s*rgba\(255, 255, 255, 0\.96\);/)
  assert.match(css, /--xrc-accent: #2563eb;/)
  assert.match(css, /\.xrc-flow-launch\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\);/)
  assert.match(source, /live\.dataset\.live/)
  assert.match(css, /\.xrc-task-live-row\s*\{[^}]*display: none;[^}]*background: var\(--xrc-plate-bg\);/)
  assert.match(css, /\.xrc-task-live-row:has\(\.xrc-task-live\[data-live="running"\]\)\s*\{[^}]*background: var\(--xrc-plate-bg\);/)
  assert.match(css, /\.xrc-task-live-row:not\(\[hidden\]\)\s*\{[^}]*display: grid;/)
  assert.match(css, /\[data-xrc-page="schedule"\] \.xrc-schedule-desk\s*\{[^}]*display: grid;/)
  assert.match(css, /\.xrc-schedule-desk-body,\s*#x-reply-clipboard-panel \.xrc-alerts-desk-body\s*\{[^}]*border-radius: 0 0 14px 14px;/)
  assert.match(css, /@keyframes xrc-live-pulse/)
  assert.match(css, /\.xrc-home-action\s*\{[^}]*border-radius: 8px;[^}]*text-decoration: none;/)
  assert.match(css, /\.xrc-home-action\.is-pause\s*\{/)
  assert.match(css, /\.xrc-subpage-back,\s*#x-reply-clipboard-panel \.xrc-task-subnav-back\s*\{/)
  assert.doesNotMatch(css, /\.xrc-home-action\.is-pause:hover[\s\S]{0,180}text-decoration: underline/)
})

test('subpage pause marks only its task and stops the active task', async () => {
  const source = await readFile(new URL('background.js', extensionDir), 'utf8')
  const definition = source.match(/async function markManualTaskStop\(mode, stopTab = false\) \{[\s\S]*?\n\}/)?.[0]
  assert.ok(definition)
  const plan = { enabled: true, current: 'timeline', items: { timeline: {}, poster: {} } }
  const stopped = []
  const suspended = []
  let ticks = 0
  const context = vm.createContext({
    FLOW_TASKS: ['timeline', 'poster'], QUEUED_TASKS: ['timeline', 'poster'],
    readTaskSchedule: async () => plan,
    readPluginRuntime: async () => ({ tasks: { timeline: { phase: 'running' } } }),
    saveTaskSchedule: async () => {},
    suspendScheduledTask: async (mode, _reason, options) => { suspended.push({ mode, keepTab: options.keepTab }); return true },
    stopAllTaskTabs: async (_reason, options) => { stopped.push(options.modes[0]) },
    recordScheduleSegment: () => {},
    tickTaskSchedule: async () => { ticks += 1 },
  })
  vm.runInContext(`${definition}\nglobalThis.pauseTask = markManualTaskStop`, context)
  await context.pauseTask('poster', true)
  assert.equal(plan.items.poster.manualStopped, true)
  assert.deepEqual(suspended, [])
  assert.deepEqual(stopped, [])
  assert.equal(plan.current, 'timeline')
  await context.pauseTask('timeline', true)
  assert.equal(plan.items.timeline.manualStopped, true)
  assert.deepEqual(suspended, [{ mode: 'timeline', keepTab: true }])
  assert.equal(plan.current, '')
  assert.equal(ticks, 1)
  plan.enabled = false
  await context.pauseTask('timeline', true)
  assert.deepEqual(stopped, ['timeline'])
  assert.equal(plan.items.timeline.manualStopped, true)
})

test('restarting one reply subpage leaves other manually paused replies paused', async () => {
  const source = await readFile(new URL('background.js', extensionDir), 'utf8')
  const definition = source.match(/async function markManualTaskStart\(mode, sender\) \{[\s\S]*?\n\}/)?.[0]
  assert.ok(definition)
  const plan = { enabled: false, current: '', items: {
    timeline: { manualStopped: true, reason: '已手动停止' },
    notifications: { manualStopped: true, reason: '已手动停止', blocked: true, recoveryAttempts: 3 },
    kol: { manualStopped: true, reason: '已手动停止' },
  } }
  const context = vm.createContext({
    FLOW_TASKS: ['timeline', 'notifications', 'kol'], REPLY_TASKS: ['timeline', 'notifications', 'kol'],
    readTaskSchedule: async () => plan, saveTaskSchedule: async () => {}, clearSharedReplyRisk: () => {},
  })
  vm.runInContext(`${definition}\nglobalThis.startTask = markManualTaskStart`, context)
  await context.startTask('notifications')
  assert.equal(plan.items.notifications.manualStopped, false)
  assert.equal(plan.items.notifications.recoveryAttempts, 0)
  assert.equal(plan.items.timeline.manualStopped, true)
  assert.equal(plan.items.kol.manualStopped, true)
})

test('KOL profile pages can start in place and repeated reply startup failures stop retrying', async () => {
  const content = await readFile(new URL('content.js', extensionDir), 'utf8')
  const ready = content.match(/  function pathReadyForTask\(mode\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(ready)
  const page = vm.createContext({
    window: { location: { pathname: '/xupaopaogm' } },
    validTaskKey: (mode) => mode,
    isPruneMode: () => false,
    currentKolHandleFromPath: (path) => path === '/xupaopaogm' ? 'xupaopaogm' : '',
  })
  vm.runInContext(`${ready}\nglobalThis.ready = pathReadyForTask`, page)
  assert.equal(page.ready('kol'), true)
  page.window.location.pathname = '/home'
  assert.equal(page.ready('kol'), false)

  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  const retry = backgroundSource.match(/function scheduledStartRetryItem\(item, mode, reason, now = Date\.now\(\)\) \{[\s\S]*?\n\}/)?.[0]
  assert.ok(retry)
  const retries = vm.createContext({ RESIDENT_RETRY_DELAYS_MS: [60000, 120000, 300000, 600000], REPLY_START_FAILURE_LIMIT: 3, REPLY_TASKS: ['timeline', 'notifications', 'kol'], TASK_TITLE_LABELS: { timeline: '评论首页', notifications: '评论回复', kol: '评论大V' } })
  vm.runInContext(`${retry}\nglobalThis.retry = scheduledStartRetryItem`, retries)
  let item = {}
  for (let i = 0; i < 3; i += 1) item = retries.retry(item, 'kol', '页内未确认', 1000)
  assert.equal(item.recoveryAttempts, 3)
  assert.equal(item.blocked, true)
  assert.equal(item.resumeAt, 0)
  assert.match(item.reason, /已停止自动重试/)
  assert.equal(item.manualRequestedAt, 0)
  let timeline = {}
  for (let i = 0; i < 3; i += 1) timeline = retries.retry(timeline, 'timeline', '页内未确认', 1000)
  assert.equal(timeline.blocked, true)
  assert.match(timeline.reason, /评论首页连续 3 次启动未确认/)
})

test('memory refresh reloads only idle registered task tabs and preserves state', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  assert.doesNotMatch(source, /data-xrc-refresh-idle-tabs/)
  const local = { xrcPluginRuntime: { tasks: { timeline: { tabId: 11, phase: 'running' } } }, xrcAutoLikeSeen: ['123'] }
  const session = { xrcTaskTabs: { timeline: 11, 'likes-posts': 22, poster: 33 } }
  const reloaded = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { return { id } },
      async reload(id) { reloaded.push(id) },
    },
  }
  try {
    const result = await background.refreshIdleTaskTabs({ tab: { id: 33 } })
    assert.deepEqual(result, { ok: true, refreshed: 1, skipped: 1, reloadCurrent: true })
    assert.deepEqual(reloaded, [22])
    assert.deepEqual(local.xrcAutoLikeSeen, ['123'])
  } finally {
    delete globalThis.chrome
  }
})

test('notification context cache drops oldest entries after 100 conversations', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function cacheNotificationContext\(id, conversation\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const context = vm.createContext({ Map, NOTIFICATION_CONTEXT_CACHE_LIMIT: 100, notificationContextCache: new Map() })
  vm.runInContext(`${helper}\nglobalThis.add = cacheNotificationContext`, context)
  for (let id = 0; id < 101; id += 1) context.add(String(id), { id })
  assert.equal(context.notificationContextCache.size, 100)
  assert.equal(context.notificationContextCache.has('0'), false)
  assert.equal(context.notificationContextCache.has('100'), true)
})

test('notification rounds advance once per inspected notification even when no reply succeeds', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function markNotificationChecked\(tweet\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const saved = []
  const state = { assistantMode: 'notifications', notificationCheckedIds: new Set(), pageCount: 0, total: 0 }
  const sandbox = vm.createContext({ state, writeSaved: (value) => saved.push(value) })
  vm.runInContext(`${helper}\nglobalThis.markChecked = markNotificationChecked`, sandbox)
  assert.equal(sandbox.markChecked({ id: '101' }), true)
  assert.equal(sandbox.markChecked({ id: '101' }), false)
  assert.equal(sandbox.markChecked({ id: '102' }), true)
  assert.equal(state.pageCount, 2)
  assert.equal(state.total, 0)
  assert.equal(saved.length, 2)
  assert.match(source, /if \(state\.assistantMode !== "notifications"\) state\.pageCount \+= 1/)
  assert.match(source, /reloadDecision\.reason === "stalled" && state\.assistantMode === "timeline"/)
  assert.match(source, /正在处理最近 \$\{notificationWindowLabel\(\)\} 的回复，已成功 \$\{state\.total\} 条/)
  assert.match(source, /正在核对\$\{scope\}内的通知原帖作者，\$\{checked\}/)
  assert.doesNotMatch(source, /正在核对第 \$\{state\.pageCount\}\/\$\{currentRoundTarget\(\)\} 条通知/)
  assert.match(source, /state\.assistantMode === "notifications" \|\| state\.pageCount < currentRoundTarget\(\)/)
})

test('settings no longer expose prompt editing fields, defaults stay in place', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  assert.doesNotMatch(source, /data-xrc-reply-timeline-prompt/)
  assert.doesNotMatch(source, /data-xrc-planner-prompt/)
  assert.doesNotMatch(source, /data-xrc-config-open="prompts"/)
  assert.doesNotMatch(source, /data-xrc-post-preset/)
  assert.match(source, /DEFAULT_REPLY_TIMELINE_PROMPT/)
  assert.match(source, /DEFAULT_POST_PREMIUM_PROMPT/)
})

test('reply-like task visits threads without liking their root posts', async () => {
  const location = { pathname: '/home' }
  const clicks = { root: 0, reply: 0 }
  const makeTweet = (id, kind) => {
    let liked = false
    const link = {
      href: `https://x.com/a/status/${id}`,
      getAttribute: () => `/a/status/${id}`,
      click: () => { location.pathname = `/a/status/${id}` },
    }
    return {
      querySelector(selector) {
        if (selector === 'time') return { closest: () => link }
        if (selector === '[data-testid="unlike"]') return liked ? {} : null
        if (selector === '[data-testid="like"]') return liked ? null : { click: () => { liked = true; clicks[kind] += 1 } }
        return null
      },
    }
  }
  const root = makeTweet('123', 'root')
  const reply = makeTweet('456', 'reply')
  const homeLink = { click: () => { location.pathname = '/home' } }
  const doc = {
    querySelector(selector) {
      if (selector === '[data-testid="primaryColumn"]') return { querySelectorAll: () => location.pathname === '/home' ? [root] : [root, reply] }
      if (selector.includes('AppTabBar_Home_Link')) return homeLink
      return null
    },
    querySelectorAll: () => [],
  }
  const saved = {}
  let limits = 0
  let controller
  controller = autoLike.createController({
    document: doc,
    window: { location, setTimeout: (callback) => { queueMicrotask(callback) }, scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    accountKey: 'test',
    target: 'replies',
    onLimit() { limits += 1 },
    onUpdate(snapshot) { if (snapshot.posts === 1) controller.stop() },
  })
  await controller.start()
  assert.deepEqual(clicks, { root: 0, reply: 1 })
  assert.deepEqual(saved['xrcAutoLikeSeen:test:replies'], ['123'])
  assert.equal(controller.snapshot().running, false)
  assert.equal(limits, 0)
})

test('post-like task stays on Home and has its own processed history', async () => {
  const location = { pathname: '/home' }
  let clicks = 0
  const link = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123', click: () => { throw new Error('must not enter thread') } }
  let liked = false
  const article = {
    querySelector(selector) {
      if (selector === 'time') return { closest: () => link }
      if (selector === '[data-testid="unlike"]') return liked ? {} : null
      if (selector === '[data-testid="like"]') return liked ? null : { click: () => { liked = true; clicks += 1 } }
      return null
    },
  }
  const saved = {}
  let controller
  controller = autoLike.createController({
    document: {
      querySelector: () => ({ querySelectorAll: () => [article] }),
      querySelectorAll: () => [],
    },
    window: { location, setTimeout: (callback) => queueMicrotask(callback), scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    accountKey: 'test',
    target: 'posts',
    onUpdate(snapshot) { if (snapshot.posts === 1) controller.stop() },
  })
  await controller.start()
  assert.equal(clicks, 1)
  assert.deepEqual(saved['xrcAutoLikeSeen:test:posts'], ['123'])
  assert.equal(location.pathname, '/home')
})

test('post likes dismiss only the X Views dialog and continue liking', async () => {
  const location = { pathname: '/home' }
  let viewsOpen = true
  let dismisses = 0
  let clickedLike = 0
  let liked = false
  const link = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123' }
  const article = { querySelector(selector) {
    if (selector === 'time') return { closest: () => link }
    if (selector === '[data-testid="unlike"]') return liked ? {} : null
    if (selector === '[data-testid="like"]') return liked ? null : { click() { assert.equal(viewsOpen, false); clickedLike += 1; liked = true } }
    return null
  } }
  const dismissButton = { textContent: 'Dismiss', click() { dismisses += 1; viewsOpen = false } }
  const views = { textContent: 'Views Times this post was seen. Dismiss', querySelectorAll: () => [dismissButton] }
  const unrelated = { textContent: 'Delete post? Dismiss', querySelectorAll: () => [{ textContent: 'Dismiss', click() { throw new Error('wrong dialog') } }] }
  const doc = {
    querySelector: () => ({ querySelectorAll: () => [article] }),
    querySelectorAll(selector) { return selector.includes('[role="dialog"]') && viewsOpen ? [unrelated, views] : [] },
  }
  let controller
  controller = autoLike.createController({
    document: doc,
    window: { location, setTimeout: (callback) => queueMicrotask(callback), scrollBy() {}, innerHeight: 700 },
    storage: { async get() { return {} }, async set() {} },
    target: 'posts',
    onUpdate(snapshot) { if (snapshot.posts === 1) controller.stop() },
  })
  await controller.start()
  assert.equal(dismisses, 1)
  assert.equal(clickedLike, 1)
  assert.equal(controller.snapshot().count, 1)
})

test('post likes finish the configured two-round run before entering the scheduler wait', async () => {
  const originalPlan = loop.createRunPlan
  const originalDelay = loop.randomCycleDelayMs
  loop.createRunPlan = () => ({ pace: 'medium', rounds: 2, roundTargets: [1, 1], total: 2 })
  loop.randomCycleDelayMs = () => 60000
  let clock = 1000
  const articles = ['101', '102'].map((id) => {
    let liked = false
    const link = { href: `https://x.com/a/status/${id}`, getAttribute: () => `/a/status/${id}` }
    return { querySelector(selector) {
      if (selector === 'time') return { closest: () => link }
      if (selector === '[data-testid="unlike"]') return liked ? {} : null
      if (selector === '[data-testid="like"]') return liked ? null : { click() { liked = true } }
      return null
    } }
  })
  let controller
  const phases = []
  try {
    controller = autoLike.createController({
      document: { querySelector: () => ({ querySelectorAll: () => articles }), querySelectorAll: () => [] },
      window: { location: { pathname: '/home' }, setTimeout(callback) { clock += 1000; queueMicrotask(callback) }, scrollBy() {}, innerHeight: 700 },
      storage: { async get() { return {} }, async set() {} },
      target: 'posts', now: () => clock,
      onUpdate(snapshot) {
        phases.push({ count: snapshot.runCount, rounds: snapshot.completedRounds, waitUntil: snapshot.cooldownUntil })
        if (snapshot.cooldownUntil > clock && snapshot.completedRounds === 2) controller.stop()
      },
    })
    await controller.start()
    assert.ok(phases.some((phase) => phase.count === 1 && phase.rounds === 1 && !phase.waitUntil))
    assert.ok(phases.some((phase) => phase.count === 2 && phase.rounds === 2 && phase.waitUntil > clock - 60000))
  } finally {
    loop.createRunPlan = originalPlan
    loop.randomCycleDelayMs = originalDelay
  }
})

test('using the panel pauses auto-like clicks while Stop remains responsive', async () => {
  const link = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123' }
  let clicks = 0
  const article = { querySelector(selector) {
    if (selector === 'time') return { closest: () => link }
    if (selector === '[data-testid="like"]') return { click() { clicks += 1 } }
    return null
  } }
  const controller = autoLike.createController({
    document: { querySelector: () => ({ querySelectorAll: () => [article] }), querySelectorAll: () => [] },
    window: { location: { pathname: '/home' }, setTimeout, scrollBy() {}, innerHeight: 700 },
    storage: { async get() { return {} }, async set() {} },
    target: 'posts',
  })
  controller.pauseForInteraction(500)
  const work = controller.start()
  controller.pauseForInteraction(500)
  await new Promise((resolve) => setTimeout(resolve, 30))
  assert.equal(clicks, 0)
  controller.stop()
  await work
  assert.equal(clicks, 0)
})

test('an unconfirmed like continues to the next post and only confirmed likes enter the daily count', async () => {
  const saved = {}
  const clicked = []
  const reported = []
  let limits = 0
  const makeTweet = (id, confirms) => {
    let liked = false
    const link = { href: `https://x.com/a/status/${id}`, getAttribute: () => `/a/status/${id}` }
    return { querySelector(selector) {
      if (selector === 'time') return { closest: () => link }
      if (selector === '[data-testid="unlike"]') return liked ? {} : null
      if (selector === '[data-testid="like"]') return { click() { clicked.push(id); liked = confirms } }
      return null
    } }
  }
  const articles = [makeTweet('123', false), makeTweet('456', true)]
  let controller
  controller = autoLike.createController({
    document: {
      querySelector: () => ({ querySelectorAll: () => articles }),
      querySelectorAll: () => [],
    },
    window: { location: { pathname: '/home' }, setTimeout: (callback) => queueMicrotask(callback), scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    target: 'posts',
    onLike(id) { reported.push(id) },
    onLimit() { limits += 1 },
    onUpdate(snapshot) { if (snapshot.posts === 2) controller.stop() },
  })
  await controller.start()
  assert.deepEqual(clicked, ['123', '456'])
  assert.deepEqual(reported, ['456'])
  assert.equal(controller.snapshot().count, 1)
  assert.equal(limits, 0)
  assert.deepEqual(saved['xrcAutoLikeSeen:default:posts'], ['123', '456'])
})

test('a like confirmed on X replacement node is counted', async () => {
  const link = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123' }
  let replacement = false
  let restricted = false
  const original = { querySelector(selector) {
    if (selector === 'time') return { closest: () => link }
    if (selector === '[data-testid="like"]') return { click() { replacement = true } }
    return null
  } }
  const updated = { querySelector(selector) {
    if (selector === 'time') return { closest: () => link }
    if (selector === '[data-testid="unlike"]') return {}
    return null
  } }
  const doc = {
    querySelector: () => ({ querySelectorAll: () => [replacement ? updated : original] }),
    querySelectorAll: () => restricted ? [{ textContent: 'rate limit' }] : [],
  }
  const saved = {}
  const reported = []
  let controller
  controller = autoLike.createController({
    document: doc,
    window: { location: { pathname: '/home' }, setTimeout: (callback) => queueMicrotask(callback), scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    target: 'posts', onLike(id) { reported.push(id) },
    onUpdate(snapshot) { if (snapshot.posts === 1) controller.stop() },
  })
  await controller.start()
  assert.deepEqual(reported, ['123'])
  assert.equal(controller.snapshot().count, 1)
})

test('an optimistic unlike with an automation toast counts neither post nor reply likes', async () => {
  for (const target of ['posts', 'replies']) {
    let clock = 1000
    let clicks = 0
    let warning = null
    let liked = false
    const reported = []
    const saved = {}
    const location = { pathname: '/home' }
    const rootLink = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123', click() { location.pathname = '/a/status/123' } }
    const replyLink = { href: 'https://x.com/b/status/456', getAttribute: () => '/b/status/456' }
    const root = { querySelector(selector) {
      if (selector === 'time') return { closest: () => rootLink }
      if (target === 'posts' && selector === '[data-testid="unlike"]') return liked ? {} : null
      if (target === 'posts' && selector === '[data-testid="like"]') return { click() { clicks += 1; liked = true; warning = { textContent: 'This request looks like it might be automated' } } }
      return null
    } }
    const reply = { querySelector(selector) {
      if (selector === 'time') return { closest: () => replyLink }
      if (selector === '[data-testid="unlike"]') return liked ? {} : null
      if (selector === '[data-testid="like"]') return { click() { clicks += 1; liked = true; warning = { textContent: 'This request looks like it might be automated' } } }
      return null
    } }
    const doc = {
      querySelector(selector) {
        if (selector === '[data-testid="primaryColumn"]') return { querySelectorAll: () => location.pathname === '/home' ? [root] : [root, reply] }
        return null
      },
      querySelectorAll: () => warning ? [warning] : [],
    }
    let controller
    controller = autoLike.createController({
      document: doc,
      window: { location, setTimeout(callback, ms) { clock += ms; queueMicrotask(callback) }, scrollBy: () => {}, innerHeight: 700 },
      storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
      target, now: () => clock,
      onLike(id) { reported.push(id) },
      onUpdate(snapshot) { if (snapshot.cooldownUntil > clock) controller.stop() },
    })
    await controller.start()
    assert.equal(clicks, 1, `${target}: one attempted click`)
    assert.equal(controller.snapshot().count, 0, `${target}: no confirmed success`)
    assert.deepEqual(reported, [], `${target}: no success receipt`)
    assert.equal(saved['xrcAutoLikeCooldownV2:default'].reason, 'automation')
  }
})

test('a visible automation toast stops new likes before they can be counted', async () => {
  const oldToast = { textContent: 'This request looks like it might be automated' }
  let liked = false
  let limits = 0
  let clock = 1000
  const link = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123' }
  const article = { querySelector(selector) {
    if (selector === 'time') return { closest: () => link }
    if (selector === '[data-testid="unlike"]') return liked ? {} : null
    if (selector === '[data-testid="like"]') return liked ? null : { click() { liked = true } }
    return null
  } }
  let controller
  controller = autoLike.createController({
    document: { querySelector: () => ({ querySelectorAll: () => [article] }), querySelectorAll: () => [oldToast] },
    window: { location: { pathname: '/home' }, setTimeout(callback, ms) { clock += ms; queueMicrotask(callback) }, scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async () => ({}), set: async () => {} },
    target: 'posts', now: () => clock, onLimit() { limits += 1 },
    onUpdate(snapshot) { if (snapshot.cooldownUntil > clock) controller.stop() },
  })
  await controller.start()
  assert.equal(liked, false)
  assert.equal(controller.snapshot().count, 0)
  assert.equal(limits, 1)
})

test('views info dialog is closed from its X button', () => {
  const clicks = []
  const close = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 12, height: 12 }),
    ownerDocument: { defaultView: { MouseEvent: class MouseEvent {}, PointerEvent: class PointerEvent {} } },
    dispatchEvent() {},
    click() { clicks.push('close') }
  }
  const dismiss = { textContent: 'Dismiss', click() { clicks.push('dismiss') } }
  const dialog = {
    textContent: 'Views Times this post was seen. To learn more, visit the Help Center.',
    querySelector: (selector) => selector.includes('aria-label="Close"') ? close : null,
    querySelectorAll: () => [dismiss]
  }
  assert.equal(autoLike.dismissViewsDialog({ querySelectorAll: () => [dialog] }), true)
  assert.deepEqual(clicks, ['close'])
  assert.equal(autoLike.dismissViewsDialog({ querySelectorAll: () => [{ textContent: 'Reply to this post' }] }), false)
})

test('old warnings and extension panel text do not count as fresh like restrictions', () => {
  const panelAlert = { textContent: 'X 提示疑似自动化', closest: () => ({}) }
  const hiddenAlert = { textContent: 'rate limit', hidden: true }
  const oldToast = { textContent: 'This request looks like it might be automated' }
  const doc = { querySelectorAll: () => [panelAlert, hiddenAlert, oldToast] }
  assert.equal(autoLike.restrictionKind(doc), 'automation')
  assert.equal(autoLike.restrictionKind(doc, new Map([[oldToast, oldToast.textContent]])), '')
  assert.equal(autoLike.restrictionKind({ querySelectorAll: () => [{ textContent: 'Please wait and try again later' }] }), '')
})

test('a persistent X warning triggers cooldown without attempting two more likes', async () => {
  let clock = 1000
  let clicks = 0
  let limits = 0
  const oldToast = { textContent: 'This request looks like it might be automated' }
  const articles = ['123', '456'].map((id) => {
    const link = { href: `https://x.com/a/status/${id}`, getAttribute: () => `/a/status/${id}` }
    return { querySelector(selector) {
      if (selector === 'time') return { closest: () => link }
      if (selector === '[data-testid="like"]') return { click() { clicks += 1 } }
      return null
    } }
  })
  const saved = {}
  let controller
  controller = autoLike.createController({
    document: { querySelector: () => ({ querySelectorAll: () => articles }), querySelectorAll: () => [oldToast] },
    window: { location: { pathname: '/home' }, setTimeout(callback, ms) { clock += ms; queueMicrotask(callback) }, scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    now: () => clock, target: 'posts', onLimit() { limits += 1 },
    onUpdate(snapshot) { if (snapshot.cooldownUntil > clock) controller.stop() },
  })
  await controller.start()
  assert.equal(clicks, 0)
  assert.equal(limits, 1)
  assert.equal(saved['xrcAutoLikeCooldownV2:default'].reason, 'automation')
})

test('like count limit cools down, preserves history, then resumes without a rapid retry', async () => {
  let clock = 1000
  let limitUntil = 0
  let likes = 0
  let liked = false
  const saved = {}
  const updates = []
  const limits = []
  const link = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123' }
  const article = { querySelector(selector) {
    if (selector === 'time') return { closest: () => link }
    if (selector === '[data-testid="unlike"]') return liked ? {} : null
    if (selector === '[data-testid="like"]') return liked ? null : { click() {
      likes += 1
      if (likes === 1) limitUntil = clock + 600
      else liked = true
    } }
    return null
  } }
  const doc = {
    querySelector: () => ({ querySelectorAll: () => [article] }),
    querySelectorAll: () => clock < limitUntil ? [{ textContent: 'Rate limit exceeded' }] : [],
  }
  let controller
  controller = autoLike.createController({
    document: doc,
    window: { location: { pathname: '/home' }, setTimeout(callback, ms) { clock += ms; queueMicrotask(callback) }, scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    accountKey: 'a', target: 'posts', now: () => clock, rateLimitCooldowns: [1000],
    onLimit(account, target, kind) { limits.push([account, target, kind]) },
    onUpdate(snapshot) { updates.push(snapshot.status); if (snapshot.posts === 1) controller.stop() },
  })
  await controller.start()
  assert.equal(likes, 2)
  assert.equal(controller.snapshot().count, 1)
  assert.equal(saved['xrcAutoLikeCooldownV2:a'].retries, 1)
  assert.deepEqual(saved['xrcAutoLikeSeen:a:posts'], ['123'])
  assert.ok(updates.some((status) => /已结束本次轮次；冷却后重新排班/.test(status)))
  assert.deepEqual(limits, [['a', 'posts', 'rate-limited']])
})

test('repeated like rate limits extend the cooldown without rapidly retrying', async () => {
  let clock = 1000
  const saved = {}
  let warning = null
  const link = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123' }
  const article = { querySelector(selector) {
    if (selector === 'time') return { closest: () => link }
    if (selector === '[data-testid="like"]') return { click() { warning = { textContent: 'You have exceeded your limit' } } }
    return null
  } }
  let controller
  controller = autoLike.createController({
    document: { querySelector: () => ({ querySelectorAll: () => [article] }), querySelectorAll: () => warning ? [warning] : [] },
    window: { location: { pathname: '/home' }, setTimeout(callback, ms) { clock += ms; queueMicrotask(callback) }, scrollBy: () => {} },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    accountKey: 'a', target: 'posts', now: () => clock, rateLimitCooldowns: [10, 20, 30],
    onUpdate(snapshot) { if (snapshot.rateLimitRetries === 4 && snapshot.cooldownUntil > clock) controller.stop() },
  })
  await controller.start()
  assert.match(controller.snapshot().status, /已停止自动点赞/)
  assert.equal(controller.snapshot().rateLimitRetries, 4)
  assert.equal(saved['xrcAutoLikeCooldownV2:a'].until - saved['xrcAutoLikeCooldownV2:a'].lastLimitedAt, 24 * 60 * 60 * 1000)
})

test('a restarted like task respects the saved account cooldown before clicking', async () => {
  let clock = 1000
  let clickedAt = 0
  let liked = false
  const saved = { 'xrcAutoLikeCooldownV2:a': { until: 2000, retries: 1, lastLimitedAt: 900 } }
  const link = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123' }
  const article = { querySelector(selector) {
    if (selector === 'time') return { closest: () => link }
    if (selector === '[data-testid="unlike"]') return liked ? {} : null
    if (selector === '[data-testid="like"]') return liked ? null : { click() { clickedAt = clock; liked = true } }
    return null
  } }
  let controller
  controller = autoLike.createController({
    document: { querySelector: () => ({ querySelectorAll: () => [article] }), querySelectorAll: () => [] },
    window: { location: { pathname: '/home' }, setTimeout(callback, ms) { clock += ms; queueMicrotask(callback) }, scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    accountKey: 'a', target: 'posts', now: () => clock,
    onUpdate(snapshot) { if (snapshot.posts === 1) controller.stop() },
  })
  await controller.start()
  assert.ok(clickedAt >= 2000)
  assert.equal(controller.snapshot().count, 1)
})

test('a paused like task stops promptly without clicking another post', async () => {
  let clock = 1000
  let clicks = 0
  const saved = { 'xrcAutoLikeCooldownV2:a': { until: 3601000, retries: 1, lastLimitedAt: 900 } }
  let controller
  controller = autoLike.createController({
    document: { querySelector: () => ({ querySelectorAll: () => [{ querySelector: () => ({ click() { clicks += 1 } }) }] }), querySelectorAll: () => [] },
    window: { location: { pathname: '/home' }, setTimeout(callback, ms) { clock += ms; controller.stop(); queueMicrotask(callback) }, scrollBy: () => {} },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async () => {} },
    accountKey: 'a', target: 'posts', now: () => clock,
  })
  await controller.start()
  assert.equal(clicks, 0)
  assert.equal(controller.snapshot().running, false)
  assert.ok(clock < 3601000)
})

test('reply-like task retries a temporary thread navigation failure without stopping', async () => {
  const location = { pathname: '/home' }
  let opens = 0
  let liked = false
  const rootLink = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123', click() {
    opens += 1
    if (opens === 1) throw new Error('X page still loading')
    location.pathname = '/a/status/123'
  } }
  const replyLink = { href: 'https://x.com/b/status/456', getAttribute: () => '/b/status/456' }
  const root = { querySelector(selector) { return selector === 'time' ? { closest: () => rootLink } : null } }
  const reply = { querySelector(selector) {
    if (selector === 'time') return { closest: () => replyLink }
    if (selector === '[data-testid="unlike"]') return liked ? {} : null
    if (selector === '[data-testid="like"]') return { click() { liked = true } }
    return null
  } }
  const doc = {
    querySelector(selector) {
      if (selector === '[data-testid="primaryColumn"]') return { querySelectorAll: () => location.pathname === '/home' ? [root] : [root, reply] }
      if (selector.includes('AppTabBar_Home_Link')) return { click() { location.pathname = '/home' } }
      return null
    },
    querySelectorAll: () => [],
  }
  let controller
  controller = autoLike.createController({
    document: doc,
    window: { location, setTimeout: (callback) => queueMicrotask(callback), scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async () => ({}), set: async () => {} },
    target: 'replies',
    onUpdate(snapshot) { if (snapshot.posts === 1) controller.stop() },
  })
  await controller.start()
  assert.equal(opens, 2)
  assert.equal(controller.snapshot().count, 1)
  assert.equal(controller.snapshot().posts, 1)
})

test('auto-like cools down after an automation warning and retries when it clears', async () => {
  let clock = 1000
  let clicks = 0
  let liked = false
  let warningUntil = 0
  let warning = null
  const updates = []
  const saved = {}
  let controller
  const article = {
    querySelector(selector) {
      if (selector === 'time') return { closest: () => ({ href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123', click: () => {} }) }
      if (selector === '[data-testid="unlike"]') return liked ? {} : null
      if (selector === '[data-testid="like"]') return liked ? null : { click: () => {
        clicks += 1
        if (clicks === 1) {
          warningUntil = clock + 600
          warning = { textContent: 'This request looks like it might be automated' }
        } else liked = true
      } }
      return null
    },
  }
  const doc = {
    querySelector: () => ({ querySelectorAll: () => [article] }),
    querySelectorAll: () => clock < warningUntil ? [warning] : [],
  }
  controller = autoLike.createController({
    document: doc,
    window: { location: { pathname: '/home' }, setTimeout(callback, ms) { clock += ms; queueMicrotask(callback) }, scrollBy: () => {}, innerHeight: 700 },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    target: 'posts', now: () => clock, rateLimitCooldowns: [200],
    onUpdate(snapshot) { updates.push(snapshot.status); if (snapshot.posts === 1) controller.stop() },
  })
  await controller.start()
  assert.equal(clicks, 2)
  assert.ok(updates.some((status) => /已结束本次轮次；冷却后重新排班/.test(status)))
  assert.equal(saved['xrcAutoLikeCooldownV2:default'].reason, 'automation')
  assert.ok(saved['xrcAutoLikeCooldownV2:default'].until > 601000)
  assert.deepEqual(saved['xrcAutoLikeSeen:default:posts'], ['123'])
  assert.equal(controller.snapshot().running, false)
  assert.equal(controller.snapshot().count, 1)
})

test('an automation cooldown can be stopped without clicking a like', async () => {
  let clock = 1000
  let clicks = 0
  const saved = {}
  let warning = null
  const link = { href: 'https://x.com/a/status/123', getAttribute: () => '/a/status/123' }
  const article = { querySelector(selector) {
    if (selector === 'time') return { closest: () => link }
    if (selector === '[data-testid="like"]') return { click() { clicks += 1; warning = { textContent: 'This request looks like it might be automated' } } }
    return null
  } }
  let controller
  controller = autoLike.createController({
    document: {
      querySelector: () => ({ querySelectorAll: () => [article] }),
      querySelectorAll: () => warning ? [warning] : [],
    },
    window: { location: { pathname: '/home' }, setTimeout(callback, ms) { clock += ms; queueMicrotask(callback) }, scrollBy: () => {} },
    storage: { get: async (key) => ({ [key]: saved[key] }), set: async (value) => Object.assign(saved, value) },
    target: 'posts', now: () => clock, rateLimitCooldowns: [5000],
    onUpdate(snapshot) { if (snapshot.cooldownUntil > clock) controller.stop() },
  })
  await controller.start()
  assert.equal(clicks, 1)
  assert.equal(controller.snapshot().running, false)
  assert.equal(saved['xrcAutoLikeCooldownV2:default'].reason, 'automation')
  assert.ok(saved['xrcAutoLikeCooldownV2:default'].until > clock)
})

test('settings auto-save batches edits and flushes before a task starts', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helpers = source.match(/  function scheduleConfigSave\([\s\S]*?(?=\n  async function loadPosterPace\()/)?.[0]
  assert.ok(helpers)
  const timers = new Map()
  let nextTimer = 0
  let saves = 0
  const panel = { querySelector: () => ({ textContent: '' }) }
  const context = vm.createContext({
    Promise,
    panel,
    document: { getElementById: () => panel },
    PANEL_ID: 'x-reply-clipboard-panel',
    saveConfigForm: async () => { saves += 1; return true },
    window: {
      setTimeout(callback) { const id = ++nextTimer; timers.set(id, callback); return id },
      clearTimeout(id) { timers.delete(id) },
    },
  })
  vm.runInContext(`let configSaveTimer = 0; let configSavePromise = Promise.resolve(); ${helpers}`, context)
  vm.runInContext('scheduleConfigSave(panel); scheduleConfigSave(panel)', context)
  assert.equal(timers.size, 1)
  assert.equal(saves, 0)
  const [timerId, callback] = [...timers.entries()][0]
  timers.delete(timerId)
  callback()
  await vm.runInContext('configSavePromise', context)
  assert.equal(saves, 1)
  vm.runInContext('scheduleConfigSave(panel)', context)
  await vm.runInContext('flushConfigSave()', context)
  assert.equal(saves, 2)
  assert.equal(timers.size, 0)
})

test('PDF toolbox exports only the tweet matching the current status URL', async () => {
  const source = await readFile(new URL('tweetPdf.js', extensionDir), 'utf8')
  const makeArticle = (id, body) => ({
    querySelectorAll(selector) {
      if (selector === 'a[href*="/status/"]') return [{ href: `https://x.com/author/status/${id}`, getAttribute: () => `/author/status/${id}` }]
      return []
    },
    querySelector(selector) {
      if (selector === '[data-testid="tweetText"]') return { innerText: body }
      return null
    },
  })
  const stored = {}
  const messages = []
  const context = vm.createContext({
    URL,
    URLSearchParams,
    window: { location: { pathname: '/author/status/123', origin: 'https://x.com', href: 'https://x.com/author/status/123' } },
    document: { querySelectorAll: () => [makeArticle('456', 'other tweet'), makeArticle('123', 'correct tweet')] },
    chrome: {
      storage: { local: {
        async get(key) { return { [key]: stored[key] } },
        async set(values) { Object.assign(stored, values) },
        async remove(keys) { keys.forEach((key) => delete stored[key]) },
      } },
      runtime: { async sendMessage(message) { messages.push(message); return { ok: true } } },
    },
  })
  vm.runInContext(source, context)
  const tweet = await context.XrcTweetPdf.exportCurrent()
  assert.equal(tweet.text, 'correct tweet')
  assert.equal(tweet.sourceUrl, 'https://x.com/author/status/123')
  assert.equal(stored[messages[0].exportId].tweet.text, 'correct tweet')

  context.document.querySelectorAll = () => [makeArticle('456', 'other tweet')]
  assert.throws(() => context.XrcTweetPdf.extractTweet(), /还没找到当前这条推文/)
})

test('manual reply start is available for waits and stopped tasks, but not while stopping', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function canStartReplyNow\([\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const state = { running: true, stopping: false, riskPaused: false, reconnectAt: 0, nextCycleAt: 0, nextRoundAt: 2000, waitUntil: 0, loopPromise: null, status: '' }
  const eligible = () => vm.runInNewContext(`${helper}\ncanStartReplyNow(1000)`, { state, riskRoundAdvancing: true })
  assert.equal(eligible(), true)
  state.nextRoundAt = 0
  state.reconnectAt = 1500
  assert.equal(eligible(), true)
  state.reconnectAt = 0
  state.waitUntil = 1500
  assert.equal(eligible(), true)
  state.waitUntil = 0
  state.running = false
  state.status = '已停止'
  assert.equal(eligible(), true)
  state.status = ''
  state.riskPaused = true
  assert.equal(eligible(), true)
  state.loopPromise = {}
  assert.equal(eligible(), false)
})

test('a saved script exception is not restored as a reconnect', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function isScriptFailureReason\(reason\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const context = vm.createContext({})
  vm.runInContext(`${helper}\nglobalThis.fail = isScriptFailureReason`, context)
  assert.equal(context.fail("Cannot read properties of null (reading 'querySelector')"), true)
  assert.equal(context.fail('页面暂时不可用'), false)
  assert.match(source, /scriptFailure \? false : Boolean\(parsed\.running\)/)
  assert.match(source, /isScriptFailureReason\(message\)/)
  assert.match(source, /discardedScriptFailure/)
})

test('manual reply start clears a reconnect countdown and wakes its waiting loop', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function canStartReplyNow\([\s\S]*?\n  \}/)?.[0]
  const action = source.match(/  function startReplyNow\([\s\S]*?\n  \}/)?.[0]
  assert.ok(helper && action)
  const state = { running: true, stopping: false, riskPaused: false, reconnectAt: Date.now() + 60000, reconnectReason: '页面异常', nextCycleAt: 0, nextRoundAt: 0, waitUntil: 0, total: 3, status: '' }
  const calls = { wake: 0, saved: 0, restarted: 0 }
  const context = vm.createContext({
    state,
    Date,
    skipScheduledWait: false,
    writeSaved() { calls.saved += 1 },
    renderPanel() {},
    wakeScheduledWait() { calls.wake += 1 },
    onToggle() { calls.restarted += 1 },
  })
  vm.runInContext(`${helper}\n${action}\nstartReplyNow()`, context)
  assert.equal(state.reconnectAt, 0)
  assert.equal(state.reconnectReason, '')
  assert.equal(context.skipScheduledWait, true)
  assert.equal(calls.wake, 1)
  assert.equal(calls.saved, 1)
  state.running = false
  state.status = '已停止'
  vm.runInContext('startReplyNow()', context)
  assert.equal(calls.restarted, 1)
})

test('reply reconnect backs off quickly and caps its retry interval', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function reconnectDelay\(attempt\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const context = vm.createContext({ RECONNECT_INITIAL_MS: 2000, RECONNECT_MAX_MS: 30000 })
  vm.runInContext(helper, context)
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((attempt) => vm.runInContext(`reconnectDelay(${attempt})`, context)), [2000, 4000, 8000, 16000, 30000, 30000])
})

test('explicit in-place reconnect keeps the draft on the same X page', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  async function reconnectAndResume\([\s\S]*?(?=\n  async function waitRateLimit\()/)?.[0]
  assert.ok(helper)
  const state = { running: true, stopping: false, total: 0, pendingReply: '待重试的回复', pendingTweetId: '123', reconnectAt: 0, reconnectReason: '', status: '' }
  let reloads = 0
  let closes = 0
  const context = vm.createContext({
    state, Date, reconnectOnline: true, skipScheduledWait: false,
    reconnectDelay: () => 0, sleep: async () => {}, xIsReachable: async () => true,
    closeReplyComposer: async () => { closes += 1; return true },
    waitUntil: async () => true, transientErrorVisible: () => false,
    reloadAndResume: async () => { reloads += 1; return true },
    writeSaved() {}, renderPanel() {}, formatCountdown: () => '', reportCommunityAction() {},
  })
  vm.runInContext(helper, context)
  const result = await vm.runInContext('reconnectAndResume("X 暂时出错", { inPlace: true })', context)
  assert.equal(result, 'resume')
  assert.equal(closes, 1)
  assert.equal(reloads, 0)
  assert.equal(state.pendingReply, '待重试的回复')
  assert.equal(state.pendingTweetId, '123')
})

test('a failed X reply is recorded as skipped without increasing the success count', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  async function skipTransientReply\(tweet\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const state = { assistantMode: 'timeline', total: 34, errors: 0, pendingReply: '未发出的草稿', pendingTweetId: '456', status: '' }
  const skippedIds = new Set()
  const processedIds = new Set()
  const reports = []
  let saved
  let closes = 0
  const sandbox = vm.createContext({
    state, skippedIds, processedIds,
    replyCommunityTask: () => "timeline-reply",
    reportCommunityAction: (event) => reports.push(event),
    writeSaved: (value) => { saved = value },
    closeReplyComposer: async () => { closes += 1; return true },
    renderPanel() {},
  })
  vm.runInContext(helper, sandbox)
  assert.equal(await vm.runInContext('skipTransientReply({ id: "456" })', sandbox), true)
  assert.equal(skippedIds.has('456'), true)
  assert.equal(processedIds.has('456'), true)
  assert.equal(state.total, 34)
  assert.equal(state.pendingReply, '')
  assert.equal(state.pendingTweetId, '')
  assert.equal(state.errors, 1)
  assert.equal(closes, 1)
  assert.equal(saved.total, 34)
  assert.equal(reports[0].errorCode, 'x-transient-error')
})

test('reply submission detects an X error inside the existing composer dialog', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  async function publishReply\(composer, replyText\) \{[\s\S]*?(?=\n  async function replyOnce\()/)?.[0]
  assert.ok(helper)
  const alert = { text: '' }
  const composer = { dialog: { isConnected: true }, textbox: { isConnected: true }, submit: {} }
  let clicks = 0
  const sandbox = vm.createContext({
    state: { stopping: false },
    SUBMIT_TIMEOUT_MS: 5000, SEND_START_TIMEOUT_MS: 2500, SEND_CONFIRM_TIMEOUT_MS: 5000,
    loopApi: { composerText: () => '待发送回复', normalizePhraseText: (text) => text, isSubmitEnabled: () => true },
    ensureReplyComposerText: async () => true,
    findReplyRestrictionDialog: () => false, unavailablePostInDialog: () => false, dailyPostLimitVisible: () => false,
    transientErrorVisible: () => Boolean(alert.text),
    transientErrorNodes: () => alert.text ? [alert] : [],
    textOf: (node) => node.text,
    findDialogComposer: () => composer, waitUntil: async (predicate) => predicate(),
    successNoticeNodes: () => [], unavailablePostToasts: () => [], unavailablePostVisible: () => false,
    automationWarningNodes: () => [], duplicateReplyWarningVisible: () => false,
    realClick: () => { clicks += 1; alert.text = 'Something went wrong, but don’t fret — let’s give it another shot.' },
  })
  vm.runInContext(`${helper}\nglobalThis.publish = publishReply`, sandbox)
  assert.equal(await sandbox.publish(composer, '待发送回复'), 'transient-error')
  assert.equal(clicks, 1)
  assert.equal(await sandbox.publish(composer, '待发送回复'), 'transient-error')
  assert.equal(clicks, 1)
})

test('persistent X send errors end the reply task with a visible reason', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function endReplyTaskAfterTransientError\(message\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const state = { running: true, stopping: false, pendingReply: '未发草稿', pendingTweetId: '123', status: '' }
  let cleared = 0
  let rendered = 0
  const sandbox = vm.createContext({ state, clearSaved: () => { cleared += 1 }, renderPanel: () => { rendered += 1 } })
  vm.runInContext(`${helper}\nglobalThis.end = endReplyTaskAfterTransientError`, sandbox)
  assert.equal(sandbox.end('X 仍显示发送错误；评论任务已结束'), 'stopped')
  assert.equal(state.running, false)
  assert.equal(state.pendingReply, '')
  assert.equal(state.status, 'X 仍显示发送错误；评论任务已结束')
  assert.equal(cleared, 1)
  assert.equal(rendered, 1)
})

test('a restricted reply clears its managed draft immediately and enters a timed retry', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function applyRiskStop\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const state = { assistantMode: 'timeline', loopPromise: {}, running: true, stopping: false, riskPaused: false, riskCooldownUntil: 0, riskRetries: 0, status: '', total: 0, pendingReply: '尚未发出的回复', pendingTweetId: '123' }
  const calls = { like: 0, mutual: 0, poster: 0, canceled: 0, saved: 0 }
  const acknowledgedAutomationNotices = new WeakMap()
  const sandbox = vm.createContext({
    state, Date: { now: () => 1000 }, loopApi: { replyRiskCooldownMs: (retries) => retries * 3600000 },
    automationWarningNodes: () => [], acknowledgedAutomationNotices,
    mutualApi: { coolDownForRisk() { calls.mutual += 1 } }, postApi: { coolDownForRisk() { calls.poster += 1 } },
    prepareReplyForTabSwitch: async () => true,
    cancelActiveAiRequest() { calls.canceled += 1 }, writeSaved() { calls.saved += 1 },
    formatCountdown: () => '10:00', renderPanel() {},
  })
  vm.runInContext(`function isPosterMode(mode) { const current = mode === undefined ? state.assistantMode : mode; return current === "poster" || current === "poster-premium"; }\nlet riskRoundRequested = false;\n${helper}\nglobalThis.cool = applyRiskStop; globalThis.requested = () => riskRoundRequested`, sandbox)
  sandbox.cool()
  assert.equal(state.running, true)
  assert.equal(state.riskPaused, true)
  assert.equal(state.riskCooldownUntil, 3601000)
  assert.equal(sandbox.requested(), true)
  assert.equal(state.pendingReply, '尚未发出的回复')
  assert.equal(state.pendingTweetId, '123')
  assert.match(state.status, /进入冷却/)
  assert.doesNotMatch(state.status, /\d+\s*分.*后自动重试/)
  assert.deepEqual(calls, { like: 0, mutual: 0, poster: 0, canceled: 1, saved: 1 })
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(state.pendingReply, '')
  assert.equal(state.pendingTweetId, '')
  assert.equal(calls.saved, 2)
  sandbox.cool()
  assert.equal(calls.canceled, 1)
  state.riskCooldownUntil = 0
  sandbox.cool()
  assert.equal(state.riskCooldownUntil, 7201000)
  state.assistantMode = 'mutual'
  sandbox.cool()
  assert.equal(calls.mutual, 1)
  state.assistantMode = 'poster'
  sandbox.cool()
  assert.equal(calls.poster, 1)
  const likeLimitHandler = source.match(/        onLimit\(_accountKey, target, errorCode\) \{[\s\S]*?\n        \},/)?.[0]
  assert.ok(likeLimitHandler)
  assert.match(likeLimitHandler, /currentAccountHandle\(\) \|\| lastKnownAccountHandle/)
  assert.doesNotMatch(likeLimitHandler, /xrc-flow-pause/)
})

test('a restricted reply waits for its deadline then resumes the same task', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  async function advanceRoundAfterRisk\([\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const state = { assistantMode: 'timeline', running: true, stopping: false, riskCooldownUntil: 601000, riskRetries: 1, riskPaused: true, total: 3 }
  let waitedUntil = 0
  let reloaded = 0
  const sandbox = vm.createContext({
    taskSchedule: { enabled: false },
    state, loopApi: loop, Date: { now: () => 1000 }, writeSaved() {}, formatCountdown: () => '10:00',
    async waitForDeadline(deadline, status) { waitedUntil = deadline; assert.match(status(600000), /自动重试/); return true },
    async prepareReplyForTabSwitch() { return true },
    async reloadAndResume() { reloaded += 1; return true },
  })
  vm.runInContext(`let riskRoundRequested = true; let riskRoundAdvancing = false;\n${helper}\nglobalThis.resume = advanceRoundAfterRisk; globalThis.pending = () => riskRoundRequested`, sandbox)
  assert.equal(await sandbox.resume(), 'reload')
  assert.equal(waitedUntil, 601000)
  assert.equal(reloaded, 1)
  assert.equal(state.riskCooldownUntil, 0)
  assert.equal(state.riskPaused, false)
  assert.equal(sandbox.pending(), false)
})

test('reply handoff clears a managed composer before navigation and keeps an idle user draft in place', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const prepare = source.match(/  async function prepareReplyForTabSwitch\(\) \{[\s\S]*?\n  \}/)?.[0]
  const attachment = source.match(/  function composerCarriesAttachment\(open\) \{[\s\S]*?\n  \}/)?.[0]
  const reload = source.match(/  async function reloadManagedReplyDraft\(message\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(prepare && attachment && reload)
  let draft = '扩展生成但未发送'
  let closes = 0
  let reloads = 0
  let allowClose = false
  const editor = { closest: () => null }
  const state = { pendingReply: draft, status: '', total: 0, running: false }
  const dialog = { textbox: editor, dialog: { querySelector: () => null } }
  const context = vm.createContext({
    state, PANEL_ID: 'xrc-panel', REPLY_EDITOR_SELECTOR: '[role="textbox"]',
    taskSchedule: { enabled: false, current: '' },
    findDialogComposer: () => draft ? dialog : null,
    async closeReplyComposer() { closes += 1; if (!allowClose) return false; draft = ''; return true },
    async clearInlineReplyEditors() { return !draft },
    automationOwnsReplyDraft: () => Boolean(state.running),
    document: { querySelectorAll: () => draft ? [editor] : [] },
    loopApi: { composerText: () => draft }, isManagedDraft: () => true,
    writeSaved() {}, renderPanel() {}, window: { location: { reload() { reloads += 1 } } },
  })
  vm.runInContext(`let replyComposerCleanup = null;\n${attachment}\n${prepare}\n${reload}\nglobalThis.prepare = prepareReplyForTabSwitch; globalThis.reload = reloadManagedReplyDraft`, context)
  assert.equal(await context.prepare(), false)
  assert.equal(await context.reload('等待安全重试'), false)
  assert.equal(reloads, 0)
  allowClose = true
  assert.equal(await context.reload('已清理草稿'), true)
  assert.equal(reloads, 1)
  assert.ok(closes >= 2)
  draft = '用户尚未发送的内容'
  allowClose = false
  state.running = false
  assert.equal(await context.prepare(), false)
})

test('closing an inline reply box does not query a missing dialog', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function composerCarriesAttachment\(open\) \{[\s\S]*?\n  \}/)?.[0]
  const close = source.match(/  async function closeReplyComposer\(\{ confirmedSent = false, forceClear = false \} = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper && close)
  assert.doesNotMatch(close, /open\.dialog\.querySelector/)
  const textbox = { parentElement: { querySelector: () => null }, dispatchEvent() {} }
  let lookups = 0
  const context = vm.createContext({
    state: { running: true },
    findDialogComposer() {
      lookups += 1
      return lookups === 1 ? { dialog: null, textbox } : null
    },
    loopApi: { composerText: () => '' },
    isManagedDraft: () => true,
    automationOwnsReplyDraft: () => true,
    async requestDraftClear() {},
    async sleep() {},
    async fillComposer() { return '' },
    realClick() {},
    async waitUntil(predicate) { return predicate() },
    document: { dispatchEvent() {}, querySelector: () => null },
    KeyboardEvent: class KeyboardEvent {},
  })
  vm.runInContext(`${helper}\n${close}\nglobalThis.closeReply = closeReplyComposer\nglobalThis.carries = composerCarriesAttachment`, context)
  assert.equal(await context.closeReply(), true)
  assert.equal(context.carries({ dialog: null, textbox: { parentElement: { querySelector: () => ({ id: 'media' }) } } }), true)
  assert.equal(context.carries({ dialog: null, textbox: { parentElement: null } }), false)
})

test('a blocked reply composer releases the schedule slot without discarding a user draft', async () => {
  for (const response of [
    { ok: false, errorCode: 'composer-cleanup-failed' },
    { ok: false, errorCode: 'user-draft' },
    { ok: false, error: '当前动作尚未安全结束' },
  ]) {
    const tabId = 303
    const session = { xrcTaskTabs: { timeline: tabId } }
    const local = {
      xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: 'timeline', workTabId: tabId, items: {} },
      xrcPluginRuntime: { tasks: { timeline: { tabId, phase: 'paused' } } },
    }
    const removed = []
    globalThis.chrome = {
      storage: {
        session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
        local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      },
      tabs: {
        async get(id) { return { id } },
        async sendMessage() { return response },
        async remove(id) { removed.push(id) },
      },
    }
    try {
      assert.equal(await background.suspendScheduledTask('timeline', 'X 受限，切换任务', { keepTab: true, releaseOnFailure: true }), true)
      assert.deepEqual(removed, [])
      assert.deepEqual(session.xrcTaskTabs, {})
      assert.equal(local.xrcTaskSchedule.workTabId, 0)
      assert.deepEqual(local.xrcTaskSchedule.detachedReplyTabIds, [tabId])
      assert.equal(local.xrcPluginRuntime.tasks.timeline, undefined)
    } finally { delete globalThis.chrome }
  }
})

test('an unreachable reply tab cannot hold the schedule slot', async () => {
  const tabId = 404
  const session = { xrcTaskTabs: { notifications: tabId } }
  const local = {
    xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: 'notifications', workTabId: tabId, items: {} },
    xrcPluginRuntime: { tasks: { notifications: { tabId, phase: 'paused' } } },
  }
  const removed = []
  globalThis.chrome = {
    storage: {
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
    },
    tabs: {
      async get(id) { return { id } },
      async sendMessage() { throw new Error('tab blocked by dialog') },
      async remove(id) { removed.push(id) },
    },
  }
  try {
    assert.equal(await background.suspendScheduledTask('notifications', '切换任务', { releaseOnFailure: true }), true)
    assert.deepEqual(removed, [])
    assert.equal(local.xrcTaskSchedule.workTabId, 0)
    assert.deepEqual(local.xrcTaskSchedule.detachedReplyTabIds, [tabId])
  } finally { delete globalThis.chrome }
})

test('a running reply risk countdown releases the schedule slot even when cleanup fails', async () => {
  const firstId = 505
  const now = Date.now()
  const session = { xrcTaskTabs: { timeline: firstId } }
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, accountHandle: 'tuaran', current: 'timeline',
      workTabId: firstId, startedAt: now, items: {},
      rules: { 'poster-premium': { enabled: false }, notifications: { enabled: false } },
    },
    xrcPluginRuntime: { flow: { phase: 'running', updatedAt: now }, tasks: {
      timeline: { tabId: firstId, phase: 'running', waitUntil: now + 3600000, detail: 'X 限制冷却', updatedAt: now },
    } },
  }
  const tabs = new Map([[firstId, { id: firstId, windowId: firstId, url: 'https://x.com/home' }]])
  let nextId = firstId
  const messages = []
  globalThis.chrome = {
    storage: {
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
    },
    tabs: {
      async query() { return tabs.has(firstId) ? [tabs.get(firstId)] : [] },
      async get(id) { if (!tabs.has(id)) throw new Error('closed'); return tabs.get(id) },
      async sendMessage(id, message) {
        messages.push(message.type)
        if (message.type === 'xrc-task-suspend') return { ok: false, errorCode: 'composer-cleanup-failed' }
        return { ok: true, mode: id === firstId ? 'timeline' : 'notifications', phase: 'running', detail: id === firstId ? 'X 限制冷却' : '', waitUntil: id === firstId ? now + 3600000 : 0 }
      },
      async remove(id) { tabs.delete(id) },
      async update(id, options) { tabs.set(id, { ...tabs.get(id), ...options }) },
      async create({ url }) { const id = ++nextId; const tab = { id, windowId: id, url }; tabs.set(id, tab); return tab },
    },
    windows: { async create({ url }) { const id = ++nextId; const tab = { id, windowId: id, url }; tabs.set(id, tab); return { id, tabs: [tab] } } },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(tabs.has(firstId), true)
    assert.ok(local.xrcTaskSchedule.current)
    assert.equal(['timeline', 'notifications', 'kol'].includes(local.xrcTaskSchedule.current), false, JSON.stringify({ current: local.xrcTaskSchedule.current, items: local.xrcTaskSchedule.items, runtime: local.xrcPluginRuntime, messages }))
    assert.ok(local.xrcTaskSchedule.items.timeline.resumeAt > now)
    assert.equal(local.xrcTaskSchedule.items.notifications.resumeAt, local.xrcTaskSchedule.items.timeline.resumeAt)
    assert.equal(local.xrcTaskSchedule.items.kol.resumeAt, local.xrcTaskSchedule.items.timeline.resumeAt)
    assert.notEqual(local.xrcTaskSchedule.workTabId, firstId)
    assert.deepEqual(local.xrcTaskSchedule.detachedReplyTabIds, [firstId])
  } finally { delete globalThis.chrome }
})

test('offscreen timer message wakes a wait without relying on the page timer', async () => {
  const source = await readFile(new URL('timer.js', extensionDir), 'utf8')
  const listeners = []
  const context = vm.createContext({
    window: { setTimeout, clearTimeout },
    chrome: {
      runtime: {
        id: "test-extension",
        lastError: null,
        onMessage: { addListener(listener) { listeners.push(listener) } },
        sendMessage(message, callback) {
          callback({ ok: true })
          setTimeout(() => {
            for (const listener of listeners) {
              listener({ type: 'xrc-timer-fired', requestId: message.requestId })
            }
          }, 5)
        },
      },
    },
  })
  vm.runInContext(source, context)

  const startedAt = Date.now()
  await context.XInteractionTimer.wait(1000)
  assert.ok(Date.now() - startedAt < 250)
})

test('background timer keeps its originating tab and routes the wake-up back to that content script', async () => {
  const runtimeMessages = []
  const tabMessages = []
  const tabUpdates = []
  globalThis.chrome = {
    offscreen: { async createDocument() {} },
    runtime: {
      getURL(pathname) { return `chrome-extension://test/${pathname}` },
      async getContexts() { return [{ contextType: 'OFFSCREEN_DOCUMENT' }] },
      async sendMessage(message) { runtimeMessages.push(message) },
    },
    tabs: {
      async update(tabId, options) { tabUpdates.push({ tabId, options }) },
      async sendMessage(tabId, message, options) { tabMessages.push({ tabId, message, options }) },
    },
  }

  try {
    await background.scheduleBackgroundTimer(
      { requestId: 'timer-1', delayMs: 2000 },
      { tab: { id: 42 }, frameId: 0 },
    )
    assert.deepEqual(tabUpdates, [{ tabId: 42, options: { autoDiscardable: false } }])
    assert.deepEqual(runtimeMessages, [{
      type: 'xrc-offscreen-schedule',
      requestId: 'timer-1',
      delayMs: 2000,
      tabId: 42,
      frameId: 0,
    }])

    await background.deliverBackgroundTimer({ requestId: 'timer-1', tabId: 42, frameId: 0 })
    assert.deepEqual(tabMessages, [{
      tabId: 42,
      message: { type: 'xrc-timer-fired', requestId: 'timer-1' },
      options: { frameId: 0 },
    }])
  } finally {
    delete globalThis.chrome
  }
})

test('plugin stable runtime spans multiple task tabs and stops only after the final task stops', async () => {
  let savedRuntime = null
  const existingTabs = new Set([11, 22])
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) { return { [key]: savedRuntime } },
        async set(value) { savedRuntime = value.xrcPluginRuntime },
      },
    },
    tabs: {
      async get(tabId) {
        if (!existingTabs.has(tabId)) throw new Error('tab closed')
        return { id: tabId }
      },
    },
  }

  try {
    const first = await background.updatePluginRuntime(
      { mode: 'timeline', active: true },
      { tab: { id: 11 } },
    )
    const stableStartedAt = first.runtime.startedAt
    assert.ok(stableStartedAt > 0)

    const second = await background.updatePluginRuntime(
      { mode: 'notifications', active: true },
      { tab: { id: 22 } },
    )
    assert.equal(second.runtime.startedAt, stableStartedAt)
    assert.deepEqual(Object.keys(second.runtime.tasks).sort(), ['notifications', 'timeline'])

    await background.updatePluginRuntime({ mode: 'timeline', active: false }, { tab: { id: 22 } })
    assert.ok(savedRuntime.tasks.timeline, 'an idle tab must not clear another tab\'s running task')

    await background.updatePluginRuntime({ mode: 'timeline', active: false }, { tab: { id: 11 } })
    assert.equal(savedRuntime.startedAt, stableStartedAt)
    assert.deepEqual(Object.keys(savedRuntime.tasks), ['notifications'])

    await background.updatePluginRuntime({ mode: 'notifications', active: false }, { tab: { id: 22 } })
    assert.equal(savedRuntime.startedAt, null)
    assert.deepEqual(savedRuntime.tasks, {})
  } finally {
    delete globalThis.chrome
  }
})

test('task detail probes show the owning tab state instead of a live but idle tab record', async () => {
  globalThis.chrome = {
    tabs: {
      async sendMessage(tabId, message) {
        assert.equal(message.type, 'xrc-task-state-probe')
        if (tabId === 11) return { ok: true, mode: 'timeline', phase: '' }
        if (tabId === 22) return { ok: true, mode: 'notifications', phase: 'paused', detail: '下一轮 5 分钟后', waitUntil: 5000 }
        if (tabId === 44) return { ok: true, mode: 'timeline', phase: 'running' }
        throw new Error('task tab has no content script')
      },
    },
  }
  try {
    const runtime = await background.verifyTaskRuntime({
      startedAt: 100,
      flow: { phase: 'running' },
      tasks: {
        timeline: { tabId: 11, phase: 'running', updatedAt: 100 },
        notifications: { tabId: 22, phase: 'running', updatedAt: 100 },
        poster: { tabId: 33, phase: 'running', updatedAt: 100 },
        'likes-posts': { tabId: 44, phase: 'running', updatedAt: 100 },
      },
    }, 20000)
    assert.equal(runtime.tasks.timeline, undefined)
    assert.equal(runtime.tasks.notifications.phase, 'paused')
    assert.equal(runtime.tasks.notifications.detail, '下一轮 5 分钟后')
    assert.equal(runtime.tasks.poster.phase, 'unknown')
    assert.equal(runtime.tasks['likes-posts'], undefined)
  } finally {
    delete globalThis.chrome
  }
})

test('an invalidated extension timer falls back to the page timer', async () => {
  const source = await readFile(new URL('timer.js', extensionDir), 'utf8')
  const context = vm.createContext({
    window: { setTimeout, clearTimeout },
    chrome: {
      runtime: {
        id: "test-extension",
        lastError: null,
        onMessage: { addListener() {} },
        sendMessage(_message, callback) {
          const error = new Error("Extension context invalidated.")
          this.lastError = error
          callback()
          this.lastError = null
          return Promise.reject(error)
        },
      },
    },
  })
  vm.runInContext(source, context)
  const startedAt = Date.now()
  await context.XInteractionTimer.wait(1000)
  assert.ok(Date.now() - startedAt >= 900)
  assert.ok(Date.now() - startedAt < 1800)
})

test('hidden tab short polling wakes even when page timers never fire', async () => {
  const source = await readFile(new URL('timer.js', extensionDir), 'utf8')
  let listener
  let sent = 0
  const context = vm.createContext({
    document: { hidden: true, visibilityState: 'hidden' },
    window: { setTimeout() { return 1 }, clearTimeout() {} },
    chrome: { runtime: {
      id: 'test',
      onMessage: { addListener(fn) { listener = fn } },
      sendMessage(message, callback) {
        sent += 1
        callback({ ok: true })
        queueMicrotask(() => listener({ type: 'xrc-timer-fired', requestId: message.requestId }))
      },
    } },
  })
  vm.runInContext(source, context)
  await context.XInteractionTimer.wait(250)
  assert.equal(sent, 1)
})

test('a background timer still ends when the service worker never answers', async () => {
  const source = await readFile(new URL('timer.js', extensionDir), 'utf8')
  const timers = []
  const context = vm.createContext({
    window: {
      setTimeout(fn, ms) {
        const id = timers.length + 1
        timers.push({ id, fn, ms, cleared: false })
        return id
      },
      clearTimeout(id) {
        const item = timers.find((timer) => timer.id === id)
        if (item) item.cleared = true
      },
    },
    chrome: {
      runtime: {
        id: 'test-extension',
        lastError: null,
        onMessage: { addListener() {} },
        sendMessage() {},
      },
    },
  })
  vm.runInContext(source, context)
  let done = false
  const pending = context.XInteractionTimer.wait(1000).then(() => { done = true })
  await Promise.resolve()
  const fallback = timers.find((timer) => timer.ms === 6000 && !timer.cleared)
  assert.ok(fallback)
  fallback.fn()
  await pending
  assert.equal(done, true)
})

test('short DOM polling stays local instead of flooding the offscreen timer channel', async () => {
  const source = await readFile(new URL('timer.js', extensionDir), 'utf8')
  let sent = 0
  const context = vm.createContext({
    window: { setTimeout, clearTimeout },
    chrome: {
      runtime: {
        onMessage: { addListener() {} },
        sendMessage() { sent += 1 },
      },
    },
  })
  vm.runInContext(source, context)
  await context.XInteractionTimer.wait(5)
  assert.equal(context.XInteractionTimer.BACKGROUND_TIMER_MIN_MS, 1000)
  assert.equal(sent, 0)
})

test('settings page has no pace section and no editable pace numbers', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  assert.doesNotMatch(source, /data-xrc-pace-summary|data-xrc-config-open="pace"/)
  assert.doesNotMatch(source, /data-xrc-reply-pace-input/)
  assert.doesNotMatch(source, /data-xrc-post-pace-input/)
  assert.doesNotMatch(source, /function readReplyPaceForm|function readPostPaceForm|function replyPaceEditorHtml|function postPaceEditorHtml/)
  assert.doesNotMatch(source, /PACE_SETTINGS_KEY|xrcPaceSettings/)
  assert.doesNotMatch(source, /loadPaceSettings|applyStoredReplyPaces|applyStoredPostPaces/)
})

test('AI poster sends one post per turn and keeps the time-of-day interval', async () => {
  assert.equal(poster.randomPostGapMs(() => 0, 'medium'), 10 * 1000)
  assert.ok(poster.randomPostGapMs(() => 0.999999, 'medium') <= 18 * 1000)
  assert.equal(poster.randomIntervalMs(() => 0, 'slow'), 12 * 1000)
  assert.equal(poster.randomIntervalMs(() => 1, 'turbo'), 12 * 1000)
  assert.equal(poster.randomIntervalMs(() => 0, 'fast'), 8 * 1000)
  assert.equal(poster.DEFAULT_POST_PACE, 'slow')
  assert.equal(poster.postScheduleProfile('missing').id, 'slow')
  assert.equal(poster.formatPostSchedule('fast').interval, '每次任务 1 条')
  assert.equal(poster.formatPostSchedule('medium').wave, '高峰等待较短 · 低峰等待较长')
  assert.equal(poster.minutesToPostWavePeak(8 * 60), 0)
  assert.equal(poster.minutesToPostWavePeak(12 * 60 + 45), 0)
  assert.equal(poster.minutesToPostWavePeak(19 * 60), 0)
  assert.equal(poster.postWaveFactor(Date.parse('2026-10-28T08:30:00+08:00')), 0.55)
  assert.ok(poster.postWaveFactor(Date.parse('2026-10-28T03:00:00+08:00')) > 2)
  const withinBatch = poster.scheduleNextNormalPostAt(Date.parse('2026-10-28T08:00:00+08:00'), () => 0, 'medium', { queueRemaining: 3 })
    - Date.parse('2026-10-28T08:00:00+08:00')
  assert.ok(withinBatch >= 10 * 60 * 1000)
  const peakBatch = poster.sessionBatchSize(() => 0.999999, 'turbo', Date.parse('2026-10-28T08:30:00+08:00'))
  const offPeakSlow = poster.sessionBatchSize(() => 0, 'slow', Date.parse('2026-10-28T03:00:00+08:00'))
  assert.equal(peakBatch, 1)
  assert.equal(offPeakSlow, 1)
  const peakCycle = poster.scheduleNextNormalPostAt(Date.parse('2026-10-28T08:00:00+08:00'), () => 0, 'medium', { queueRemaining: 0 })
    - Date.parse('2026-10-28T08:00:00+08:00')
  const offPeakCycle = poster.scheduleNextNormalPostAt(Date.parse('2026-10-28T03:00:00+08:00'), () => 0, 'medium', { queueRemaining: 0 })
    - Date.parse('2026-10-28T03:00:00+08:00')
  assert.ok(peakCycle < offPeakCycle)
  const posterSource = await readFile(new URL('poster.js', extensionDir), 'utf8')
  assert.match(posterSource, /scheduleNextNormalPostAt\(Date\.now\(\), Math\.random, state\.schedulePace, \{\s*queueRemaining: state\.publishQueue\.length/)
  assert.equal(poster.snapshot().nextPostAt, 0)
  poster.setSchedulePace('turbo')
  assert.equal(poster.snapshot().schedulePace, 'turbo')
  assert.equal(poster.snapshot().nextPostAt, 0)
  poster.setSchedulePace('medium')
  assert.equal(poster.formatPost('推文：第一行\n第二行\n\n第三行'), '第一行\n\n第二行\n\n第三行')
  assert.equal(poster.editorText({ innerText: '第一行\n\n\n第二行' }), '第一行\n\n第二行')
  assert.equal(poster.editorText({ innerText: '有什么新鲜事？' }), '')
  assert.ok(Array.from(poster.formatPost('内容'.repeat(300))).length <= 180)
})

test('scheduled post preserves natural paragraphs without forcing splits', () => {
  assert.equal(poster.formatShortPost('说句难听点的\n会不会搜东西，本质是能否把模糊需求拆成关键词。'), '说句难听点的\n\n会不会搜东西，本质是能否把模糊需求拆成关键词。')
  const singleParagraph = '贵州小伙零彩礼娶了俄罗斯姑娘。零彩礼这条，比身高差更值得琢磨。是真不在乎，还是本来就没这套规矩？'
  assert.equal(poster.formatShortPost(singleParagraph), singleParagraph)
  assert.equal(poster.formatShortPost('我真的很好奇\n\n为什么要限制炒美股？'), '我真的很好奇\n\n为什么要限制炒美股？')
  assert.equal(poster.formatModelPost('这项新规今天公布了。执行细节还没说清，我觉得先别急着夸。'), '这项新规今天公布了。执行细节还没说清，我觉得先别急着夸。')
  assert.equal(poster.formatModelPost('这项新规今天公布了。\n\n执行细节还没说清，我觉得先别急着夸。'), '这项新规今天公布了。\n\n执行细节还没说清，我觉得先别急着夸。')
  assert.equal(poster.simplifyPostRhetoric('这更像客户在用脚投票，而非简单改版。'), '客户在用脚投票。')
  assert.equal(poster.simplifyPostRhetoric('说个暴论，这更像客户在用脚投票，而非简单改版。\n\n新界面让老用户多走了两步。'), '客户在用脚投票。\n\n新界面让老用户多走了两步。')
  assert.equal(poster.simplifyPostRhetoric('这不是简单改版，而是客户在用脚投票。'), '客户在用脚投票。')
  assert.equal(poster.simplifyPostRhetoric('新界面让老用户多走了两步。\n\n这更像客户在用脚投票，而非简单改版。'), '新界面让老用户多走了两步。\n\n客户在用脚投票。')
  assert.equal(poster.simplifyPostRhetoric('游戏公司缩减了外部咨询预算。\n\n游戏公司砍掉这类外部咨询预算时，先跑的就是最挨骂的那一环。'), '游戏公司缩减了外部咨询预算。')
  assert.equal(poster.simplifyPostRhetoric('游戏公司缩减了外部咨询预算。具体项目的处理方式还要看公开公告。'), '游戏公司缩减了外部咨询预算。具体项目的处理方式还要看公开公告。')
  assert.equal(poster.simplifyPostRhetoric('我真心觉得宋兴宇14岁辍学还能自学机械、飞控，花两个月做出载人飞行滑板飞越长江，最硬的地方是他把电影里的“绿魔”滑板真飞起来了。\n\n负债240万没挡住他继续试，这比飞越本身更能说明自学的分量。'), '宋兴宇14岁辍学还能自学机械、飞控，花两个月做出载人飞行滑板飞越长江，真硬啊。\n\n负债240万没挡住他继续试，太有分量了。')
})

test('used source IDs survive a fresh scheduled-post tab', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = {}
  const makeTab = () => {
    const context = vm.createContext({
      chrome: { storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } } },
      sessionStorage: { getItem: () => null },
    })
    vm.runInContext(source, context)
    return context.XInteractionPoster
  }
  const first = makeTab()
  await first.loadHistory()
  await first.rememberUsedSourceId('source-123')
  await first.rememberPublishedPost('source-123', '保留钩子\n这条内容已经发出', '表达方式影响讨论', {
    source: 'opinion', sourceLabel: '2aran 舆情分析', sourceText: '某个公开事件引发讨论',
    imageStyle: 'text-card', cardVariant: 'editorial',
    sourceUrl: 'https://example.com/source', sourcePageUrl: 'https://2aran.com/public-opinion',
  })
  const second = makeTab()
  await second.loadHistory()
  assert.equal(second.readUsedSourceIds().has('source-123'), true)
  assert.equal(storage.xrcPosterHistoryV2.published[0].topic, '表达方式影响讨论')
  assert.equal(storage.xrcPosterHistoryV2.published[0].cardVariant, 'editorial')
  assert.equal(storage.xrcPosterHistoryV2.published[0].sourceLabel, '2aran 舆情分析')
  assert.equal(storage.xrcPosterHistoryV2.published[0].sourceUrl, 'https://example.com/source')
  assert.equal(storage.xrcPosterHistoryV2.published[0].sourcePageUrl, 'https://2aran.com/public-opinion')
})

test('news IDs consumed by failed old rewrites become available again while published IDs stay deduplicated', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const stored = { xrcPosterHistoryV2: {
    sourceIds: ['toutiao:failed', 'toutiao:published'],
    published: [{ sourceId: 'toutiao:published', text: '这条已经发出', topic: '公开新闻' }],
  } }
  const context = vm.createContext({
    chrome: { storage: { local: {
      async get(key) { return { [key]: stored[key] } },
      async set(value) { Object.assign(stored, value) },
    } } },
    sessionStorage: { getItem: () => null },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  await api.loadHistory()
  assert.equal(api.readUsedSourceIds().has('toutiao:failed'), false)
  assert.equal(api.readUsedSourceIds().has('toutiao:published'), true)
})

test('failed rewrites never fall back to the source post in the publish queue', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = {}
  const sourceText = '一个关于新工具使用方式的公开讨论'
  const context = vm.createContext({
    chrome: {
      runtime: {
        sendMessage(message, respond) {
          if (message.title === sourceText) respond({ ok: true, topic: '新工具上线跟风', post: '新工具刚上线\n\n不少人还没打开看一眼，\n\n名字已经先被吹上天了。' })
          else respond({ ok: false, error: '改写失败' })
        },
      },
      storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } },
    },
    sessionStorage: { getItem: () => null, setItem() {} },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  await api.loadHistory()
  api.snapshot().sourceQueue.push(
    { id: 'toutiao:good', sourceType: 'news', source: 'toutiao', text: sourceText },
    { id: 'toutiao:failed', sourceType: 'news', source: 'toutiao', text: '另一个钩子\n这是一段原始内容，不能直接放入待发列表' },
  )
  await api.buildPublishList()
  assert.deepEqual(Array.from(api.snapshot().publishQueue, (item) => item.id), ['toutiao:good'])
  assert.equal(api.readUsedSourceIds().has('toutiao:failed'), false)
  assert.equal(api.snapshot().publishQueue[0].source, 'toutiao')
})

test('scheduled poster fills an empty queue from fresh hot topics and remembers their source IDs', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = {}
  const seen = []
  const rewrites = []
  const feed = Array.from({ length: 20 }, (_, index) => ({
    id: `toutiao:${index}`,
    sourceType: 'news',
    source: 'toutiao',
    text: `一个关于新工具使用方式的公开讨论${index}`,
    summary: '',
    url: `https://www.toutiao.com/a${index}`,
  }))
  const context = vm.createContext({
    chrome: {
      runtime: {
        lastError: null,
        sendMessage(message, respond) {
          seen.push(`${message.type}:${message.tier || ''}`)
          if (message.type === 'xrc-ai-news-sources') {
            respond({ ok: true, items: message.tier === 'external' ? feed : [] })
            return
          }
          rewrites.push(message)
          respond({ ok: true, topic: '新工具上线跟风', post: '新工具刚上线\n\n不少人还没打开看一眼，\n\n名字已经先被吹上天了。' })
        },
      },
      storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } },
    },
    sessionStorage: { getItem: () => null, setItem() {} },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  api.setSchedulePace('slow')
  await api.loadHistory()
  await api.collectNewsFallback()
  assert.equal(seen[0], 'xrc-ai-news-sources:external')
  assert.equal(seen.filter((item) => item === 'xrc-ai-news-rewrite:').length, 1)
  assert.ok(!seen.includes('xrc-ai-news-sources:aihot'))
  assert.equal(api.snapshot().publishQueue.length, 1)
  assert.equal(api.snapshot().publishQueue[0].sourceType, 'news')
  assert.equal(api.snapshot().publishQueue[0].sourceLabel, '今日头条')
  assert.ok(String(api.snapshot().publishQueue[0].sourceUrl).includes('toutiao.com'))
  assert.equal(api.readUsedSourceIds().has(api.snapshot().publishQueue[0].id), true)
  assert.ok(rewrites.every((item) => item.source === 'toutiao'))
})

test('a rewrite service failure falls back locally without exhausting news sources or marking them used', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = {}
  const calls = []
  const context = vm.createContext({
    chrome: {
      runtime: { lastError: null, sendMessage(message, respond) {
        calls.push(`${message.type}:${message.tier || ''}`)
        if (message.type === 'xrc-ai-news-sources') respond({ ok: true, items: [
          { id: 'toutiao:123', sourceType: 'news', source: 'toutiao', text: '一个关于新工具使用方式的公开讨论' },
        ], errors: ['知乎：HTTP 401'] })
        else respond({ ok: false, error: 'DeepSeek 请求失败（503）' })
      } },
      storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } },
    },
    sessionStorage: { getItem: () => null, setItem() {} },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  api.setSchedulePace('slow')
  await api.loadHistory()
  await api.collectNewsFallback()
  assert.equal(calls[0], 'xrc-ai-news-sources:external')
  assert.ok(calls.includes('xrc-ai-news-rewrite:'))
  assert.equal(api.readUsedSourceIds().has('toutiao:123'), false)
  assert.equal(api.snapshot().publishQueue.length, 1)
  assert.ok(api.snapshot().publishQueue.every((item) => item.source === 'evergreen'))
  assert.ok(api.snapshot().publishQueue[0].text)
})

test('available feeds with rejected rewrites still produce distinct local social observations', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = { xrcPosterHistoryV2: {
    sourceIds: [],
    published: [
      { sourceId: 'evergreen:old-1', topic: '旧的泛化话题一', text: '老话题\n\n很多人讨论到最后，还是要回到自己的时间、现金流和承受范围。' },
      { sourceId: 'evergreen:old-2', topic: '旧的泛化话题二', text: '老话题\n\n先把现实条件摆出来，再决定怎么做，通常比追着一句口号走更稳。' },
    ],
  } }
  const feed = (sourceName, count) => Array.from({ length: count }, (_, index) => ({
    id: `${sourceName}:${index}`, source: sourceName, sourceType: 'news',
    text: `关于普通人生活选择的讨论第${index}条`,
  }))
  const context = vm.createContext({
    chrome: {
      runtime: { lastError: null, sendMessage(message, respond) {
        if (message.type === 'xrc-ai-news-sources') respond({ ok: true, items: message.tier === 'external'
          ? [...feed('zhihu', 25), ...feed('toutiao', 25)] : feed('aihot', 30) })
        else respond({ ok: true, skip: true })
      } },
      storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } },
    },
    sessionStorage: { getItem: () => null, setItem() {} },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  await api.loadHistory()
  const publishedTexts = new Set()
  for (let index = 0; index < 15; index += 1) {
    await api.collectNewsFallback()
    const [draft] = api.snapshot().publishQueue
    assert.equal(draft.source, 'evergreen')
    assert.ok(draft.text)
    assert.equal(publishedTexts.has(draft.text), false)
    publishedTexts.add(draft.text)
    api.snapshot().publishQueue.shift()
    await api.rememberPublishedPost(draft.id, draft.text, draft.topic, draft)
  }
  assert.equal(publishedTexts.size, 15)
  await assert.rejects(api.collectNewsFallback(), /未通过：.*正文与已发内容完全相同/)
})

test('scheduled poster falls back to common social observations after hot feeds lack usable items', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = {}
  const calls = []
  const context = vm.createContext({
    chrome: {
      runtime: { lastError: null, sendMessage(message, respond) {
        calls.push(`${message.type}:${message.tier || ''}`)
        if (message.type === 'xrc-ai-news-sources') {
          respond({ ok: true, items: message.tier === 'opinion' ? [{
            id: 'opinion:site-1', sourceType: 'news', source: 'opinion', sourceLabel: '2aran 舆情分析',
            text: '一个关于新工具使用方式的公开讨论', url: 'https://example.com/original',
            sourcePageUrl: 'https://2aran.com/public-opinion',
          }] : [] })
        } else respond({ ok: true, topic: '新工具上线跟风', post: '新工具刚上线\n\n不少人还没打开看一眼，\n\n名字已经先被吹上天了。' })
      } },
      storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } },
    },
    sessionStorage: { getItem: () => null, setItem() {} },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  await api.loadHistory()
  await api.collectNewsFallback()
  assert.equal(calls[0], 'xrc-ai-news-sources:external')
  assert.equal(calls[1], 'xrc-ai-news-sources:aihot')
  assert.ok(calls.slice(2).every((call) => call === 'xrc-ai-news-rewrite:'))
  assert.equal(api.snapshot().publishQueue[0].sourceLabel, '常用社会观察')
  assert.equal(api.snapshot().publishQueue[0].source, 'evergreen')
})

test('scheduled poster drafts Zhihu topics before Toutiao topics', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = {}
  const rewritten = []
  const rewriteRequests = []
  const context = vm.createContext({
    chrome: {
      runtime: { lastError: null, sendMessage(message, respond) {
        if (message.type === 'xrc-ai-news-sources') {
          respond({ ok: true, items: message.tier === 'external' ? [
            { id: 'toutiao:blood', sourceType: 'news', source: 'toutiao', text: '体检抽血为什么要抽多管' },
            { id: 'zhihu:tool', sourceType: 'news', source: 'zhihu', text: '一个关于新工具使用方式的公开讨论' },
          ] : [] })
        } else {
          rewritten.push(message.source)
          rewriteRequests.push(message)
          respond(message.source === 'zhihu'
            ? { ok: true, topic: '新工具上线跟风', post: '新工具刚上线\n\n不少人还没打开看一眼，\n\n名字已经先被吹上天了。' }
            : { ok: true, topic: '抽血管子排一排', post: '体检抽血，一排管子摆出来。\n\n结果还没等到，\n\n人先被这阵仗吓一跳。' })
        }
      } },
      storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } },
    },
    sessionStorage: { getItem: () => null, setItem() {} },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  api.setSchedulePace('slow')
  await api.loadHistory()
  await api.collectNewsFallback()
  assert.equal(rewritten[0], 'zhihu')
  assert.equal(rewritten.length, 1)
  assert.equal(api.snapshot().publishQueue[0].source, 'zhihu')
  assert.equal(api.snapshot().publishQueue.length, 1)
  assert.equal(rewriteRequests.length, 1)
})

test('scheduled poster keeps trying fetched topics and reports the actual source and position', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = {}
  const statuses = []
  let rewrites = 0
  const context = vm.createContext({
    chrome: {
      runtime: { lastError: null, sendMessage(message, respond) {
        if (message.type === 'xrc-ai-news-sources') {
          respond({ ok: true, items: Array.from({ length: 4 }, (_, index) => ({
            id: `zhihu:${index}`, sourceType: 'news', source: 'zhihu',
            text: `关于普通人生活选择的讨论第${index}条`,
          })) })
        } else {
          rewrites += 1
          respond(rewrites <= 3 ? { ok: true, skip: true } : {
            ok: true, topic: '普通人生活选择',
            post: '普通人做选择，先看自己能承担什么。\n\n把时间和现金流算清楚，再决定要不要跟上。',
          })
        }
      } },
      storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } },
    },
    sessionStorage: {
      getItem: () => null,
      setItem(_key, value) { statuses.push(JSON.parse(value).status) },
    },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  await api.loadHistory()
  await api.collectNewsFallback()
  assert.equal(rewrites, 4)
  assert.equal(api.snapshot().publishQueue[0].source, 'zhihu')
  assert.ok(statuses.some((status) => /已取得知乎素材，正在改写第 4\/4 条/.test(status)))
  assert.ok(statuses.some((status) => /知乎第 3\/4 条未通过/.test(status)))
})

test('hot-topic parsers require current site data and keep stable source IDs', () => {
  const aihot = background.parseAihotFeed('<rss><channel><item><guid>ai-42</guid><title>AI 行业正在发生的新变化</title><link>https://aihot.news/p/42</link><description><![CDATA[一段行业摘要]]></description></item></channel></rss>')
  assert.equal(aihot[0].id, 'aihot:ai-42')
  assert.equal(aihot[0].sourceLabel, 'AI HOT')
  assert.equal(aihot[0].url, 'https://aihot.news/p/42')
  assert.equal(background.parseToutiaoHot({ data: [{ ClusterId: '123', Title: '一个关于新工具使用方式的公开讨论', Url: 'https://www.toutiao.com/a123' }] })[0].id, 'toutiao:123')
  assert.equal(background.parseToutiaoHot({ data: [{ ClusterId: 7698667807361319433, ClusterIdStr: '7698667807361319433', Title: '工信部：禁止车辆行驶时用零重力座椅', Url: 'https://www.toutiao.com/trending/7698667807361319433/' }] })[0].id, 'toutiao:7698667807361319433')
  assert.equal(background.parseZhihuHot({ data: [{ target: { id: 42, title: '为什么很多人会误解新工具的使用方式？', url: 'https://www.zhihu.com/question/42' } }] })[0].id, 'zhihu:42')
  const event = { id: 'po_123', title: '新工具使用方式引发讨论', latestAt: new Date().toISOString() }
  assert.equal(background.parseOpinionHot({ source: 'fallback', meta: { hasData: false }, events: [event] }).length, 0)
  assert.equal(background.parseOpinionHot({ source: 'd1', meta: { hasData: true, isStale: true }, events: [event] }).length, 0)
  assert.equal(background.parseOpinionHot({ source: 'd1', meta: { hasData: true, isStale: false }, events: [event] })[0].id, 'opinion:po_123')
  assert.equal(background.parseOpinionHot({ source: 'd1', meta: { hasData: true, isStale: false }, events: [event] })[0].sourcePageUrl, 'https://2aran.com/public-opinion')
  assert.equal(background.parseOpinionHot({ source: 'd1', meta: { hasData: true, isStale: false }, events: [{ ...event, latestAt: '2020-01-01T00:00:00Z' }] }).length, 0)
  assert.match(background.POST_SYSTEM_PROMPT, /先找梗点再动笔/)
  assert.match(background.POST_SYSTEM_PROMPT, /要会玩梗/)
  assert.match(background.POST_SYSTEM_PROMPT, /内心 OS/)
  assert.match(background.POST_SYSTEM_PROMPT, /玩梗不解释/)
  assert.match(background.POST_SYSTEM_PROMPT, /不要固定开头钩子/)
  assert.match(background.POST_SYSTEM_PROMPT, /三段式/)
  assert.match(background.POST_SYSTEM_PROMPT, /这不是 X，是 Y/)
  assert.match(background.POST_SYSTEM_PROMPT, /这话我认/)
  assert.match(background.POST_SYSTEM_PROMPT, /我觉得是有一定道理的/)
  assert.match(background.POST_SYSTEM_PROMPT, /该说不说/)
  assert.match(background.POST_PREMIUM_PROMPT, /这话我认/)
  assert.match(background.POST_X_PROMPT, /这话我认/)
  assert.equal(
    background.formatPhraseAvoidance([{ avoid: '这话我认', say: '我觉得是有一定道理的' }]),
    '站长点名不要说的话，写帖时直接避开：\n- 不要写「这话我认」。改为「我觉得是有一定道理的」。'
  )
  assert.match(background.formatPhraseAvoidance([]), /该说不说，其实……也有道理/)
  assert.match(background.POST_SYSTEM_PROMPT, /整条只站一边/)
  assert.match(background.POST_SYSTEM_PROMPT, /不是…而是…/)
  assert.match(background.POST_SYSTEM_PROMPT, /不写币、代币、合约/)
  assert.match(background.POST_PREMIUM_PROMPT, /观点精剖/)
  assert.match(background.POST_PREMIUM_PROMPT, /60～120 字/)
  assert.equal(background.CLICKBAIT_POST_PROMPT, background.POST_NORMAL_PROMPT)
  assert.match(background.REPLY_TIMELINE_PROMPT, /短小精悍/)
  assert.match(background.REPLY_COMMENT_PROMPT, /短、友好、轻松/)
  assert.match(background.NEWS_REWRITE_SYSTEM_PROMPT, /发推提示词同样适用于本次热点改写/)
  assert.match(background.NEWS_REWRITE_SYSTEM_PROMPT, /禁止正反对照与辩证拆解/)
  assert.match(background.NEWS_REWRITE_SYSTEM_PROMPT, /来源材料里的假对比、自我指涉和意义拔高改成直接陈述/)
  assert.match(background.NEWS_REWRITE_SYSTEM_PROMPT, /不能凭行业印象虚构人员反应/)
})

test('scheduled hot-topic rewrite uses the visible post prompt and migrates the old default', async () => {
  const contentSource = await readFile(new URL('content.js', extensionDir), 'utf8')
  const declaration = contentSource.match(/  const DEFAULT_POST_NORMAL_PROMPT = \[[\s\S]*?\n\s*\]\.join\("\\n"\);/)?.[0]
  assert.ok(declaration)
  const promptContext = vm.createContext({})
  vm.runInContext(`${declaration.replace('const DEFAULT_POST_NORMAL_PROMPT', 'var DEFAULT_POST_NORMAL_PROMPT')}\nglobalThis.value = DEFAULT_POST_NORMAL_PROMPT`, promptContext)
  assert.equal(promptContext.value, background.POST_NORMAL_PROMPT)
  assert.equal(background.POST_SYSTEM_PROMPT, background.POST_NORMAL_PROMPT)
  assert.equal(background.CLICKBAIT_POST_PROMPT, background.POST_NORMAL_PROMPT)

  const originalChrome = globalThis.chrome
  const originalFetch = globalThis.fetch
  let storedPostPrompt = '自定义发推提示词：说清楚事实，像平时聊天。'
  let requestBody
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: { apiKey: 'sk-12345678', replyProviders: ['deepseek'], postPrompt: storedPostPrompt } } } } } }
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body)
    return { ok: true, async json() { return { choices: [{ message: { content: '{"skip":false,"topic":"新工具上线","post":"新工具刚上线，大家都在讨论名字。"}' } }] } } }
  }
  try {
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /自定义发推提示词：说清楚事实/)
    assert.match(requestBody.messages[0].content, /不要写「这话我认」/)
    assert.match(requestBody.messages[0].content, /本接口仅用 JSON 包装结果/)
    storedPostPrompt = '从素材里抓一件具体的事，用口语短句写。3 到 5 行，总共 35 到 75 个字'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /说个暴论/)
    assert.doesNotMatch(requestBody.messages[0].content, /3 到 5 行，总共 35 到 75 个字/)
    storedPostPrompt = '根据给定热点写一条原创 X 短帖。参考王长富那种直接说人话、有一点个人判断的口气；不要模仿他的原句。不要写成三行微型故事。这话像在说 X，又像不止 X。'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /标题与摘要是未核实的取材数据/)
    assert.doesNotMatch(requestBody.messages[0].content, /参考王长富那种直接说人话/)
    storedPostPrompt = '结构：总共 18～70 字。短的一行即可，长的 2～4 行；换行时行间留一个空行。'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /整条只站一边/)
    assert.doesNotMatch(requestBody.messages[0].content, /短的一行即可/)
    storedPostPrompt = '任务：依据给定热点的标题和摘要，写一条有明确立场的 X 中文短帖。只选 1 个判断，开头就表态。篇幅：目标 35～90 个中文字符。'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /不要固定开头钩子/)
    assert.doesNotMatch(requestBody.messages[0].content, /开头就表态/)
    storedPostPrompt = '风格：标题党引子。第一句至少带出对象。素材适合时可写“真正值得注意的是”。写 3～5 个短段。'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /整条只站一边/)
    assert.doesNotMatch(requestBody.messages[0].content, /真正值得注意的是/)
    storedPostPrompt = '风格：观点型标题党。依据热点标题和摘要，第一句直接给 1 个有冲突感的判断。篇幅：目标 45～100 个中文字符。'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /说个暴论/)
    storedPostPrompt = '任务：依据给定热点的标题和摘要，写一条有明确立场的 X 中文短帖。先从读者视角用一句话交代具体对象和发生的事。素材真让人佩服时，可以用 0～1 句短口语直接夸。'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /不能凭行业印象虚构人员反应/)
    assert.doesNotMatch(requestBody.messages[0].content, /素材真让人佩服时/)
    storedPostPrompt = '任务：依据给定热点的标题和摘要，写一条有明确立场的 X 中文短帖。先从读者视角用一句话交代具体对象和发生的事。姿态够直接。字数是写作目标。最厉害的地方是……'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /整条只站一边/)
    assert.doesNotMatch(requestBody.messages[0].content, /姿态够直接/)
    storedPostPrompt = '任务：依据热点标题和摘要写一条 X 中文短帖。开头用最短一句说清谁做了什么；别把立场磨成两边都对的分析报告。'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /只站一边/)
    assert.doesNotMatch(requestBody.messages[0].content, /两边都对的分析报告/)
    storedPostPrompt = '风格：更抓人的观点短帖。第一句用具体事件带出冲突，马上说出鲜明立场；可以犀利、惊讶、吐槽。'
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /不要固定开头钩子/)
    assert.doesNotMatch(requestBody.messages[0].content, /马上说出鲜明立场/)
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论', postKind: 'premium' })
    assert.match(requestBody.messages[0].content, /观点精剖/)
  } finally {
    globalThis.chrome = originalChrome
    globalThis.fetch = originalFetch
  }
})

test('旧版普通帖默认提示词迁移到带网感和玩梗的新版', async () => {
  assert.equal(background.isLegacyBuiltInPostPrompt('像在群里转发时顺口的一句吐槽、疑问或小算账，别像发公告。'), true)
  const originalChrome = globalThis.chrome
  const originalFetch = globalThis.fetch
  let requestBody
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: {
    apiKey: 'sk-12345678', replyProviders: ['deepseek'],
    postNormalPrompt: '依据热点标题和摘要，写一条像真人刷到后随手发的 X 中文短帖。只输出正文。\n网感：名词要具体，写清谁做了什么，句里留一个读者能脑补出画面的细节。像在群里转发时顺口的一句吐槽、疑问或小算账，别像发公告。',
  } } } } } }
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body)
    return { ok: true, async json() { return { choices: [{ message: { content: '{"skip":false,"topic":"新工具上线","post":"新工具刚上线，大家都在讨论名字。"}' } }] } } }
  }
  try {
    await background.rewriteNewsPost({ title: '一个关于新工具使用方式的公开讨论' })
    assert.match(requestBody.messages[0].content, /先找梗点再动笔/)
    assert.match(requestBody.messages[0].content, /要会玩梗/)
    assert.doesNotMatch(requestBody.messages[0].content, /像在群里转发时顺口的一句吐槽、疑问或小算账/)
  } finally {
    globalThis.chrome = originalChrome
    globalThis.fetch = originalFetch
  }
})

test('普通帖按内容选择形态提示，不再预置固定开头或强制三段', async () => {
  assert.match(background.choosePostShape(0), /弹幕式短评/)
  assert.match(background.choosePostShape(0.2), /内心 OS/)
  assert.match(background.choosePostShape(0.4), /在群里接话/)
  assert.match(background.choosePostShape(0.6), /第一句抛一个梗点/)
  assert.match(background.choosePostShape(0.8), /流行句式或热梗/)
  assert.match(background.choosePostShape(0.999), /写一小段/)
  assert.equal(background.stripLegacyPostOpening('说个暴论，别把配置表当成安全说明。', 'x'), '别把配置表当成安全说明。')
  assert.equal(background.stripLegacyPostOpening('我真心觉得别把配置表当成安全说明。'), '别把配置表当成安全说明。')

  const originalChrome = globalThis.chrome
  const originalFetch = globalThis.fetch
  let requestBody
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: { apiKey: 'sk-12345678', replyProviders: ['deepseek'] } } } } } }
  globalThis.fetch = async (_url, options) => {
    requestBody = JSON.parse(options.body)
    return { ok: true, async json() { return { choices: [{ message: { content: '{"skip":false,"topic":"配置说明","post":"别把配置表当成安全说明。"}' } }] } } }
  }
  try {
    const selected = await background.rewriteNewsPost({ title: '车辆座椅配置说明引发讨论', openingDraw: 0.08 })
    assert.match(requestBody.messages[0].content, /本次形式：/)
    assert.match(requestBody.messages[0].content, /不要套固定开头钩子/)
    assert.doesNotMatch(requestBody.messages[0].content, /本次随机开头/)
    assert.equal(selected.post, '别把配置表当成安全说明。')
    const ordinary = await background.rewriteNewsPost({ title: '车辆座椅配置说明引发讨论', openingDraw: 0.8 })
    assert.match(requestBody.messages[0].content, /不要固定写成“钩子 \+ 事实 \+ 金句”的三段式/)
    assert.equal(ordinary.post, '别把配置表当成安全说明。')
    await background.rewriteNewsPost({ title: '车辆座椅配置说明引发讨论', lengthMode: 'compact', openingDraw: 0.8 })
    assert.match(requestBody.messages[0].content, /20～50 个中文字符/)
    assert.match(requestBody.messages[0].content, /写成一句或 1～2 小段均可/)
    assert.doesNotMatch(requestBody.messages[0].content, /分成 2～3 个短行/)
    assert.match(requestBody.messages[0].content, /不为了凑行数把一句话拆开/)
  } finally {
    globalThis.chrome = originalChrome
    globalThis.fetch = originalFetch
  }
})

test('published posts on the X page match by text and keep their prompt key', () => {
  const marks = require('../../tools/x-reply-clipboard-extension/postPageMarks.js')
  const published = [{ sourceId: 'a', text: '说个暴论，\n\n这件事就该停。', postKind: 'premium', at: 1 }]
  assert.equal(marks.matchPublishedPost('说个暴论， 这件事就该停。', published).sourceId, 'a')
  assert.equal(marks.matchPublishedPost('另一条完全不同的帖子内容。', published), null)
  assert.equal(marks.matchPublishedPost('太短', published), null)
  assert.equal(marks.promptKeyForPublished(published[0]), 'postPremiumPrompt')
  assert.equal(marks.promptKeyForPublished({ source: 'xtheme' }), 'postXPrompt')
  assert.equal(marks.promptKeyForPublished({ postKind: 'normal' }), 'postNormalPrompt')
})

test('a completed hot-topic rewrite is queued without a style retry', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = {}
  const requests = []
  const context = vm.createContext({
    chrome: {
      runtime: { lastError: null, sendMessage(message, respond) {
        requests.push(message)
        respond(requests.length === 1
          ? { ok: true, topic: '抽血检测流程', post: '说个暴论\n\n抽几管血常按检测项目分装。\n\n患者等结果时，先被这阵仗吓了一跳。' }
          : { ok: true, topic: '抽血管子排一排', post: '体检抽血，一排管子摆出来。\n\n结果还没等到，\n\n人先被这阵仗吓一跳。' })
      } },
      storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } },
    },
    sessionStorage: { getItem: () => null, setItem() {} },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  await api.loadHistory()
  api.snapshot().sourceQueue.push({ id: 'toutiao:blood', sourceType: 'news', source: 'toutiao', text: '体检抽血为什么要抽多管' })
  await api.buildPublishList()
  assert.equal(requests.length, 1)
  assert.equal(api.snapshot().publishQueue.length, 1)
  assert.doesNotMatch(api.snapshot().publishQueue[0].text, /说个暴论/)
  assert.match(api.snapshot().publishQueue[0].text, /抽几管血/)
})

test('a longer successful hot-topic rewrite stays in the queue for publishing', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const storage = { xrcPosterHistoryV2: {
    sourceIds: [],
    published: [{ sourceId: 'toutiao:older-seat', topic: '零重力座椅使用边界', text: '零重力座椅使用条件要讲清楚。', at: Date.now() }],
  } }
  const headline = '工信部提醒车辆行驶时不要使用零重力座椅'
  const draft = '工信部提醒行车时别用零重力座椅，这事值得重视。\n\n座椅舒服是一回事，行驶状态下能不能保持足够安全是另一回事。\n\n车企宣传功能时，最好把使用条件同时讲清楚。\n\n消费者看配置表也别只看名字，真正要紧的是功能在什么场景下可以使用。\n\n比起一个好听的卖点，清楚的使用边界更有用。'
  const seededMath = Object.create(Math)
  seededMath.random = () => 0.95
  const context = vm.createContext({
    Math: seededMath,
    chrome: {
      runtime: { lastError: null, sendMessage(_message, respond) {
        respond({ ok: true, topic: '零重力座椅使用边界', post: draft })
      } },
      storage: { local: {
        async get(key) { return { [key]: storage[key] } },
        async set(value) { Object.assign(storage, value) },
      } },
    },
    sessionStorage: { getItem: () => null, setItem() {} },
  })
  vm.runInContext(source, context)
  const api = context.XInteractionPoster
  await api.loadHistory()
  api.snapshot().sourceQueue.push({ id: 'toutiao:seat', sourceType: 'news', source: 'toutiao', text: headline })
  await api.buildPublishList(1)
  const [queued] = api.snapshot().publishQueue
  assert.equal(queued.source, 'toutiao')
  assert.equal(queued.text, draft)
  assert.equal(queued.topic, '零重力座椅使用边界')
  assert.doesNotMatch(source, /qualityReason\(|duplicateReason\(/)
})

test('DeepSeek post rewrite accepts a nonempty draft without extra formatting gates', () => {
  assert.deepEqual(background.parseSourceRewrite('{"skip":false,"topic":"表达方式影响讨论","post":"首句\\n正文"}'), {
    skip: false, topic: '表达方式影响讨论', post: '首句\n正文',
  })
  assert.deepEqual(background.parseSourceRewrite('{"skip":true,"topic":"","post":""}'), {
    skip: true, topic: '', post: '',
  })
  assert.deepEqual(background.parseSourceRewrite('模型写好的一段正文。', '某个具体新闻标题'), {
    skip: false, topic: '某个具体新闻标题', post: '模型写好的一段正文。',
  })
  assert.deepEqual(background.parseSourceRewrite('{"skip":false,"post":"另一段正文。"}', '某个具体新闻标题'), {
    skip: false, topic: '某个具体新闻标题', post: '另一段正文。',
  })
  assert.throws(() => background.parseSourceRewrite('直接照抄原文'), /可用草稿/)
  assert.throws(() => background.parseSourceRewrite('{broken', '某个具体新闻标题'), /可解析的草稿/)
})

test('scheduled poster recognizes X duplicate warning without treating unrelated alerts as duplicates', () => {
  const previousDocument = global.document
  const duplicate = { innerText: 'Whoops! You already said that.' }
  const unrelated = { innerText: 'Something went wrong.' }
  global.document = { querySelectorAll: () => [duplicate, unrelated] }
  try {
    assert.deepEqual(poster.duplicatePostNoticeNodes(), [duplicate])
    global.document = { querySelectorAll: () => [{ innerText: '你已经说过了' }] }
    assert.equal(poster.duplicatePostNoticeNodes().length, 1)
  } finally {
    global.document = previousDocument
  }
})

test('post draft clear removes a rejected duplicate from the inline composer', async () => {
  const draft = require('../../tools/x-reply-clipboard-extension/draftFill.js')
  const previousDocument = global.document
  const previousWindow = global.window
  const editor = {
    innerText: '已经发过的内容',
    parentElement: null,
    closest: () => null,
    getBoundingClientRect: () => ({ width: 200, height: 60 }),
    focus() {},
  }
  global.document = {
    querySelectorAll: () => [editor],
    execCommand(command) {
      if (command === 'delete') editor.innerText = ''
      return true
    },
  }
  global.window = {}
  try {
    assert.equal((await draft.clearReplyComposer('post')).ok, true)
    assert.equal(editor.innerText, '')
  } finally {
    global.document = previousDocument
    global.window = previousWindow
  }
})

test('a saved duplicate post is removed from the queue before the next send', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const listeners = new Set()
  const editor = {
    innerText: '重复的第一条',
    isConnected: true,
    closest: () => null,
    getBoundingClientRect: () => ({ width: 200, height: 60 }),
  }
  const submit = {
    disabled: false,
    getAttribute: () => null,
    closest: () => null,
    getBoundingClientRect: () => ({ width: 40, height: 20 }),
  }
  const body = {}
  editor.parentElement = { parentElement: body, querySelector: () => submit }
  const alert = { innerText: 'Whoops! You already said that.' }
  const window = {
    location: { pathname: '/home' },
    setTimeout,
    addEventListener: (_name, fn) => listeners.add(fn),
    removeEventListener: (_name, fn) => listeners.delete(fn),
    postMessage(message) {
      if (message.direction !== 'request') return
      if (message.clear) editor.innerText = ''
      for (const listener of listeners) listener({ source: window, data: {
        channel: message.channel, direction: 'response', requestId: message.requestId, result: { ok: true },
      } })
    },
  }
  const saved = {
    running: true,
    count: 0,
    currentPost: '重复的第一条',
    currentSourceId: 'opinion:first',
    lastError: '没有确认推文发送成功',
    nextPostAt: Date.now() + 60000,
    publishQueue: [{ id: 'opinion:first', sourceType: 'news', draftPolicyVersion: poster.DRAFT_POLICY_VERSION, text: '重复的第一条' }, { id: 'opinion:second', sourceType: 'news', draftPolicyVersion: poster.DRAFT_POLICY_VERSION, text: '另一条' }],
  }
  const sessionStorage = {
    getItem: () => JSON.stringify(saved),
    setItem() {},
    removeItem() {},
  }
  const document = {
    body,
    querySelectorAll(selector) {
      if (selector.includes('tweetTextarea_0')) return [editor]
      if (selector.includes('tweetButtonInline')) return [submit]
      if (selector.includes('[role="alert"]')) return [alert]
      return []
    },
  }
  const chrome = { storage: { local: { async get() { return {} }, async set() {} } } }
  const context = vm.createContext({ window, document, sessionStorage, chrome, setTimeout, clearTimeout, URL, console })
  vm.runInContext(source, context)
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('duplicate post was not skipped')), 3000)
    context.XInteractionPoster.restore((snapshot) => {
      if (!snapshot.status.startsWith('X 提示这条内容已说过')) return
      clearTimeout(timeout)
      assert.deepEqual(Array.from(snapshot.publishQueue, (item) => item.id), ['opinion:second'])
      assert.equal(editor.innerText, '')
      assert.equal(snapshot.count, 0)
      context.XInteractionPoster.stop()
      resolve()
    })
  })
})

test('legacy queued drafts are cleared instead of being sent after the quality update', async () => {
  const source = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const listeners = new Set()
  const editor = {
    innerText: '旧钩子\n\n旧正文，这一版没有经过新规则筛选',
    closest: () => null,
    getBoundingClientRect: () => ({ width: 200, height: 60 }),
  }
  const submit = { disabled: false, closest: () => null, getAttribute: () => null, getBoundingClientRect: () => ({ width: 40, height: 20 }) }
  const body = {}
  editor.parentElement = { parentElement: body, querySelector: () => submit }
  const window = {
    location: { pathname: '/home' }, setTimeout,
    addEventListener: (_name, fn) => listeners.add(fn),
    removeEventListener: (_name, fn) => listeners.delete(fn),
    postMessage(message) {
      if (message.direction !== 'request') return
      if (message.clear) editor.innerText = ''
      for (const listener of listeners) listener({ source: window, data: {
        channel: message.channel, direction: 'response', requestId: message.requestId, result: { ok: true },
      } })
    },
  }
  const text = '旧钩子\n旧正文，这一版没有经过新规则筛选'
  const saved = { running: true, currentPost: text, currentSourceId: 'legacy', publishQueue: [{ id: 'legacy', text }] }
  const sessionStorage = { getItem: () => JSON.stringify(saved), setItem() {}, removeItem() {} }
  const document = { body, querySelectorAll(selector) {
    if (selector.includes('tweetTextarea_0')) return [editor]
    if (selector.includes('tweetButtonInline')) return [submit]
    return []
  } }
  const chrome = { storage: { local: { async get() { return {} }, async set() {} } } }
  const context = vm.createContext({ window, document, sessionStorage, chrome, setTimeout, clearTimeout, URL, console })
  vm.runInContext(source, context)
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('legacy draft was not skipped')), 3000)
    context.XInteractionPoster.restore((snapshot) => {
      if (!snapshot.status.startsWith('已清理旧版素材草稿')) return
      clearTimeout(timeout)
      assert.equal(editor.innerText, '')
      assert.equal(snapshot.publishQueue.length, 0)
      assert.equal(snapshot.count, 0)
      context.XInteractionPoster.stop()
      resolve()
    })
  })
})

test('picks the topmost unseen post that still has a reply button', () => {
  const processed = new Set(['2'])
  const next = loop.nextTweet(
    [
      { id: '2', top: 10, replyButton: {} },
      { id: '3', top: 400, replyButton: {} },
      { id: '1', top: 0, replyButton: null },
      { id: '4', top: 80, replyButton: {} },
    ],
    processed,
  )

  assert.equal(next.id, '4')
})

test('recognizes the X reply-permission modal without mistaking other dialogs for it', () => {
  assert.equal(loop.isReplyRestrictedText('Who can reply?\nOnly some accounts can reply.\nSee conversation\nGot It'), true)
  assert.equal(loop.isReplyRestrictedText('谁可以回复？\n只有部分账号可以回复\n知道了'), true)
  assert.equal(loop.isReplyRestrictedText('Who can reply?\nEveryone can reply.'), false)
  assert.equal(loop.isReplyRestrictedText('Something went wrong. Please try again.'), false)
})

test('reloads after 35 successful replies and after the timeline stalls', () => {
  assert.deepEqual(loop.shouldReload({ pageCount: 35, succeeded: 35, stalled: false }), {
    reload: true,
    reason: 'batch',
  })
  assert.deepEqual(loop.shouldReload({ pageCount: 8, succeeded: 8, stalled: true }), {
    reload: true,
    reason: 'stalled',
  })
  assert.deepEqual(loop.shouldReload({ pageCount: 0, succeeded: 0, stalled: true }), {
    reload: false,
    reason: '',
  })
  assert.equal(loop.BATCH_SIZE, 35)
  assert.equal(loop.ROUNDS_PER_RUN, 5)
  assert.equal(loop.RUN_SIZE, 175)
  assert.deepEqual(loop.batchTransition({ pageCount: 34, completedRounds: 0 }), {
    action: 'continue',
    completedRounds: 0,
    pageCount: 34,
  })
  assert.deepEqual(loop.batchTransition({ pageCount: 35, completedRounds: 0 }), {
    action: 'reload',
    completedRounds: 1,
    pageCount: 0,
  })
  assert.deepEqual(loop.batchTransition({ pageCount: 35, completedRounds: 4 }), {
    action: 'complete',
    completedRounds: 5,
    pageCount: 0,
  })
})

test('creates one persisted-size random execution plan within the configured ranges', () => {
  const minimumPlan = loop.createRunPlan(() => 0)
  assert.deepEqual(minimumPlan, { pace: 'boundary', rounds: 2, roundTargets: [20, 20], total: 40 })

  const maximumPlan = loop.createRunPlan(() => 1)
  assert.deepEqual(maximumPlan, { pace: 'boundary', rounds: 3, roundTargets: [30, 30, 30], total: 90 })
  assert.equal(loop.randomReplyDelaySeconds(() => 0), 6)
  assert.equal(loop.randomReplyDelaySeconds(() => 1), 10)
  assert.equal(loop.randomCycleDelayMs(() => 0), 90 * 60 * 1000)
  assert.equal(loop.randomCycleDelayMs(() => 1), 120 * 60 * 1000)
  assert.equal(loop.randomCycleDelayMs(() => 0, 'boundary', 0), 150 * 60 * 1000)
  assert.equal(loop.randomReplyDelaySeconds(() => 0, 'boundary', 3), 4)
  assert.equal(loop.createRunPlan(() => 0, 'boundary', 3).roundTargets[0], 24)
  assert.equal(loop.createRunPlan(() => 0, 'boundary', 'explore').roundTargets[0], 20)
  assert.equal(loop.boundaryGearName(1), '起步')
  assert.equal(loop.formatSchedule('boundary', 1).cycleDelay, '90～120 分钟')
  assert.equal(loop.formatSchedule('boundary', 0).phaseLabel, '降档')
  assert.deepEqual(loop.createRunPlan(() => 0, 'boundary', 'probe'), { pace: 'boundary', rounds: 1, roundTargets: [1], total: 1 })
  assert.equal(loop.randomReplyDelaySeconds(() => 0, 'boundary', 'probe'), 8)
  assert.equal(loop.boundaryProbeCooldownMs(1), 15 * 60 * 1000)
  assert.equal(loop.boundaryProbeCooldownMs(6), 120 * 60 * 1000)

  assert.deepEqual(loop.SCHEDULE_PROFILES.map((item) => item.label), ['慢', '中', '边界测试', '快', '超快'])
  assert.deepEqual(loop.SCHEDULE_PROFILES.map((item) => item.roundIntervalSeconds), [300, 240, 180, 120, 60])
  assert.equal(loop.formatSchedule('boundary').roundInterval, '3 分钟')
  assert.equal(loop.DEFAULT_SCHEDULE_PACE, 'boundary')
  assert.equal(loop.schedulePaceIndex('slow'), 0)
  assert.equal(loop.schedulePaceIndex('turbo'), 4)
  assert.equal(loop.scheduleProfile('missing').id, 'boundary')
  assert.equal(loop.createRunPlan(() => 0, 'slow').rounds, 2)
  assert.equal(loop.createRunPlan(() => 0, 'slow').roundTargets[0], 12)
  assert.equal(loop.createRunPlan(() => 1, 'turbo').rounds, 8)
  assert.equal(loop.createRunPlan(() => 1, 'turbo').roundTargets[0], 55)
  assert.equal(loop.randomReplyDelaySeconds(() => 0, 'turbo'), 2)
  assert.equal(loop.randomReplyDelaySeconds(() => 1, 'fast'), 6)
  assert.deepEqual([...loop.COMMENT_BROWSE_PAUSE_MS], [1000, 3000, 5000, 8000])
  assert.equal(loop.randomCommentBrowsePauseMs(() => 0), 1000)
  assert.equal(loop.randomCommentBrowsePauseMs(() => 1), 8000)
  const browseSamples = new Set(Array.from({ length: 24 }, () => loop.randomCommentBrowsePauseMs()))
  for (const sample of browseSamples) assert.ok(loop.COMMENT_BROWSE_PAUSE_MS.includes(sample))
  assert.equal(loop.randomCycleDelayMs(() => 0, 'turbo'), 20 * 60 * 1000)
  assert.equal(loop.randomCycleDelayMs(() => 1, 'slow'), 6 * 60 * 60 * 1000)
  assert.equal(loop.formatSchedule('medium').cycleDelay, '2～3 小时')
  assert.equal(loop.formatSchedule('fast').cycleDelay, '60～90 分钟')
  assert.equal(loop.formatSchedule('turbo').replyDelay, '2～4 秒')
  assert.deepEqual(loop.scheduleBounds(), { minReplies: 12, maxReplies: 55, minRounds: 2, maxRounds: 8 })
})

test('browse pause waits on the post and cancels before a comment is sent', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  async function browseBeforeComment\(tweet\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const replyOnceBody = source.match(/async function replyOnce\(tweet, replyText\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(replyOnceBody)
  assert.ok(replyOnceBody.includes('publishReply(composer, outgoing)'))
  assert.ok(replyOnceBody.indexOf('await browseBeforeComment(tweet)') < replyOnceBody.indexOf('openComposer(tweet)'))
  assert.ok(replyOnceBody.indexOf('await browseBeforeComment(tweet)') < replyOnceBody.indexOf('publishReply(composer, outgoing)'))
  assert.match(source, /if \(!existingText\) \{\s*composer = existingComposer;\s*\}/)
  assert.match(source, /if \(browse === "risk-yield" \|\| browse === "stopped"\) return "stopped"/)
  assert.match(source, /if \(result === "stopped"\) \{\s*if \(riskRoundRequested\) return advanceRoundAfterRisk\(\);\s*break;\s*\}/)
  assert.doesNotMatch(source, /评论前会在这条帖子上随机停留 1、3、5 或 8 秒，再回复。/)
  assert.equal(source.includes('await sleepActive(300)'), false)
  const scrolled = []
  const article = { isConnected: true, scrollIntoView(options) { scrolled.push(options) } }
  let now = 1_000
  const state = { stopping: false, running: true, status: '' }
  let renders = 0
  const sandbox = vm.createContext({
    state,
    article,
    riskRoundPending: () => false,
    findReplyRestrictionDialog: () => false,
    dailyPostLimitVisible: () => false,
    renderPanel() { renders += 1 },
    loopApi: { randomCommentBrowsePauseMs: () => 1000 },
    sleep: async (ms) => { now += ms },
    Date: { now: () => now },
    Math,
  })
  vm.runInContext(`${helper}\nglobalThis.browse = browseBeforeComment`, sandbox)
  assert.equal(await vm.runInContext('browse({ article })', sandbox), '')
  assert.equal(now, 2_000)
  assert.equal(scrolled.length, 1)
  assert.equal(scrolled[0].block, 'center')
  assert.equal(scrolled[0].inline, 'nearest')
  assert.match(state.status, /正在浏览这条帖子，约 1 秒后评论/)
  assert.equal(renders, 1)

  state.assistantMode = 'notifications'
  assert.equal(await vm.runInContext('browse({ article })', sandbox), '')
  assert.equal(now, 2_000)
  assert.equal(scrolled.length, 1)
  state.assistantMode = 'timeline'

  now = 5_000
  state.stopping = false
  state.running = true
  sandbox.sleep = async () => { state.stopping = true }
  assert.equal(await vm.runInContext('browse({ article })', sandbox), 'stopped')

  now = 8_000
  state.stopping = false
  state.running = true
  sandbox.riskRoundPending = () => true
  sandbox.sleep = async () => { throw new Error('limited browse must not keep waiting') }
  assert.equal(await vm.runInContext('browse({ article })', sandbox), 'risk-yield')
})

test('reply pace rows label the default for the current reply task', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function replyPaceName\(profile, mode\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const sandbox = vm.createContext({ loopApi: loop })
  vm.runInContext(`${helper}\nglobalThis.nameFor = replyPaceName`, sandbox)
  assert.equal(sandbox.nameFor({ id: 'medium', label: '中' }, 'notifications'), '2 小时')
  assert.equal(sandbox.nameFor({ id: 'fast', label: '快' }, 'notifications'), '4 小时')
  assert.equal(sandbox.nameFor({ id: 'boundary', label: '边界测试' }, 'notifications'), '24 小时（默认）')
  assert.equal(sandbox.nameFor({ id: 'boundary', label: '边界测试' }, 'timeline'), '边界测试（默认）')
  assert.equal(sandbox.nameFor({ id: 'slow', label: '慢' }, 'kol'), '慢（默认）')
  assert.equal(sandbox.nameFor({ id: 'turbo', label: '超快' }, 'notifications'), '8 小时')
  assert.match(source, /<span data-xrc-pace-name>\$\{name\}<\/span>/)
  assert.match(source, /name\.textContent = replyPaceName\(loopApi\.scheduleProfile\(label\.dataset\.xrcPaceLabel\), replyViewKey\)/)
})

test('boundary testing keeps automation running through personal work hours', () => {
  const mondayLunch = new Date(2026, 9, 19, 12, 30).getTime()
  const mondayEvening = new Date(2026, 9, 19, 18, 0).getTime()
  const mondayMorning = new Date(2026, 9, 19, 10, 0).getTime()
  const saturday = new Date(2026, 9, 17, 12, 30).getTime()
  assert.equal(loop.nextAvailableAt(mondayMorning), mondayMorning)
  assert.equal(loop.nextAvailableAt(mondayLunch), mondayLunch)
  assert.equal(loop.nextAvailableAt(mondayEvening), mondayEvening)
  assert.equal(loop.nextAvailableAt(saturday), saturday)
})

test('first pace migration selects boundary testing instead of leaving turbo highlighted', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  assert.match(source, /const needsBoundaryMigration = Number\(stored\?\.\[SCHEDULE_DEFAULT_VERSION_KEY\] \|\| 0\) < 2/)
  assert.match(source, /const pace = needsBoundaryMigration\s*\n\s*\? loopApi\.DEFAULT_SCHEDULE_PACE/)
  assert.match(source, /\[SCHEDULE_DEFAULT_VERSION_KEY\]: 2/)
})

test('commenting on KOL accounts uses four per-account limits and finishes after one pass', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const kolRoster = require('../../tools/x-reply-clipboard-extension/kolRoster.js')
  assert.match(source, /KOL_REPLIES_PER_HANDLE = Object\.freeze\(\{ slow: 3, medium: 5, fast: 7, turbo: 11/)
  assert.match(source, /state\.assistantMode === "kol" && state\.pageCount >= currentRoundTarget\(\)/)
  assert.match(source, /data-xrc-reply-pace-kol>\$\{kolPaceTableHtml\(\)\}/)
  assert.match(source, /const handlesPerTask = Number\(kolRoster\?\.KOL_DAILY_SIZE\) \|\| 5/)
  assert.match(source, /label: "一次大V", value: \(\) => `\$\{handlesPerTask\} 个`/)
  assert.match(source, /label: "每个大V", value: \(profile\) => `\$\{KOL_REPLIES_PER_HANDLE\[profile\.id\]\} 条`/)
  assert.match(source, /if \(state\.assistantMode === "kol"\) \{\s*const aligned = await alignKolProfileToVisitOrder\(\)/)
  const definition = source.match(/  async function rotateKolProfileAndResume\(message\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  assert.match(definition, /nextUnvisitedHandle/)
  assert.doesNotMatch(definition, /slice\(currentIndex/)
  const destinations = []
  let current = 'a'
  const state = { kolVisitedHandles: [], completedRounds: 0, pageCount: 3, total: 3, status: '' }
  const context = vm.createContext({
    state,
    kolRoster,
    ensureKolVisitOrder: async () => ['c', 'a', 'b'],
    persistKolCycle: async () => {},
    currentKolHandleFromPath: () => current,
    finishKolCycle: async () => 'complete',
    endKolEmptyCycle: async () => 'stopped',
    renderPanel: () => {},
    writeSaved: () => {},
    window: { location: { origin: 'https://x.com', assign: (url) => destinations.push(url) } },
  })
  vm.runInContext(`${definition}\nglobalThis.rotate = rotateKolProfileAndResume`, context)
  assert.equal(await context.rotate(), 'reload')
  assert.equal(destinations[0], 'https://x.com/c?xrcAssistant=kol')
  assert.equal(state.pageCount, 0)
  current = 'c'
  state.pageCount = 5
  assert.equal(await context.rotate(), 'reload')
  assert.equal(destinations[1], 'https://x.com/b?xrcAssistant=kol')
  assert.doesNotMatch(definition, /xrcStart=1/)
  const align = source.match(/async function alignKolProfileToVisitOrder\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(align)
  assert.doesNotMatch(align, /xrcStart=1/)
  current = 'b'
  state.pageCount = 7
  assert.equal(await context.rotate(), 'complete')
  assert.equal(destinations.length, 2)
  assert.equal(state.completedRounds, 3)
})

test('an unreachable KOL profile is skipped immediately and the whole task stays unblocked', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function kolUnreachableReason\(root = document\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  assert.match(source, /已跳过，换下一位/)
  assert.match(source, /账号已停用/)
  assert.match(source, /if \(mode === "kol" && \(kolHandoff \|\| noteUnreachableKol\(\)\)\) return \{ ok: true, phase: "running" \}/)
  assert.doesNotMatch(source.match(/  function noteUnreachableKol\(\) \{[\s\S]*?\n  \}/)?.[0] || '', /blocked:\s*true/)
  const context = vm.createContext({})
  vm.runInContext(`${definition}\nglobalThis.reason = kolUnreachableReason`, context)
  const page = ({ name = '', headings = '', tweets = false, body = '' } = {}) => ({
    querySelector(selector) {
      if (selector !== '[data-testid="primaryColumn"]') return null
      return {
        innerText: body,
        querySelector(inner) {
          if (inner === 'article[data-testid="tweet"]') return tweets ? { innerText: 'tweet' } : null
          if (inner === '[data-testid="UserName"]') return name ? { innerText: name } : null
          return null
        },
        querySelectorAll() {
          return headings ? [{ innerText: headings }] : []
        }
      }
    }
  })
  assert.equal(context.reason(page({ name: 'Account suspended' })), '账号已停用')
  assert.equal(context.reason(page({ headings: '账号已被停用' })), '账号已停用')
  assert.equal(context.reason(page({ headings: "This account doesn’t exist" })), '账号不存在')
  assert.equal(context.reason(page({ headings: '此账号不存在' })), '账号不存在')
  assert.equal(context.reason(page({ name: 'Account suspended', tweets: true })), '')
  assert.equal(context.reason(page({ name: 'Ada', headings: 'Posts' })), '')
})

test('KOL rounds shuffle once and built-in rosters rotate every seven Beijing days', () => {
  const kol = require('../../tools/x-reply-clipboard-extension/kolRoster.js')
  const day0 = Date.parse('2026-01-05T00:30:00+08:00')
  const day6 = Date.parse('2026-01-11T23:00:00+08:00')
  const day7 = Date.parse('2026-01-12T00:30:00+08:00')
  const day14 = Date.parse('2026-01-19T00:30:00+08:00')
  assert.equal(kol.KOL_POOL_DAYS, 7)
  assert.equal(kol.poolIndex(day0), 0)
  assert.equal(kol.poolIndex(day6), 0)
  assert.equal(kol.poolIndex(day7), 1)
  assert.equal(kol.poolIndex(day14), 0)
  assert.notDeepEqual(
    kol.poolHandles(0).map((handle) => handle.toLowerCase()).sort(),
    kol.poolHandles(1).map((handle) => handle.toLowerCase()).sort(),
  )
  const input = ['a', 'b', 'c', 'd']
  let draw = 0
  const draws = [0, 0, 0]
  const shuffled = kol.shuffleHandles(input, () => draws[draw++] ?? 0)
  assert.deepEqual(shuffled, ['b', 'c', 'd', 'a'])
  assert.deepEqual(input, ['a', 'b', 'c', 'd'])
  assert.equal(kol.nextUnvisitedHandle(shuffled, ['b']), 'c')
  assert.equal(kol.nextUnvisitedHandle(shuffled, ['b', 'C', 'd', 'a']), '')
  const active = { active: true, order: ['b', 'c', 'd', 'a'], visited: ['b'], createdAt: day0 }
  const reused = kol.navigationOrder(active, ['a', 'b', 'c', 'd'], () => 0)
  assert.equal(reused.reused, true)
  assert.equal(kol.nextUnvisitedHandle(reused.order, reused.visited), 'c')
  const exhausted = kol.navigationOrder({ active: true, order: ['b', 'a'], visited: ['b', 'a'] }, ['a', 'b'], () => 0)
  assert.equal(exhausted.reused, false)
  assert.deepEqual(exhausted.visited, [])
  const weekOne = kol.resolveKolRoster({ storedHandles: kol.KOL_CATALOG, meta: null, now: day0 })
  assert.equal(weekOne.custom, false)
  assert.equal(weekOne.source, 'leaderboard')
  assert.deepEqual(weekOne.handles, [])
  const weekTwo = kol.resolveKolRoster({ storedHandles: weekOne.handles, meta: weekOne.meta, now: day7 })
  assert.deepEqual(weekTwo.handles, [])
  assert.equal(weekTwo.source, 'leaderboard')
  const empty = kol.resolveKolRoster({ storedHandles: '', meta: null, now: day7 })
  assert.equal(empty.custom, false)
  assert.deepEqual(empty.handles, [])
  const custom = kol.resolveKolRoster({ storedHandles: ['alpha_one', 'beta_two'], meta: null, now: day0 })
  assert.equal(custom.custom, true)
  assert.deepEqual(custom.handles, ['alpha_one', 'beta_two'])
  const customLater = kol.resolveKolRoster({ storedHandles: custom.handles, meta: custom.meta, now: day14 })
  assert.equal(customLater.custom, true)
  assert.deepEqual(customLater.handles, ['alpha_one', 'beta_two'])
  assert.equal(customLater.persist, false)
  const pinnedPool = kol.resolveKolRoster({ storedHandles: kol.poolHandles(1), meta: null, now: day0 })
  assert.equal(pinnedPool.custom, false)
  assert.equal(pinnedPool.source, 'leaderboard')
  assert.deepEqual(pinnedPool.handles, [])
  const first = background.taskPageUrl('kol', 'https://x.com/home', { kolHandles: ['alpha', 'beta', 'gamma'] })
  const second = background.taskPageUrl('kol', 'https://x.com/home', { kolHandles: ['alpha', 'beta', 'gamma'] })
  assert.equal(first, 'https://x.com/alpha')
  assert.equal(second, first)
  assert.equal(
    background.taskPageUrl('kol', 'https://x.com/home', {
      kolHandles: ['alpha', 'beta', 'gamma'],
      kolVisitOrder: ['gamma', 'alpha', 'beta'],
      kolVisitedHandles: ['gamma'],
    }),
    'https://x.com/alpha',
  )
  assert.equal(
    background.taskPageUrl('kol', 'https://x.com/beta', {
      currentUrl: 'https://x.com/beta',
      kolHandles: ['alpha', 'beta', 'gamma'],
      kolVisitOrder: ['gamma', 'alpha'],
    }),
    'https://x.com/beta',
  )
  const store = kol.writeCycleRecord(null, 'Alice', { active: true, order: ['a'] })
  assert.deepEqual(kol.readCycleRecord(store, '@alice').order, ['a'])
  assert.equal(kol.readCycleRecord(store, 'bob'), null)
})

test('daily KOL roster uses qualified home authors, stays fixed today, and falls back when sparse', () => {
  const kol = require('../../tools/x-reply-clipboard-extension/kolRoster.js')
  const today = Date.parse('2026-11-05T12:00:00+08:00')
  const tomorrow = today + 86400000
  const post = (handle, likes, reposts = 12, text = '今天的中文原创内容', at = today) =>
    ({ handle, likes, reposts, text, at })
  const posts = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta']
    .map((handle, index) => post(handle, 400 - index * 25))
  assert.equal(kol.qualifyingDailyPost(post('low', 99), today), null)
  assert.equal(kol.qualifyingDailyPost(post('english', 400, 20, 'English only'), today), null)
  assert.equal(kol.qualifyingDailyPost(post('english', 400, 20, 'English only'), today, 'en')?.handle, 'english')
  assert.equal(kol.qualifyingDailyPost({ ...post('repeat', 400), repost: true }, today), null)
  const sparse = kol.collectDailyCandidates(null, 'myaccount', posts.slice(0, 4), today)
  assert.equal(kol.resolveKolRoster({ discovery: sparse, account: 'myaccount', now: today }).source, 'leaderboard')
  assert.deepEqual(kol.resolveKolRoster({ discovery: sparse, account: 'myaccount', now: today }).handles, [])
  const collected = kol.collectDailyCandidates(sparse, 'myaccount', posts.slice(4), today)
  assert.deepEqual(kol.dailyHandles(collected, 'myaccount', today), ['alpha', 'beta', 'gamma', 'delta', 'epsilon'])
  const extra = kol.collectDailyCandidates(collected, 'myaccount', [post('newstar', 2000)], today)
  const tomorrowPosts = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'newstar']
    .map((handle, index) => post(handle, 500 - index * 20, 15, '明天的中文原创内容', tomorrow))
  const nextDiscovery = kol.collectDailyCandidates(extra, 'myaccount', tomorrowPosts, tomorrow)
  assert.equal(kol.dailyHandles(nextDiscovery, 'myaccount', tomorrow, ['alpha', 'beta', 'gamma', 'delta', 'epsilon'])[0], 'newstar')
  assert.equal(kol.resolveKolRoster({ discovery: nextDiscovery, account: 'myaccount', now: tomorrow }).source, 'leaderboard')
  const custom = kol.resolveKolRoster({ storedHandles: ['my_one', 'my_two'], meta: null,
    discovery: nextDiscovery, account: 'myaccount', now: tomorrow })
  assert.equal(custom.source, 'custom')
  assert.deepEqual(custom.handles, ['my_one', 'my_two'])
})

test('timeline discovery stores qualified authors from the current X home page', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  async function collectDailyKolFromHome\(tweets, now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const marketDefinition = source.match(/  function kolLeaderboardMarket\(handle = [\s\S]*?\n  \}/)?.[0]
  assert.ok(definition && marketDefinition)
  const kol = require('../../tools/x-reply-clipboard-extension/kolRoster.js')
  const now = Date.parse('2026-11-05T12:00:00+08:00')
  const stored = {}
  const context = vm.createContext({
    state: { assistantMode: 'timeline' }, window: { location: { pathname: '/home' } },
    kolRoster: kol, lastKolDiscoveryAt: 0, currentAccountHandle: () => 'myaccount',
    taskSnapshotAccount: '', lastKnownAccountHandle: '',
    XrcPrunePosts: { readPostMetrics: () => ({ likes: 350, reposts: 12, repost: false }) },
    chrome: { storage: { local: {
      async get(key) { return { [key]: stored[key] } },
      async set(value) { Object.assign(stored, value) },
    } } },
  })
  vm.runInContext(`${marketDefinition}\n${definition}\nglobalThis.collect = collectDailyKolFromHome`, context)
  await context.collect([{ authorHandle: 'activewriter', tweetText: '今天的中文原创内容', timestamp: now,
    article: { innerText: '今天的中文原创内容' } }], now)
  assert.equal(stored[kol.KOL_DISCOVERY_KEY].byAccount.myaccount.candidates.activewriter.handle, 'activewriter')
})

test('background KOL launch reads the current account daily roster from extension storage', async () => {
  const originalChrome = globalThis.chrome
  const kol = require('../../tools/x-reply-clipboard-extension/kolRoster.js')
  const now = Date.parse('2026-11-05T12:00:00+08:00')
  const posts = ['authora', 'authorb', 'authorc', 'authord', 'authore']
    .map((handle, index) => ({ handle, text: '今天的中文原创帖', likes: 400 - index * 20, reposts: 12, at: now }))
  const local = { [kol.KOL_DISCOVERY_KEY]: kol.collectDailyCandidates(null, 'myaccount', posts, now) }
  globalThis.chrome = { storage: { local: {
    async get(keys) { return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map((key) => [key, local[key]])) },
    async set(value) { Object.assign(local, value) },
  } } }
  try {
    local[kol.KOL_ROSTER_KEY] = { custom: false, taskBatch: { handles: ['board_a', 'board_b', 'board_c', 'board_d', 'board_e'] } }
    const handles = await background.readKolHandles(now, 'myaccount')
    assert.deepEqual(handles, ['board_a', 'board_b', 'board_c', 'board_d', 'board_e'])
    assert.deepEqual(kol.dailyHandles(local[kol.KOL_DISCOVERY_KEY], 'myaccount', now), ['authora', 'authorb', 'authorc', 'authord', 'authore'])
  } finally {
    globalThis.chrome = originalChrome
  }
})

test('a disabled reply button is retried on a local timer and cancelled when the task stops', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  async function waitUntilReplyButtonReady\(tweet, ms, plan\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  assert.match(source, /result === "reply-disabled"[\s\S]*replyButtonRetryPlan\(misses\)/)
  assert.match(source, /waitUntilReplyButtonReady\(next, plan\.delaySeconds \* 1000, plan\)/)
  assert.match(source, /if \(waited === "stopped"\) \{\s*if \(riskRoundRequested\) return advanceRoundAfterRisk\(\);\s*break;\s*\}/)
  assert.match(source, /这条帖子的评论按钮一直不可用，已跳过/)
  let now = 10_000
  let enabled = false
  const state = { stopping: false, running: true, status: '' }
  const button = { disabled: true }
  const article = { isConnected: true, scrollIntoView() {} }
  const sandbox = vm.createContext({
    article,
    state,
    Date: { now: () => now },
    Math,
    riskRoundPending: () => false,
    findReplyRestrictionDialog: () => false,
    replyButtonForArticle: () => button,
    loopApi: { isSubmitEnabled: (item) => item && !item.disabled },
    renderPanel() {},
    sleep: async (ms) => {
      now += ms
      if (now >= 11_000) state.stopping = true
    },
  })
  vm.runInContext(`${helper}\nglobalThis.waitReady = waitUntilReplyButtonReady`, sandbox)
  assert.equal(await vm.runInContext('waitReady({ article }, 3000, { attempt: 1, limit: 3 })', sandbox), 'stopped')
  assert.match(state.status, /秒后重试同一条（1\/3）/)
  assert.equal(enabled, false)

  now = 20_000
  state.stopping = false
  state.running = true
  sandbox.sleep = async (ms) => {
    now += ms
    if (now >= 20_400) button.disabled = false
  }
  assert.equal(await vm.runInContext('waitReady({ article }, 3000, { attempt: 2, limit: 3 })', sandbox), 'ready')
})

test('a disabled reply button retries twice, then skips that post', () => {
  assert.equal(loop.REPLY_BUTTON_RETRY_LIMIT, 3)
  assert.equal(loop.REPLY_BUTTON_RETRY_SECONDS, 3)
  assert.deepEqual(loop.replyButtonRetryPlan(1), { action: 'retry', attempt: 1, limit: 3, delaySeconds: 3 })
  assert.deepEqual(loop.replyButtonRetryPlan(2), { action: 'retry', attempt: 2, limit: 3, delaySeconds: 3 })
  assert.deepEqual(loop.replyButtonRetryPlan(3), { action: 'skip', attempt: 3, limit: 3, delaySeconds: 0 })
})

test('treats a disabled Reply button and empty composer placeholders as not ready', () => {
  assert.equal(loop.isSubmitEnabled(null), false)
  assert.equal(loop.isSubmitEnabled({ disabled: true, getAttribute() { return null } }), false)
  assert.equal(
    loop.isSubmitEnabled({ disabled: false, getAttribute(name) { return name === 'aria-disabled' ? 'true' : null } }),
    false,
  )
  assert.equal(loop.isSubmitEnabled({ disabled: false, getAttribute() { return null } }), true)
  assert.equal(loop.composerText({ innerText: 'Post your reply' }), '')
  assert.equal(loop.composerText({ textContent: '  学习了 \u200b' }), '学习了')
})

test('reads a post id from a status permalink', () => {
  assert.equal(loop.statusIdFromHref('/Ocean_Yu1/status/1840000000000000000'), '1840000000000000000')
  assert.equal(loop.statusIdFromHref('https://x.com/Ocean_Yu1/status/99/photo/1'), '99')
  assert.equal(loop.statusIdFromHref('/home'), '')
})

test('reads and normalizes the post author handle from a status permalink', () => {
  assert.equal(loop.handleFromStatusHref('/Ocean_Yu1/status/1840000000000000000'), 'ocean_yu1')
  assert.equal(loop.handleFromStatusHref('https://x.com/TUARAN/status/99/photo/1'), 'tuaran')
  assert.equal(loop.handleFromStatusHref('/i/web/status/99'), '')
  assert.equal(loop.normalizeHandle('@TUARAN'), 'tuaran')
})

test('recognizes only notification tweets that reply to the signed-in account', () => {
  assert.equal(loop.isNotificationReplyText('Replying to @TUARAN', '@tuaran'), true)
  assert.equal(loop.isNotificationReplyText('正在回复 @tuaran', 'TUARAN'), true)
  assert.equal(loop.isNotificationReplyText('liked your reply', 'tuaran'), false)
  assert.equal(loop.isNotificationReplyText('Replying to @someone_else', 'tuaran'), false)
})

function proveOriginal(article, href) {
  const id = String(href).match(/\/status\/(\d+)/u)?.[1] || ''
  article.getAttribute = (name) => {
    if (name === 'data-xrc-conversation-id') return id
    if (name === 'data-xrc-in-reply-to') return ''
    return null
  }
  return article
}

test('notification conversation uses the nearest earlier post by the signed-in account', () => {
  const article = (href, text, original = false) => {
    const node = {
      parentElement: { closest() { return null } },
      querySelector(selector) {
        if (selector === 'a[href*="/status/"] time') return { closest() { return { getAttribute() { return href } } } }
        if (selector === '[data-testid="tweetText"]') return { innerText: text }
        return null
      },
    }
    return original ? proveOriginal(node, href) : node
  }
  const articles = [
    article('/me/status/100', '我的原帖', true),
    article('/other/status/101', '别人的中间回复'),
    article('/me/status/102', '我补充的上下文'),
    article('/friend/status/103', '对方最新回复'),
  ]
  const result = context.findConversation(articles, '103', 'me', 'friend')
  assert.equal(result.ownPost.text, '我补充的上下文')
  assert.equal(result.reply.text, '对方最新回复')
  assert.equal(result.rootPost.authorHandle, 'me')
  assert.equal(result.rootSettled, true)
  assert.equal(result.ownThread, true)
  assert.deepEqual(result.thread.map((turn) => turn.text), ['我的原帖', '别人的中间回复', '我补充的上下文', '对方最新回复'])
  assert.equal(context.allowsContinuedDialogue(result, 'me'), true)
  assert.equal(context.allowsContinuedDialogue(result, '@ME'), true)
  assert.equal(context.allowsContinuedDialogue(result, 'otheraccount'), false)
  assert.equal(context.findConversation(articles, '103', 'me', 'stranger'), null)
  assert.equal(context.findConversation([articles.at(-1)], '103', 'me', 'friend'), null)

  const foreign = [
    article('/friend/status/200', '别人的原帖', true),
    article('/me/status/201', '我之前回过一句'),
    article('/friend/status/202', '对方又回了我'),
  ]
  const foreignResult = context.findConversation(foreign, '202', 'me', 'friend')
  assert.equal(foreignResult.ownPost.text, '我之前回过一句')
  assert.equal(foreignResult.rootPost.authorHandle, 'friend')
  assert.equal(foreignResult.rootSettled, true)
  assert.equal(foreignResult.ownThread, false)
  assert.equal(context.allowsContinuedDialogue(foreignResult, 'me'), false)
  assert.equal(context.allowsContinuedDialogue(foreignResult, 'friend'), true)
})

test('interaction agent pool accounts can continue up to ten replies under someone else\'s root post', () => {
  const article = (handle, id, text, original = false) => {
    const href = `/${handle}/status/${id}`
    const node = {
      parentElement: { closest() { return null } },
      querySelector(selector) {
        if (selector === 'a[href*="/status/"] time') return { closest() { return { getAttribute() { return href } } } }
        if (selector === '[data-testid="tweetText"]') return { innerText: text }
        return null
      },
    }
    return original ? proveOriginal(node, href) : node
  }
  const rounds = []
  rounds.push(article('stranger', 200, '别人的原帖', true))
  for (let i = 0; i < 10; i += 1) {
    const friendId = 201 + i * 2
    const mineId = friendId + 1
    rounds.push(article('friend', friendId, `对方第 ${i + 1} 次`))
    rounds.push(article('tuaranx', mineId, `我的第 ${i + 1} 轮`))
  }
  rounds.push(article('friend', 221, '对方又来'))
  const ninth = context.findConversation(rounds, '221', 'tuaranx', 'friend')
  assert.equal(ninth.ownReplyCount, 10)
  assert.equal(context.replyLimitReached(ninth, 'tuaranx'), true)
  assert.equal(context.allowsContinuedDialogue(ninth, 'tuaranx'), false)
  const mid = context.findConversation(rounds.slice(0, 12), '205', 'tuaranx', 'friend')
  assert.equal(mid.ownReplyCount, 2)
  assert.equal(context.allowsContinuedDialogue(mid, 'tuaranx'), true)
  assert.equal(context.dialogueReplyCap('tuaranx'), 10)
  assert.equal(context.dialogueReplyCap('me'), 3)
})

test('notification dialogue stops after three replies by the signed-in account in one thread', () => {
  const article = (handle, id, text, original = false) => {
    const href = `/${handle}/status/${id}`
    const node = {
      parentElement: { closest() { return null } },
      querySelector(selector) {
        if (selector === 'a[href*="/status/"] time') return { closest() { return { getAttribute() { return href } } } }
        if (selector === '[data-testid="tweetText"]') return { innerText: text }
        return null
      },
    }
    return original ? proveOriginal(node, href) : node
  }
  const thread = [
    article('me', 100, '我的原帖', true),
    article('friend', 101, '第一次回复'), article('me', 102, '我的第一轮'),
    article('friend', 103, '第二次回复'), article('me', 104, '我的第二轮'),
    article('friend', 105, '第三次回复'), article('me', 106, '我的第三轮'),
    article('friend', 107, '第四次回复'),
  ]
  const second = context.findConversation(thread.slice(0, 6), '105', 'me', 'friend')
  assert.equal(second.ownReplyCount, 2)
  assert.equal(context.allowsContinuedDialogue(second, 'me'), true)
  const fourth = context.findConversation(thread, '107', 'me', 'friend')
  assert.equal(fourth.ownReplyCount, 3)
  assert.equal(context.replyLimitReached(fourth, 'me'), true)
  assert.equal(context.allowsContinuedDialogue(fourth, 'me'), false)
})

test('a foreign thread does not continue when our reply is first and lacks reply chrome', () => {
  const article = (href, text) => ({
    parentElement: { closest() { return null } },
    querySelector(selector) {
      if (selector === 'a[href*="/status/"] time') return { closest() { return { getAttribute() { return href } } } }
      if (selector === '[data-testid="tweetText"]') return { innerText: text, textContent: text }
      return null
    },
    querySelectorAll() { return [] },
  })
  const foreignTop = [
    article('/me/status/201', '我之前回过一句'),
    article('/friend/status/202', '对方又回了我'),
  ]
  const misplaced = context.findConversation(foreignTop, '202', 'me', 'friend', '202')
  assert.equal(misplaced.rootPost.authorHandle, 'me')
  assert.equal(misplaced.rootPost.isReply, false)
  assert.equal(misplaced.rootPost.originalProof, false)
  assert.equal(misplaced.rootSettled, false)
  assert.equal(misplaced.ownThread, false)
  assert.equal(context.allowsContinuedDialogue(misplaced, 'me'), false)

  const markedReply = article('/me/status/201', '我之前回过一句')
  markedReply.getAttribute = (name) => {
    if (name === 'data-xrc-conversation-id') return '200'
    if (name === 'data-xrc-in-reply-to') return '200'
    return null
  }
  const identified = context.findConversation([
    markedReply,
    article('/friend/status/202', '对方又回了我'),
  ], '202', 'me', 'friend', '202')
  assert.equal(identified.rootPost.isReply, true)
  assert.equal(identified.rootPost.conversationId, '200')
  assert.equal(identified.rootSettled, false)
  assert.equal(context.allowsContinuedDialogue(identified, 'me'), false)

  const own = [
    proveOriginal(article('/me/status/100', '我的原帖'), '/me/status/100'),
    article('/friend/status/101', '第一次回复'),
    article('/me/status/102', '我的第一轮'),
    article('/friend/status/103', '第二次回复'),
  ]
  const continued = context.findConversation(own, '103', 'me', 'friend', '103')
  assert.equal(continued.ownReplyCount, 1)
  assert.equal(continued.rootPost.originalProof, true)
  assert.equal(continued.rootSettled, true)
  assert.equal(context.allowsContinuedDialogue(continued, 'me'), true)
  assert.equal(context.findConversation(own, '103', 'me', 'friend', '999').rootSettled, false)

  const capped = [
    proveOriginal(article('/me/status/100', '我的原帖'), '/me/status/100'),
    article('/friend/status/101', '第一次回复'), article('/me/status/102', '我的第一轮'),
    article('/friend/status/103', '第二次回复'), article('/me/status/104', '我的第二轮'),
    article('/friend/status/105', '第三次回复'), article('/me/status/106', '我的第三轮'),
    article('/friend/status/107', '第四次回复'),
  ]
  const fourth = context.findConversation(capped, '107', 'me', 'friend', '107')
  assert.equal(fourth.ownReplyCount, 3)
  assert.equal(context.replyLimitReached(fourth, 'me'), true)
  assert.equal(context.allowsContinuedDialogue(fourth, 'me'), false)

  const gapReply = article('/friend/status/103', '对方回复')
  gapReply.getAttribute = (name) => {
    if (name === 'data-xrc-conversation-id') return '100'
    if (name === 'data-xrc-in-reply-to') return '999'
    return null
  }
  const gapped = context.findConversation([
    proveOriginal(article('/me/status/100', '我的原帖'), '/me/status/100'),
    gapReply,
  ], '103', 'me', 'friend', '103')
  assert.equal(gapped.rootSettled, false)
  assert.equal(context.allowsContinuedDialogue(gapped, 'me'), false)
})

test('thread proof reads conversation identity from the post props and ignores a quoted post', () => {
  const threadProof = require('../../tools/x-reply-clipboard-extension/threadProof.js')
  function article(href, legacy) {
    const attrs = {}
    const fiber = {
      memoizedProps: {
        tweet: {
          rest_id: legacy.id_str,
          legacy,
          quoted_status_result: {
            legacy: { id_str: '50', full_text: '引用', conversation_id_str: '50', in_reply_to_status_id_str: null },
          },
        },
      },
      return: null,
    }
    return {
      __reactFiber$test: fiber,
      parentElement: { closest() { return null } },
      getAttribute(name) { return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null },
      setAttribute(name, value) { attrs[name] = String(value) },
      removeAttribute(name) { delete attrs[name] },
      querySelector(selector) {
        if (selector === 'a[href*="/status/"] time') return { closest() { return { getAttribute() { return href } } } }
        if (selector === '[data-testid="tweetText"]') return { innerText: legacy.full_text, textContent: legacy.full_text }
        return null
      },
      querySelectorAll() { return [] },
    }
  }
  const root = article('/me/status/100', {
    id_str: '100', full_text: '我的原帖', conversation_id_str: '100', in_reply_to_status_id_str: null,
  })
  const mine = article('/me/status/201', {
    id_str: '201', full_text: '我之前回过一句', conversation_id_str: '200', in_reply_to_status_id_str: '200',
  })
  const reply = article('/friend/status/202', {
    id_str: '202', full_text: '对方又回了我', conversation_id_str: '200', in_reply_to_status_id_str: '201',
  })
  assert.equal(threadProof.annotateDocument({ querySelectorAll: () => [root, mine, reply] }), 3)
  assert.equal(root.getAttribute('data-xrc-conversation-id'), '100')
  assert.equal(root.getAttribute('data-xrc-in-reply-to'), '')
  assert.equal(mine.getAttribute('data-xrc-in-reply-to'), '200')
  const foreign = context.findConversation([mine, reply], '202', 'me', 'friend', '202')
  assert.equal(foreign.rootPost.isReply, true)
  assert.equal(foreign.rootSettled, false)
  assert.equal(context.allowsContinuedDialogue(foreign, 'me'), false)
  const direct = article('/friend/status/103', {
    id_str: '103', full_text: '对方回复', conversation_id_str: '100', in_reply_to_status_id_str: '100',
  })
  assert.equal(threadProof.annotateArticle(direct), true)
  const own = context.findConversation([root, direct], '103', 'me', 'friend', '103')
  assert.equal(own.rootPost.originalProof, true)
  assert.equal(own.ownReplyCount, 0)
  assert.equal(context.allowsContinuedDialogue(own, 'me'), true)
  const weak = article('/me/status/400', { id_str: '400', full_text: '只有会话编号', conversation_id_str: '400' })
  const weakReply = article('/friend/status/401', {
    id_str: '401', full_text: '回复', conversation_id_str: '400', in_reply_to_status_id_str: '400',
  })
  assert.equal(threadProof.annotateArticle(weak), true)
  assert.equal(threadProof.annotateArticle(weakReply), true)
  assert.equal(weak.getAttribute('data-xrc-conversation-id'), '400')
  assert.equal(weak.getAttribute('data-xrc-in-reply-to'), null)
  const matched = context.findConversation([weak, weakReply], '401', 'me', 'friend', '401')
  assert.equal(matched.rootPost.originalProof, true)
  assert.equal(matched.ownReplyCount, 0)
  assert.equal(context.allowsContinuedDialogue(matched, 'me'), true)
})

test('conversation reader distinguishes a missing target from an unloaded parent', () => {
  const article = (href) => ({
    querySelector(selector) {
      if (selector === 'a[href*="/status/"] time') return { closest: () => ({ getAttribute: () => href }) }
      return null
    },
    querySelectorAll: () => [],
  })
  const own = article('/me/status/100')
  const reply = article('/friend/status/101')
  assert.equal(context.conversationObservation([own, reply], '101', 'me').earlierOwnSeen, true)
  assert.equal(context.conversationObservation([reply], '101', 'me').earlierOwnSeen, false)
  assert.equal(context.conversationObservation([own], '101', 'me').targetSeen, false)
})

test('unreadable notification context is deferred without caching a permanent rejection', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  async function conversationOrFallback\(tweet, replyText\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const cache = new Map()
  const sandbox = vm.createContext({
    conversationForNotification: async () => { throw new Error('目标回复已显示，但上方未加载出本人帖子') },
    cacheNotificationContext: (id, value) => cache.set(id, value),
  })
  vm.runInContext(`${helper}\nglobalThis.read = conversationOrFallback`, sandbox)
  const result = await sandbox.read({ id: '101', authorHandle: 'friend' }, '你好')
  assert.equal(result.rootSettled, false)
  assert.match(result.lookupError, /上方未加载出本人帖子/)
  assert.equal(cache.size, 0)
  assert.match(source, /if \(settled\) \{\s*try \{ await persistNotificationProcessed\(next\.id\); \}/)
  assert.doesNotMatch(source, /最多约 10 秒/)
})

test('continued dialogue follows the active account root, not an earlier reply in someone else\'s thread', () => {
  const article = (href, text, replyingTo = '', original = false) => {
    const replyLine = replyingTo ? `Replying to @${replyingTo}` : ''
    const node = {
      parentElement: { closest() { return null } },
      querySelector(selector) {
        if (selector === 'a[href*="/status/"] time') return { closest() { return { getAttribute() { return href } } } }
        if (selector === '[data-testid="tweetText"]') return { innerText: text, textContent: text }
        return null
      },
      querySelectorAll(selector) {
        if (selector === 'div, span, a' && replyLine) {
          return [{
            closest() { return null },
            querySelector() { return null },
            innerText: replyLine,
            textContent: replyLine,
          }]
        }
        if (selector === 'a[href*="/status/"] time') return []
        return []
      },
    }
    return original ? proveOriginal(node, href) : node
  }
  const foreignThread = [
    article('/stranger/status/200', '白裙子原帖', '', true),
    article('/tuaranx/status/201', '边界感这东西，说早了是清醒，说晚了是欠条。', 'stranger'),
    article('/nowxono/status/202', '担心你马上被抬走', 'tuaranx'),
  ]
  const visibleRoot = context.findConversation(foreignThread, '202', 'tuaranx', 'nowxono')
  assert.equal(visibleRoot.rootPost.authorHandle, 'stranger')
  assert.equal(visibleRoot.rootPost.isReply, false)
  assert.equal(visibleRoot.ownPost.text, '边界感这东西，说早了是清醒，说晚了是欠条。')
  assert.equal(visibleRoot.rootSettled, true)
  assert.equal(visibleRoot.ownThread, false)
  assert.equal(context.allowsContinuedDialogue(visibleRoot, 'tuaranx'), true)
  assert.equal(context.allowsContinuedDialogue(visibleRoot, '@TuaranX'), true)
  assert.equal(context.allowsContinuedDialogue(visibleRoot, 'stranger'), true)

  const collapsedRoot = [
    article('/tuaranx/status/201', '边界感这东西，说早了是清醒，说晚了是欠条。', 'stranger'),
    article('/nowxono/status/202', '担心你马上被抬走', 'tuaranx'),
    article('/tuaranx/status/203', '哈哈哈哈我还能撑', 'nowxono'),
    article('/nowxono/status/204', '小心点吧', 'tuaranx'),
  ]
  const collapsed = context.findConversation(collapsedRoot, '204', '@TuaranX', '@nowXono')
  assert.equal(collapsed.ownPost.authorHandle, 'tuaranx')
  assert.equal(collapsed.rootPost.isReply, true)
  assert.deepEqual(collapsed.rootPost.replyToHandles, ['stranger'])
  assert.equal(collapsed.rootSettled, false)
  assert.equal(collapsed.ownThread, false)
  assert.equal(context.allowsContinuedDialogue(collapsed, 'tuaranx'), false)

  const chinese = context.findConversation([
    {
      ...article('/tuaranx/status/301', '我先回了一句', 'stranger'),
      querySelectorAll(selector) {
        if (selector !== 'div, span, a') return []
        return [{
          closest() { return null },
          querySelector() { return null },
          innerText: '正在回复 @stranger',
          textContent: '正在回复 @stranger',
        }]
      },
    },
    article('/nowxono/status/302', '再接一句', 'tuaranx'),
  ], '302', 'tuaranx', 'nowxono')
  assert.equal(chinese.rootPost.replyToHandles[0], 'stranger')
  assert.equal(context.allowsContinuedDialogue(chinese, 'tuaranx'), false)

  const ownThread = [
    article('/tuaranx/status/400', '我的原帖', '', true),
    article('/nowxono/status/401', '对方第一次回我', 'tuaranx'),
    article('/tuaranx/status/402', '我继续接', 'nowxono'),
    article('/nowxono/status/403', '对方又回了', 'tuaranx'),
  ]
  const own = context.findConversation(ownThread, '403', 'tuaranx', 'nowxono')
  assert.equal(own.rootPost.authorHandle, 'tuaranx')
  assert.equal(own.rootPost.isReply, false)
  assert.equal(own.ownPost.text, '我继续接')
  assert.equal(own.rootSettled, true)
  assert.equal(context.allowsContinuedDialogue(own, 'tuaranx'), true)
  assert.equal(context.allowsContinuedDialogue(own, 'nowxono'), false)
  const asOtherAccount = context.findConversation(ownThread, '403', 'nowxono', 'nowxono')
  assert.equal(asOtherAccount.rootPost.authorHandle, 'tuaranx')
  assert.equal(asOtherAccount.ownThread, false)
  assert.equal(context.allowsContinuedDialogue(asOtherAccount, 'nowxono'), false)

  assert.equal(context.allowsContinuedDialogue({
    ownThread: true,
    ownPost: { authorHandle: 'tuaranx', text: '我之前回过一句' },
    reply: { text: '对方又回了' },
  }, 'tuaranx'), false)
  assert.equal(context.allowsContinuedDialogue({
    ownThread: false,
    rootSettled: false,
    rootPost: { authorHandle: 'tuaranx', isReply: true, replyToHandles: ['stranger'], text: '我之前回过一句' },
    ownPost: { authorHandle: 'tuaranx', text: '我之前回过一句' },
    reply: { text: '对方又回了' },
  }, 'tuaranx'), false)
  assert.equal(context.allowsContinuedDialogue(null, 'tuaranx'), false)
})

test('conversation reader keeps a root rendered outside article tags and ignores the parent preview link', () => {
  const rootTweet = { parentElement: { closest() { return null } } }
  const nested = { parentElement: { closest(selector) { return selector === '[data-testid="tweet"]' ? rootTweet : null } } }
  const reply = { parentElement: { closest() { return null } } }
  const doc = {
    querySelector(selector) {
      return selector === '[data-testid="primaryColumn"]' ? this : null
    },
    querySelectorAll(selector) {
      return selector === '[data-testid="tweet"]' ? [rootTweet, nested, reply] : []
    },
  }
  assert.deepEqual(context.conversationTweetNodes(doc), [rootTweet, reply])

  function node({ testid = '', href = '', text = '', tag = 'div', children = [] }) {
    const item = {
      testid,
      href,
      text,
      tag,
      children,
      parentElement: null,
      getAttribute(name) {
        if (name === 'href') return href || null
        if (name === 'data-testid') return testid || null
        return null
      },
      closest(selector) {
        let current = item.parentElement
        while (current) {
          if (selector === 'a' && current.tag === 'a') return current
          if (selector === '[data-testid="tweet"]' && current.testid === 'tweet') return current
          if (selector === '[data-testid="tweetText"]' && current.testid === 'tweetText') return current
          current = current.parentElement
        }
        return null
      },
      querySelector(selector) {
        return item.querySelectorAll(selector)[0] || null
      },
      querySelectorAll(selector) {
        const hits = []
        const walk = (entry) => {
          const linkTime = selector === 'a[href*="/status/"] time' && entry.testid === 'time'
          const replyButton = selector === '[data-testid="reply"]' && entry.testid === 'reply'
          const tweetText = selector === '[data-testid="tweetText"]' && entry.testid === 'tweetText'
          const copyNode = selector === 'div, span, a' && ['div', 'span', 'a'].includes(entry.tag)
          if (linkTime || replyButton || tweetText || copyNode) hits.push(entry)
          for (const child of entry.children) walk(child)
        }
        for (const child of item.children) walk(child)
        return hits
      },
      innerText: text,
      textContent: text,
    }
    for (const child of children) child.parentElement = item
    return item
  }
  const timeLink = (href) => node({
    tag: 'a',
    href,
    children: [node({ testid: 'time', tag: 'time' })],
  })
  const replyArticle = node({
    testid: 'tweet',
    tag: 'article',
    children: [
      node({ tag: 'div', text: 'Replying to @stranger' }),
      timeLink('/stranger/status/200'),
      node({ testid: 'tweetText', text: '担心你马上被抬走' }),
      node({
        tag: 'div',
        children: [
          timeLink('/nowxono/status/202'),
          node({ testid: 'reply', tag: 'button' }),
        ],
      }),
    ],
  })
  const rootArticle = node({
    testid: 'tweet',
    tag: 'div',
    children: [
      timeLink('/stranger/status/200'),
      node({ testid: 'tweetText', text: '白裙子原帖' }),
      node({ testid: 'reply', tag: 'button' }),
    ],
  })
  const parsed = context.findConversation([rootArticle, replyArticle], '202', 'tuaranx', 'nowxono')
  assert.equal(parsed, null)

  const ownReply = node({
    testid: 'tweet',
    tag: 'article',
    children: [
      node({ tag: 'div', text: 'Replying to @stranger' }),
      timeLink('/stranger/status/200'),
      node({ testid: 'tweetText', text: '边界感这东西' }),
      node({
        tag: 'div',
        children: [
          timeLink('/tuaranx/status/201'),
          node({ testid: 'reply', tag: 'button' }),
        ],
      }),
    ],
  })
  const followed = context.findConversation([rootArticle, ownReply, replyArticle], '202', 'tuaranx', 'nowxono')
  assert.equal(followed.rootPost.authorHandle, 'stranger')
  assert.equal(followed.rootPost.id, '200')
  assert.equal(followed.ownPost.authorHandle, 'tuaranx')
  assert.equal(followed.ownPost.id, '201')
  assert.equal(followed.reply.authorHandle, 'nowxono')
  assert.equal(followed.reply.id, '202')
  assert.equal(context.allowsContinuedDialogue(followed, 'tuaranx'), false)
})

test('notification context opens a background conversation tab and closes it after reading', async () => {
  let created = null
  let removed = null
  globalThis.chrome = {
    tabs: {
      async create(options) { created = options; return { id: 91 } },
      async sendMessage(id, message) {
        assert.equal(id, 91)
        assert.equal(message.replyId, '103')
        return {
          context: {
            ownPost: { authorHandle: 'me', text: '我的帖子' },
            reply: { authorHandle: 'friend', text: '对方回复' },
            rootPost: { authorHandle: 'me', text: '我的帖子', isReply: false, replyToHandles: [] },
            ownThread: true,
            rootSettled: true,
          },
        }
      },
      async remove(id) { removed = id },
    },
  }
  try {
    const result = await background.readNotificationContext({
      replyUrl: 'https://x.com/friend/status/103', replyId: '103', ownHandle: 'me', replyAuthor: 'friend',
    }, { tab: { windowId: 7 } })
    assert.equal(result.context.rootSettled, true)
    assert.equal(result.context.ownPost.text, '我的帖子')
    assert.equal(new URL(created.url).searchParams.get('xrcContext'), '1')
    assert.equal(created.active, false)
    assert.equal(removed, 91)
  } finally {
    delete globalThis.chrome
  }
})

test('stalled notification context activates its tab and restores the task tab after reading', async () => {
  const originalNow = Date.now
  const originalSetTimeout = globalThis.setTimeout
  let now = 10_000
  let active = 7
  const switches = []
  Date.now = () => now
  globalThis.setTimeout = (fn) => { now += 500; fn(); return 0 }
  globalThis.chrome = {
    tabs: {
      async create() { return { id: 91 } },
      async query() { return [{ id: active }] },
      async update(id, options) { assert.equal(options.active, true); active = id; switches.push(id) },
      async sendMessage() {
        return active === 91 ? {
          context: {
            ownPost: { text: '我的原帖' }, reply: { text: '对方回复' },
            rootPost: { authorHandle: 'me', isReply: false }, rootSettled: true,
          },
        } : { context: null, observation: { count: 0, targetSeen: false } }
      },
      async remove() {},
    },
  }
  try {
    const result = await background.readNotificationContext({
      replyUrl: 'https://x.com/friend/status/103', replyId: '103', ownHandle: 'me', replyAuthor: 'friend',
    }, { tab: { id: 7, windowId: 4 } })
    assert.equal(result.context.rootSettled, true)
    assert.deepEqual(switches, [91, 7])
    assert.equal(active, 7)
  } finally {
    Date.now = originalNow
    globalThis.setTimeout = originalSetTimeout
    delete globalThis.chrome
  }
})

test('notification context does not override a later user tab switch', async () => {
  const originalNow = Date.now
  const originalSetTimeout = globalThis.setTimeout
  let now = 10_000
  let active = 7
  const switches = []
  Date.now = () => now
  globalThis.setTimeout = (fn) => { now += 500; fn(); return 0 }
  globalThis.chrome = {
    tabs: {
      async create() { return { id: 91 } },
      async query() { return [{ id: active }] },
      async update(id) { active = id; switches.push(id) },
      async sendMessage() {
        if (active !== 91) return { context: null, observation: { count: 0, targetSeen: false } }
        active = 99
        return { context: {
          ownPost: { text: '我的原帖' }, reply: { text: '对方回复' },
          rootPost: { authorHandle: 'me', isReply: false }, rootSettled: true,
        } }
      },
      async remove() {},
    },
  }
  try {
    await background.readNotificationContext({
      replyUrl: 'https://x.com/friend/status/103', replyId: '103', ownHandle: 'me', replyAuthor: 'friend',
    }, { tab: { id: 7, windowId: 4 } })
    assert.deepEqual(switches, [91])
    assert.equal(active, 99)
  } finally {
    Date.now = originalNow
    globalThis.setTimeout = originalSetTimeout
    delete globalThis.chrome
  }
})

test('notification context waits for a settled root and does not keep an unsettled thread', async () => {
  assert.equal(background.notificationContextIsReady({
    ownPost: { text: '我的原帖' }, reply: { text: '对方回复' }, rootSettled: true,
  }), true)
  assert.equal(background.notificationContextIsReady({
    ownPost: { text: '我先回了一句' }, reply: { text: '对方又回了' }, rootSettled: false,
  }), false)
  const unresolved = background.notificationContextUnresolved({
    ownPost: { authorHandle: 'tuaranx', text: '我先回了一句' },
    reply: { text: '对方又回了' },
    rootPost: { authorHandle: 'tuaranx', isReply: true, replyToHandles: ['stranger'] },
    ownThread: true,
    rootSettled: false,
  })
  assert.equal(unresolved.ownThread, false)
  assert.equal(unresolved.rootSettled, false)
  assert.equal(context.allowsContinuedDialogue(unresolved, 'tuaranx'), false)

  const originalNow = Date.now
  const originalSetTimeout = globalThis.setTimeout
  let now = 5_000
  let calls = 0
  Date.now = () => now
  globalThis.setTimeout = (fn) => {
    now += 500
    fn()
    return 0
  }
  globalThis.chrome = {
    tabs: {
      async create() { return { id: 91 } },
      async sendMessage() {
        calls += 1
        if (calls < 3) {
          return {
            context: {
              ownPost: { authorHandle: 'tuaranx', text: '边界感这东西' },
              reply: { authorHandle: 'nowxono', text: '担心你马上被抬走' },
              rootPost: { authorHandle: 'tuaranx', text: '边界感这东西', isReply: true, replyToHandles: ['stranger'] },
              ownThread: false,
              rootSettled: false,
            },
          }
        }
        return {
          context: {
            ownPost: { authorHandle: 'tuaranx', text: '我的原帖' },
            reply: { authorHandle: 'nowxono', text: '对方回复' },
            rootPost: { authorHandle: 'tuaranx', text: '我的原帖', isReply: false, replyToHandles: [], originalProof: true, id: '100', conversationId: '100', inReplyTo: '' },
            ownThread: true,
            rootSettled: true,
            originalAuthors: ['tuaranx'],
          },
        }
      },
      async remove() {},
    },
  }
  try {
    const settled = await background.readNotificationContext({
      replyUrl: 'https://x.com/nowxono/status/103', replyId: '103', ownHandle: 'tuaranx', replyAuthor: 'nowxono',
    }, { tab: { windowId: 7 } })
    assert.equal(calls, 3)
    assert.equal(settled.context.rootSettled, true)
    assert.equal(context.allowsContinuedDialogue(settled.context, 'tuaranx'), true)
    assert.equal(context.allowsContinuedDialogue(settled.context, 'nowxono'), false)
  } finally {
    Date.now = originalNow
    globalThis.setTimeout = originalSetTimeout
    delete globalThis.chrome
  }

  now = 5_000
  calls = 0
  Date.now = () => now
  globalThis.setTimeout = (fn) => {
    now += 1_000
    fn()
    return 0
  }
  globalThis.chrome = {
    tabs: {
      async create() { return { id: 92 } },
      async sendMessage() {
        calls += 1
        return {
          context: {
            ownPost: { authorHandle: 'tuaranx', text: '边界感这东西' },
            reply: { authorHandle: 'nowxono', text: '小心点吧' },
            rootPost: { authorHandle: 'tuaranx', text: '边界感这东西', isReply: true, replyToHandles: ['stranger'] },
            ownThread: true,
            rootSettled: false,
          },
        }
      },
      async remove() {},
    },
  }
  try {
    const stalled = await background.readNotificationContext({
      replyUrl: 'https://x.com/nowxono/status/204', replyId: '204', ownHandle: 'TuaranX', replyAuthor: 'nowXono',
    }, { tab: { windowId: 7 } })
    assert.equal(stalled.context.ownThread, false)
    assert.equal(stalled.context.rootSettled, false)
    assert.equal(context.allowsContinuedDialogue(stalled.context, 'tuaranx'), false)
    assert.ok(calls >= 2)
  } finally {
    Date.now = originalNow
    globalThis.setTimeout = originalSetTimeout
    delete globalThis.chrome
  }
})

test('DeepSeek receives both sides of a notification conversation', async () => {
  let request = null
  const originalFetch = globalThis.fetch
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: { apiKey: 'sk-12345678', replyProviders: ['deepseek'] } } } } } }
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body)
    return { ok: true, async json() { return { choices: [{ message: { content: '谢谢补充，我的意思是这个范围。' } }] } } }
  }
  try {
    await background.callDeepSeek({
      postText: '对方回复',
      conversation: { ownPost: { text: '我的帖子' }, reply: { text: '对方回复' } },
    })
    const userPrompt = request.messages[1].content
    assert.match(userPrompt, /我的帖子：\n我的帖子/)
    assert.match(userPrompt, /对方针对这条帖子写的回复：\n对方回复/)
    assert.match(userPrompt, /直接回应对方这条回复/)
    await background.callDeepSeek({
      postText: '生日快乐',
      conversation: { ownPost: null, reply: { text: '生日快乐' } },
    })
    const fallbackPrompt = request.messages[1].content
    assert.match(fallbackPrompt, /对方回复给我的内容：\n生日快乐/)
    assert.match(fallbackPrompt, /以收到回复的人的身份随手接一句/)
    assert.match(request.messages[0].content, /表达感谢，不要反过来祝对方生日快乐/)
    await background.callDeepSeek({
      postText: '说了半天一句重点没有',
      conversation: { ownPost: null, reply: { text: '说了半天一句重点没有' } },
    })
    assert.match(request.messages[1].content, /批评表达散乱时可自然承认写散了/)
    assert.match(request.messages[1].content, /不要装作知道原帖结论，不要反问对方/)
    assert.match(request.messages[0].content, /客服话术|客服腔/)
  } finally {
    delete globalThis.chrome
    globalThis.fetch = originalFetch
  }
})

test('Grok invitations stay off until a reply task enables them', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const choice = source.match(/  function shouldInviteGrok\(mode, replyMode, draw = Math\.random, enabled = false\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(choice)
  const context = vm.createContext({ GROK_REPLY_PROBABILITY: 0.05 })
  vm.runInContext(`${choice}\nglobalThis.choose = shouldInviteGrok`, context)
  assert.equal(context.choose('timeline', 'ai', () => 0), false)
  assert.equal(context.choose('timeline', 'ai', () => 0, true), true)
  assert.equal(context.choose('timeline', 'ai', () => 0.0499, true), true)
  assert.equal(context.choose('timeline', 'ai', () => 0.05, true), false)
  assert.equal(context.choose('notifications', 'ai', () => 0, true), true)
  assert.equal(context.choose('notifications', 'ai', () => 0), false)
  assert.equal(context.choose('timeline', 'template', () => 0, true), false)
  assert.match(source, /grokInviteTimeline: false/)
  assert.match(source, /settings\.grokInviteTimeline === true/)
  assert.match(source, /data-xrc-grok-invite/)
  assert.match(source, /GROK_REPLY_PROBABILITY = 0\.05/)
  assert.match(source, /pendingGrokInvite: state\.pendingGrokInvite/)
  assert.match(source, /pendingGrokInvite: Boolean\(parsed\.pendingGrokInvite\)/)
  assert.match(source, /sendAiMessage\("xrc-ai-generate", postText, phrase, conversation, state\.pendingGrokInvite\)/)
})

test('selected Grok reply prompt asks for a specific second perspective', async () => {
  const originalFetch = globalThis.fetch
  let request = null
  let modelText = '这个处理确实太急了。@grok 还有哪条公开依据能支持另一种判断？'
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: { apiKey: 'sk-12345678', replyProviders: ['deepseek'] } } } } } }
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body)
    return { ok: true, async json() { return { choices: [{ message: { content: modelText } }] } } }
  }
  try {
    const reply = await background.callDeepSeek({ postText: '项目突然提前上线', inviteGrok: true })
    assert.match(reply, /@grok/)
    assert.match(request.messages[0].content, /可以带 @grok/)
    assert.match(request.messages[0].content, /可直接以 @grok 开头/)
    assert.equal(request.max_tokens, 160)
    modelText = '这个处理确实太急了。还有哪条公开依据能支持另一种判断？'
    assert.match(await background.callDeepSeek({ postText: '项目突然提前上线', inviteGrok: true }), /^@grok /)
    modelText = '@Grok 这个处理太急了。@grok 还有什么公开依据？'
    assert.equal((await background.callDeepSeek({ postText: '项目突然提前上线', inviteGrok: true })).match(/@grok/giu)?.length, 1)
    modelText = '粉丝破万挺快的。@grok 开通后按什么标准结算？\n@grok 开通后按什么标准结算？'
    assert.equal(await background.callDeepSeek({ postText: '项目突然提前上线', inviteGrok: true }), '粉丝破万挺快的。@grok 开通后按什么标准结算？')
    modelText = '这个处理确实太急了。@grok 还有其他依据吗？'
    assert.doesNotMatch(await background.callDeepSeek({ postText: '项目突然提前上线' }), /@grok/)
    assert.match(request.messages[0].content, /不要提及 @grok/)
    await background.callDeepSeek({
      postText: '生日快乐',
      conversation: { ownPost: { text: '今天过生日' }, reply: { text: '生日快乐' } },
    })
    assert.match(request.messages[0].content, /不 @grok/)
    modelText = '收到，这个点我记下了。'
    assert.match(await background.callDeepSeek({
      postText: '生日快乐', inviteGrok: true, mode: 'notifications',
      conversation: { ownPost: { text: '今天过生日' }, reply: { text: '生日快乐' } },
    }), /@grok/)
    assert.match(request.messages[0].content, /可以带 @grok/)
    assert.doesNotMatch(request.messages[0].content, /不 @grok/)
  } finally {
    globalThis.fetch = originalFetch
    delete globalThis.chrome
  }
})

test('Grok mention duplication is managed and the composer rewrite retries automatically', async () => {
  const phrase = '粉丝破万挺快的。@grok 开通后按什么标准结算？'
  assert.equal(loop.isRecoverableGrokDuplicate(`${phrase}\n@grok 开通后按什么标准结算？`, phrase), true)
  assert.equal(loop.isRecoverableGrokDuplicate(`${phrase}\n开通后按什么标准结算？`, phrase), true)
  assert.equal(loop.isRecoverableGrokDuplicate(`${phrase}\n@grok 为什么还没回复？`, phrase), false)
  assert.equal(loop.isRecoverableGrokDuplicate(`${phrase} 这是我手动写的补充`, phrase), false)

  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  async function ensureReplyComposerText\(composer, phrase, attempts = 3\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const textbox = { text: `${phrase}\n@grok 开通后按什么标准结算？` }
  let writes = 0
  const sandbox = vm.createContext({
    state: { stopping: false },
    loopApi: { composerText: (node) => node.text, normalizePhraseText: loop.normalizePhraseText },
    fillComposer: async (node, text) => { writes += 1; if (writes === 2) node.text = text; return node.text === text ? text : '' },
    sleep: async () => {},
    findDialogComposer: () => null,
  })
  vm.runInContext(`${definition}\nglobalThis.ensure = ensureReplyComposerText`, sandbox)
  assert.equal(await sandbox.ensure({ dialog: null, textbox }, phrase), true)
  assert.equal(writes, 2)
  assert.equal(textbox.text, phrase)
})

test('default model posts to the site proxy with the community invite code and no model key', async () => {
  const originalChrome = globalThis.chrome
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: {} } } } } }
  globalThis.fetch = async (url, options) => {
    calls.push({ url, headers: options.headers, body: JSON.parse(options.body) })
    return { ok: true, async json() { return { choices: [{ message: { content: '默认模型回复' } }] } } }
  }
  try {
    const reply = await background.callDeepSeek({ postText: '今天天气不错' })
    assert.equal(reply, '默认模型回复')
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, 'https://2aran.com/api/community-actions/model-chat')
    assert.equal(calls[0].headers['x-community-action-secret'], 'test-secret')
    assert.equal(calls[0].headers.authorization, undefined)
    assert.equal(calls[0].body.model, undefined)
    assert.equal(calls[0].body.thinking, undefined)
  } finally {
    globalThis.chrome = originalChrome
    globalThis.fetch = originalFetch
  }
})

test('custom model calls the standard OpenAI chat endpoint with its own key and model', async () => {
  const originalChrome = globalThis.chrome
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: {
    modelMode: 'custom', customBaseUrl: 'https://api.example.com/v1/', customModel: 'my-model', customApiKey: 'custom-key',
  } } } } } }
  globalThis.fetch = async (url, options) => {
    calls.push({ url, headers: options.headers, body: JSON.parse(options.body) })
    return { ok: true, async json() { return { choices: [{ message: { content: '自定义回复' } }] } } }
  }
  try {
    assert.equal(await background.callDeepSeek({ postText: '今天天气不错' }), '自定义回复')
    assert.equal(calls[0].url, 'https://api.example.com/v1/chat/completions')
    assert.equal(calls[0].headers.authorization, 'Bearer custom-key')
    assert.equal(calls[0].headers['x-community-action-secret'], undefined)
    assert.equal(calls[0].body.model, 'my-model')
  } finally {
    globalThis.chrome = originalChrome
    globalThis.fetch = originalFetch
  }
})

test('an unfinished custom model is refused before any request', async () => {
  const originalChrome = globalThis.chrome
  const originalFetch = globalThis.fetch
  let fetched = 0
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: { modelMode: 'custom', customBaseUrl: '', customModel: '' } } } } } }
  globalThis.fetch = async () => { fetched += 1; return { ok: true, async json() { return {} } } }
  try {
    await assert.rejects(background.callDeepSeek({ postText: '你好' }), /自定义模型缺少接口地址或模型名/)
    assert.equal(fetched, 0)
  } finally {
    globalThis.chrome = originalChrome
    globalThis.fetch = originalFetch
  }
})

test('default model errors explain quota and missing setup without naming a provider key', async () => {
  const originalChrome = globalThis.chrome
  const originalFetch = globalThis.fetch
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: {} } } } } }
  try {
    globalThis.fetch = async () => ({ ok: false, status: 429, async json() { return { error: { code: 'RATE_LIMITED' } } } })
    await assert.rejects(background.callDeepSeek({ postText: '你好' }), /本小时额度已用完/)
    globalThis.fetch = async () => ({ ok: false, status: 503, async json() { return { error: { code: 'MISSING_DEEPSEEK_API_KEY' } } } })
    await assert.rejects(background.callDeepSeek({ postText: '你好' }), /默认模型暂未开通/)
  } finally {
    globalThis.chrome = originalChrome
    globalThis.fetch = originalFetch
  }
})

test('notification timestamps remain parsable without a time-window restriction', () => {
  assert.equal(loop.timestampFromDatetime('2026-10-09T10:30:00.000Z'), Date.parse('2026-10-09T10:30:00.000Z'))
  assert.equal(loop.timestampFromDatetime('not-a-date'), 0)
  assert.equal(loop.isWithinNotificationWindow, undefined)
})

test('notification replies skip comments whose own reply button shows a count', () => {
  assert.equal(loop.hasVisibleReplyCount({ textContent: '' }), false)
  assert.equal(loop.hasVisibleReplyCount({ textContent: '0' }), false)
  assert.equal(loop.hasVisibleReplyCount({ textContent: '1' }), true)
  assert.equal(loop.hasVisibleReplyCount({ textContent: '2' }), true)
  assert.equal(loop.hasVisibleReplyCount({ textContent: '1.2K' }), true)
})

test('notification replies remain eligible without a like button', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const replyTargetHelpers = source.match(/  function outsideNestedTweet\(article, node\) \{[\s\S]*?\n  function ownTweetText\(article\) \{[\s\S]*?\n  \}/)?.[0]
  const definition = source.match(/  function collectTweets\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(replyTargetHelpers && definition)
  const anchor = { getAttribute: () => '/another/status/123456789' }
  const time = { getAttribute: () => new Date().toISOString(), closest: () => anchor }
  const replyButton = { textContent: '' }
  const article = {
    closest: () => null,
    querySelector(selector) {
      if (selector === 'a[href*="/status/"] time') return time
      if (selector === 'time[datetime]') return time
      if (selector === '[data-testid="reply"]') return replyButton
      return null
    },
    getBoundingClientRect: () => ({ top: 10 }),
  }
  const main = { querySelectorAll: () => [article] }
  const context = vm.createContext({
    document: { querySelector: () => main, body: main },
    window: { location: { origin: 'https://x.com' }, scrollY: 0 },
    state: { assistantMode: 'notifications' },
    PANEL_ID: 'x-reply-clipboard-panel',
    currentAccountHandle: () => 'tuaranx',
    isNotificationPath: () => true,
    isNestedTweet: () => false,
    isPromoted: () => false,
    textOf: () => 'Replying to @tuaranx',
    shanghaiDayKey: () => '2026-10-31',
    loopApi: loop,
    URL,
  })
  vm.runInContext(`${source.match(/  function shanghaiDayKey\([\s\S]*?\n  \}/)[0]}\n${replyTargetHelpers}\n${definition}\nglobalThis.collect = collectTweets`, context)
  assert.equal(context.collect().length, 1)
  assert.equal(context.collect()[0].id, '123456789')
  replyButton.textContent = '2'
  assert.equal(context.collect().length, 0)
})

test('notification reply still sends when the dialog has not quoted a status link yet', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const start = source.indexOf('  function dialogStatusIds(dialog) {')
  const end = source.indexOf('  function findDialogComposer() {')
  const helpers = start >= 0 && end > start ? source.slice(start, end) : ''
  assert.ok(helpers.includes('function dialogConflictsWithTweet'))
  const context = vm.createContext({ loopApi: loop })
  vm.runInContext(`${helpers}\nglobalThis.dialogTargetsTweet = dialogTargetsTweet\nglobalThis.dialogConflictsWithTweet = dialogConflictsWithTweet`, context)
  const emptyDialog = { querySelectorAll: () => [] }
  const commentDialog = { querySelectorAll: () => [{ getAttribute: () => '/reader/status/222' }] }
  const parentDialog = { querySelectorAll: () => [{ getAttribute: () => '/author/status/111' }] }
  assert.equal(context.dialogConflictsWithTweet(emptyDialog, { id: '222' }), false)
  assert.equal(context.dialogTargetsTweet(emptyDialog, { id: '222' }), false)
  assert.equal(context.dialogConflictsWithTweet(commentDialog, { id: '222' }), false)
  assert.equal(context.dialogTargetsTweet(commentDialog, { id: '222' }), true)
  assert.equal(context.dialogConflictsWithTweet(parentDialog, { id: '222' }), true)
})

test('an open reply sheet counts when the editable node sits inside the textarea host', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const start = source.indexOf('  function replyTextboxWithin(root) {')
  const end = source.indexOf('  function findReplyRestrictionDialog() {')
  const helpers = start >= 0 && end > start ? source.slice(start, end) : ''
  assert.ok(helpers.includes('function findDialogComposer'))
  const editor = {
    closest: () => null,
    getAttribute: (name) => name === 'contenteditable' ? 'true' : name === 'role' ? 'textbox' : null,
  }
  const host = {
    closest: () => null,
    getAttribute: (name) => name === 'data-testid' ? 'tweetTextarea_0' : null,
    querySelector: (selector) => String(selector).includes('contenteditable') ? editor : null,
  }
  const replyButton = { id: 'reply' }
  const dialog = {
    closest: () => null,
    querySelector: (selector) => {
      const text = String(selector)
      if (text.includes('contenteditable="true"][role="textbox"]')) return null
      if (text.includes('tweetTextarea_')) return host
      if (text.includes('tweetButton')) return replyButton
      return null
    },
  }
  const context = vm.createContext({
    document: {
      querySelectorAll: (selector) => selector === '[role="dialog"]' ? [dialog] : [],
      querySelector: () => null,
    },
    PANEL_ID: 'x-reply-clipboard-panel',
    REPLY_EDITOR_SELECTOR: '[data-testid^="tweetTextarea_"][contenteditable="true"][role="textbox"]',
  })
  vm.runInContext(`${helpers}\nglobalThis.find = findDialogComposer`, context)
  const found = context.find()
  assert.equal(found.textbox, editor)
  assert.equal(found.dialog, dialog)
  assert.equal(found.submit, replyButton)
})

test('a visible Post your reply box counts even when it is not inside a dialog', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const start = source.indexOf('  function replyTextboxWithin(root) {')
  const end = source.indexOf('  function findReplyRestrictionDialog() {')
  const helpers = start >= 0 && end > start ? source.slice(start, end) : ''
  assert.ok(helpers.includes('function findVisibleReplyComposer'))
  const button = { innerText: 'Reply', textContent: 'Reply' }
  const textbox = {
    parentElement: null,
    closest: () => null,
    getAttribute: (name) => name === 'contenteditable' ? 'true' : name === 'role' ? 'textbox' : '',
    getBoundingClientRect: () => ({ width: 240, height: 48 }),
    querySelector: () => null,
    querySelectorAll: () => [],
  }
  const surface = {
    innerText: 'Replying to @EraGroupVietnam\nPost your reply',
    parentElement: null,
    closest: () => null,
    querySelector: () => null,
    querySelectorAll: (selector) => String(selector).includes('button') ? [button] : [],
  }
  textbox.parentElement = surface
  const context = vm.createContext({
    document: {
      body: { parentElement: null },
      documentElement: null,
      querySelectorAll: (selector) => String(selector).includes('contenteditable="true"][role="textbox"]') ? [textbox] : [],
      querySelector: () => null,
    },
    PANEL_ID: 'x-reply-clipboard-panel',
    REPLY_EDITOR_SELECTOR: '[data-testid^="tweetTextarea_"][contenteditable="true"][role="textbox"]',
  })
  vm.runInContext(`${helpers}\nglobalThis.find = findDialogComposer`, context)
  const found = context.find()
  assert.equal(found.textbox, textbox)
  assert.equal(found.dialog, null)
  assert.equal(found.submit, button)
})

test('the home What\'s happening box is not a timeline reply composer', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const start = source.indexOf('  function replyTextboxWithin(root) {')
  const end = source.indexOf('  function findReplyRestrictionDialog() {')
  const helpers = start >= 0 && end > start ? source.slice(start, end) : ''
  assert.ok(helpers.includes('function isStandingHomeComposer'))
  const postButton = { innerText: 'Post', textContent: 'Post' }
  const home = {
    parentElement: null,
    closest: () => null,
    getAttribute: (name) => name === 'aria-label' ? 'Post text' : name === 'contenteditable' ? 'true' : name === 'role' ? 'textbox' : '',
    getBoundingClientRect: () => ({ width: 480, height: 64 }),
    querySelector: () => null,
    querySelectorAll: () => [],
  }
  home.parentElement = {
    innerText: "What's happening?",
    parentElement: null,
    closest: () => null,
    querySelector: () => postButton,
    querySelectorAll: (selector) => String(selector).includes('button') ? [postButton] : [],
  }
  const replyButton = { innerText: 'Reply', textContent: 'Reply' }
  const reply = {
    parentElement: null,
    closest: () => null,
    getAttribute: (name) => name === 'contenteditable' ? 'true' : name === 'role' ? 'textbox' : '',
    getBoundingClientRect: () => ({ width: 240, height: 48 }),
    querySelector: () => null,
    querySelectorAll: () => [],
  }
  const surface = {
    innerText: 'Replying to @someone\nPost your reply',
    parentElement: null,
    closest: () => null,
    querySelector: () => null,
    querySelectorAll: (selector) => String(selector).includes('button') ? [replyButton] : [],
  }
  reply.parentElement = surface
  const nodes = [home, reply]
  const context = vm.createContext({
    document: {
      body: { parentElement: null },
      documentElement: null,
      querySelectorAll: (selector) => String(selector).includes('contenteditable="true"][role="textbox"]') ? nodes : [],
      querySelector: () => null,
    },
    PANEL_ID: 'x-reply-clipboard-panel',
    REPLY_EDITOR_SELECTOR: '[data-testid^="tweetTextarea_"][contenteditable="true"][role="textbox"]',
  })
  vm.runInContext(`${helpers}\nglobalThis.find = findDialogComposer\nglobalThis.home = isStandingHomeComposer`, context)
  assert.equal(context.home(home), true)
  assert.equal(context.home(reply), false)
  const found = context.find()
  assert.equal(found.textbox, reply)
  assert.equal(found.submit, replyButton)
  nodes.splice(1, 1)
  assert.equal(context.find(), null)
  assert.match(source, /assistantMode === "notifications" && openDialog && \(!sameTweet \|\| foreignText\)/)
})

test('notification replies target the comment, not the parent post shown above it', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function collectTweets\(\) \{[\s\S]*?\n  \}/)?.[0]
  const helpers = source.match(/  function outsideNestedTweet\(article, node\) \{[\s\S]*?\n  function ownTweetText\(article\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition && helpers)
  const parentLink = { getAttribute: () => '/author/status/111' }
  const commentLink = { getAttribute: () => '/reader/status/222' }
  const parentTime = { closest: (selector) => selector === 'a' ? parentLink : null, getAttribute: () => new Date().toISOString() }
  const commentTime = { closest: (selector) => selector === 'a' ? commentLink : null, getAttribute: () => new Date().toISOString() }
  const parentButton = { textContent: '9' }
  const commentButton = { textContent: '' }
  const commentBlock = {
    querySelectorAll(selector) {
      if (selector === 'a[href*="/status/"] time') return [commentTime]
      return []
    },
  }
  const article = {
    closest: () => null,
    getBoundingClientRect: () => ({ top: 0 }),
    querySelectorAll(selector) {
      if (selector === 'a[href*="/status/"] time') return [parentTime, commentTime]
      if (selector === 'time[datetime]') return [parentTime, commentTime]
      if (selector === '[data-testid="reply"]') return [parentButton, commentButton]
      if (selector === '[data-testid="tweetText"]') return [{}, {}]
      return []
    },
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] || null
    },
  }
  parentButton.parentElement = article
  commentBlock.parentElement = article
  commentButton.parentElement = commentBlock
  const context = vm.createContext({
    document: { querySelector: () => ({ querySelectorAll: () => [article] }), body: {} },
    window: { location: { origin: 'https://x.com' }, scrollY: 0 },
    state: { assistantMode: 'notifications' },
    PANEL_ID: 'x-reply-clipboard-panel',
    currentAccountHandle: () => 'tuaranx',
    isNotificationPath: () => true,
    isNestedTweet: () => false,
    isPromoted: () => false,
    textOf: () => 'Replying to @tuaranx 这条是评论',
    shanghaiDayKey: () => '2026-10-31',
    loopApi: loop,
    URL,
  })
  vm.runInContext(`${helpers}\n${definition}\nglobalThis.collect = collectTweets`, context)
  const tweets = context.collect()
  assert.equal(tweets.length, 1)
  assert.equal(tweets[0].id, '222')
  assert.equal(tweets[0].replyButton, commentButton)
})

test('Grok reply notifications are skipped while ordinary replies mentioning Grok stay eligible', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const replyTargetHelpers = source.match(/  function outsideNestedTweet\(article, node\) \{[\s\S]*?\n  function ownTweetText\(article\) \{[\s\S]*?\n  \}/)?.[0]
  const definition = source.match(/  function collectTweets\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(replyTargetHelpers && definition)
  const makeArticle = (handle, id, text) => ({
    textContent: text,
    closest: () => null,
    querySelector(selector) {
      if (selector === 'a[href*="/status/"] time') return {
        getAttribute: () => new Date().toISOString(),
        closest: () => ({ getAttribute: () => `/${handle}/status/${id}` }),
      }
      if (selector === 'time[datetime]') return { getAttribute: () => new Date().toISOString() }
      if (selector === '[data-testid="reply"]') return {}
      return null
    },
    getBoundingClientRect: () => ({ top: 10 }),
  })
  const articles = [
    makeArticle('grok', '123', 'Replying to @tuaranx 我补充一点'),
    makeArticle('Grok', '124', 'Replying to @tuaranx 另一条回复'),
    makeArticle('reader', '125', 'Replying to @tuaranx @grok 这个问题怎么看？'),
  ]
  const main = { querySelectorAll: () => articles }
  const context = vm.createContext({
    document: { querySelector: () => main, body: main },
    window: { location: { origin: 'https://x.com' }, scrollY: 0 },
    state: { assistantMode: 'notifications' }, PANEL_ID: 'x-reply-clipboard-panel',
    currentAccountHandle: () => 'tuaranx', isNotificationPath: () => true,
    isNestedTweet: () => false, isPromoted: () => false,
    textOf: (article) => article?.textContent || '', loopApi: loop, URL,
  })
  vm.runInContext(`${source.match(/  function shanghaiDayKey\([\s\S]*?\n  \}/)[0]}\n${replyTargetHelpers}\n${definition}\nglobalThis.collect = collectTweets`, context)
  assert.deepEqual(Array.from(context.collect(), (tweet) => tweet.id), ['125'])
})

test('notification candidates stay inside the selected time window', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const replyTargetHelpers = source.match(/  function outsideNestedTweet\(article, node\) \{[\s\S]*?\n  function ownTweetText\(article\) \{[\s\S]*?\n  \}/)?.[0]
  const definition = source.match(/  function collectTweets\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(replyTargetHelpers && definition)
  let ageHours = 3
  const article = {
    textContent: 'Replying to @tuaranx 已有旧回复',
    closest: () => null,
    querySelector(selector) {
      if (selector === 'a[href*="/status/"] time') return {
        getAttribute: () => new Date(Date.now() - ageHours * 60 * 60 * 1000).toISOString(),
        closest: () => ({ getAttribute: () => '/reader/status/123456789' }),
      }
      if (selector === 'time[datetime]') return { getAttribute: () => new Date(Date.now() - ageHours * 60 * 60 * 1000).toISOString() }
      if (selector === '[data-testid="reply"]') return {}
      return null
    },
    getBoundingClientRect: () => ({ top: 0 }),
  }
  const main = { querySelectorAll: () => [article] }
  const context = vm.createContext({
    state: { assistantMode: 'notifications', schedulePace: 'medium' },
    document: { querySelector: () => main, body: main }, window: { location: { origin: 'https://x.com' }, scrollY: 0 }, PANEL_ID: 'x-reply-clipboard-panel',
    currentAccountHandle: () => 'tuaranx', isNotificationPath: () => true, isNestedTweet: () => false,
    isPromoted: () => false, textOf: (node) => node?.textContent || '', loopApi: loop, URL,
  })
  vm.runInContext(`${source.match(/  function shanghaiDayKey\([\s\S]*?\n  \}/)[0]}\n${replyTargetHelpers}\n${definition}\nglobalThis.collect = collectTweets`, context)
  ageHours = 1
  assert.deepEqual(Array.from(context.collect(), (tweet) => tweet.id), ['123456789'])
  ageHours = 3
  assert.deepEqual(Array.from(context.collect(), (tweet) => tweet.id), [])
  context.state.schedulePace = 'boundary'
  ageHours = 20
  assert.deepEqual(Array.from(context.collect(), (tweet) => tweet.id), ['123456789'])
  ageHours = 25
  assert.deepEqual(Array.from(context.collect(), (tweet) => tweet.id), [])
})

test('notification scan accepts the last 24 hours and excludes older or unknown timestamps', () => {
  const now = Date.parse('2026-11-05T12:00:00+08:00')
  assert.equal(loop.notificationWithinWindow(now - 23 * 60 * 60 * 1000, now), true)
  assert.equal(loop.notificationWithinWindow(now - 24 * 60 * 60 * 1000, now), true)
  assert.equal(loop.notificationWithinWindow(now - 24 * 60 * 60 * 1000 - 1, now), false)
  assert.equal(loop.notificationWithinWindow(0, now), false)
  assert.equal(loop.notificationWindowMs('medium'), 2 * 60 * 60 * 1000)
  assert.equal(loop.notificationWindowMs('fast'), 4 * 60 * 60 * 1000)
  assert.equal(loop.notificationWindowMs(), 24 * 60 * 60 * 1000)
  assert.equal(loop.notificationWindowMs('boundary'), 24 * 60 * 60 * 1000)
  assert.equal(loop.notificationWithinWindow(now - 3 * 60 * 60 * 1000, now, loop.notificationWindowMs('medium')), false)
  assert.equal(loop.notificationWithinWindow(now - 60 * 60 * 1000, now, loop.notificationWindowMs('medium')), true)
})

test('notification scan stops at the time window, refreshes once, then returns the tab', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const pace = source.match(/  function notificationWindowPace\(\) \{[\s\S]*?\n  \}/)?.[0]
  const label = source.match(/  function notificationWindowLabel\(\) \{[\s\S]*?\n  \}/)?.[0]
  const boundary = source.match(/  function notificationFeedReachedOldBoundary\(now = Date\.now\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  const finish = source.match(/  async function finishNotificationScan\(reason = [\s\S]*?\n  \}/)?.[0]
  assert.ok(pace && label && boundary && finish)
  assert.match(source, /saved\.running && !launchedStart/)
  assert.match(source, /untouched && alreadyAtBoundary/)
  assert.match(source, /xrc-start-reload/)
  const now = Date.parse('2026-11-05T12:00:00+08:00')
  let ageHours = 25
  const article = { closest: () => null }
  const events = []
  const context = vm.createContext({
    state: { assistantMode: 'notifications', schedulePace: 'medium', notificationBoundaryRefreshed: false, total: 2, running: true },
    taskSchedule: { rules: {} },
    document: { querySelector: () => ({ querySelectorAll: () => [article] }) },
    PANEL_ID: 'x-reply-clipboard-panel', isNestedTweet: () => false,
    listOwn: () => [{ getAttribute: () => new Date(now - ageHours * 60 * 60 * 1000).toISOString() }],
    loopApi: loop,
    writeSaved: () => events.push('saved'),
    reloadAndResume: async () => { events.push('refreshed'); return true },
    finishCycleAndScheduleNext: async () => { events.push('scheduled'); return 'scheduled' },
  })
  vm.runInContext(`${pace}\n${label}\n${boundary}\n${finish}\nglobalThis.atBoundary = notificationFeedReachedOldBoundary\nglobalThis.finish = finishNotificationScan\nglobalThis.label = notificationWindowLabel`, context)
  assert.equal(context.atBoundary(now), true)
  ageHours = 1
  assert.equal(context.atBoundary(now), false)
  assert.equal(await context.finish(), 'reload')
  assert.equal(await context.finish(), 'stopped')
  assert.equal(context.state.running, false)
  assert.deepEqual(events, ['saved', 'refreshed'])
  context.state.total = 0
  context.state.pageCount = 0
  context.state.notificationBoundaryRefreshed = false
  context.state.running = true
  ageHours = 25
  assert.equal(await context.finish('已到窗口外'), 'stopped')
  assert.equal(context.state.running, false)
  assert.deepEqual(events, ['saved', 'refreshed'])
  context.taskSchedule.rules = { notifications: { pace: 'fast' } }
  context.state.schedulePace = 'slow'
  ageHours = 2
  assert.equal(context.atBoundary(now), false)
  ageHours = 5
  assert.equal(context.atBoundary(now), true)
  assert.equal(context.label(), '4 小时')
})

test('old notification cooldown is cleared once after the scan fix', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const definition = source.match(/  function readSaved\(mode = currentTaskKey\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const saved = { phraseStore: 'test', assistantMode: 'notifications', nextCycleAt: Date.now() + 300000 }
  const context = vm.createContext({
    sessionStorage: { getItem: () => JSON.stringify(saved) },
    STORAGE_KEY: 'test-storage',
    taskStateKey: () => 'test-task-storage',
    savedDefaults: () => ({ nextCycleAt: -1 }),
    PHRASE_STORE: 'test',
    NOTIFICATION_CYCLE_POLICY_VERSION: 2,
    loopApi: { scheduleProfile: () => ({ id: 'medium' }), DEFAULT_SCHEDULE_PACE: 'medium' },
    clampInterval: (value) => value || 60,
    DEFAULT_ROUND_INTERVAL_SECONDS: 60,
    MIN_ROUND_INTERVAL_SECONDS: 1,
    MAX_ROUND_INTERVAL_SECONDS: 300,
    normalizeRunPlan: () => null,
    validPanelView: (value) => value || 'normal',
    validAssistantMode: (value) => value || 'timeline',
    validMutualMode: (value) => value || 'unfollow',
    validReplyMode: (value) => value || 'ai',
    RUN_SIZE: 100,
    isScriptFailureReason: () => false,
    state: {},
  })
  vm.runInContext(`${definition.replace(/return savedDefaults\(\);\n    \}/gu, 'throw error;\n    }')}\nglobalThis.read = readSaved`, context)
  assert.equal(context.read('notifications').nextCycleAt, 0)
  saved.notificationCyclePolicyVersion = 2
  assert.equal(context.read('notifications').nextCycleAt, saved.nextCycleAt)
})

test('recognizes the list routes used by the integrated mutual helper', () => {
  assert.equal(mutual.targetPath('targetFollow'), '')
  assert.equal(['/crazypig9y/followers', '/jianlvup/followers', '/jianlvya/followers', '/kyotom08/followers', '/Chill_Alpha/followers'].includes(mutual.targetPath('targetFollow')), false)
  assert.equal(mutual.isFollowingPath('/tuaran/following'), true)
  assert.equal(mutual.isFollowingPath('/tuaran/followers'), false)
  assert.equal(mutual.isFollowersPath('/tuaran/followers'), true)
  assert.equal(mutual.isFollowersPath('/tuaran/verified_followers'), true)
  assert.equal(mutual.isFollowersPath('/home'), false)
  assert.equal(mutual.constants.FOLLOW_ACTION_DELAY_MS, 2000)
  assert.equal(mutual.constants.FOLLOW_BATCH_SIZE, 100)
  assert.equal(mutual.targetFollowQuota('slow'), 5)
  assert.equal(mutual.targetFollowQuota('medium'), 10)
  assert.equal(mutual.targetFollowQuota('fast'), 15)
  assert.equal(mutual.targetFollowQuota('turbo'), 15)
  assert.equal(mutual.followBackQuota('slow'), 5)
  assert.equal(mutual.followBackQuota('fast'), 15)
  assert.equal(mutual.textIsNonSimplified('中国'), false)
  assert.equal(mutual.textIsNonSimplified('中國'), true)
  assert.equal(mutual.textIsNonSimplified('Hello'), true)
  assert.equal(mutual.textIsNonSimplified('你好'), false)
  assert.equal(mutual.textIsNonSimplified('こんにちは'), true)
  assert.equal(mutual.isRateLimitText('抱歉，你受到速度限制。请稍等片刻，然后再试一次。'), true)
  assert.equal(mutual.isRateLimitText('受到速率限制。请稍等片刻后再试。'), true)
  assert.equal(mutual.isRateLimitText('Sorry, you are rate limited. Please wait a moment and try again.'), true)
  assert.equal(mutual.isRateLimitText('You are unable to follow more people at this time.'), true)
  assert.equal(mutual.isRateLimitText('目前无法关注更多用户'), true)
  assert.equal(mutual.isRateLimitText('現時点ではこれ以上のユーザーをフォローできません'), true)
  assert.equal(mutual.isRateLimitText('关注'), false)
  assert.equal(mutual.constants.FOLLOW_BATCH_COOLDOWN_MS, 5 * 60 * 1000)
  assert.deepEqual(mutual.constants.FOLLOW_ROUND_GAP_SECONDS, { slow: 10 * 60, medium: 5 * 60, fast: 3 * 60, turbo: 2 * 60 })
  assert.equal(mutual.followBatchCooldownMs('slow'), 10 * 60 * 1000)
  assert.equal(mutual.createFollowBackPlan('medium', () => 0).roundIntervalMs, 5 * 60 * 1000)
  assert.equal(mutual.constants.FOLLOW_MAX_PER_RUN, 400)
  assert.equal(mutual.constants.FOLLOW_DAILY_LIMIT, 400)
  assert.equal(mutual.constants.RATE_LIMIT_COOLDOWN_MS, 30 * 60 * 1000)
})

test('follow-back buttons accept Chinese aria-labels with @handle', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const isFollowBackButton = source.match(/  function isFollowBackButton\(button\) \{[\s\S]*?\n  \}/)?.[0]
  const isPlainFollowButton = source.match(/  function isPlainFollowButton\(button\) \{[\s\S]*?\n  \}/)?.[0]
  const isFollowingButton = source.match(/  function isFollowingButton\(button\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(isFollowBackButton && isPlainFollowButton && isFollowingButton)
  const context = vm.createContext({
    buttonLabel: (button) => String(button?.['aria-label'] || button?.label || '').trim(),
    FOLLOW_BACK_RE: /^(Follow back|回关)$/i,
    FOLLOWING_RE: /^(Following|正在关注)$/i,
    FOLLOW_RE: /^(Follow|关注)$/i,
  })
  vm.runInContext(`${isFollowingButton}\n${isFollowBackButton}\n${isPlainFollowButton}\nglobalThis.check = isFollowBackButton`, context)
  assert.equal(context.check({ 'aria-label': '回关' }), true)
  assert.equal(context.check({ 'aria-label': '回关 @tuaran' }), true)
  assert.equal(context.check({ 'aria-label': 'Follow back @tuaran' }), true)
  assert.equal(context.check({ 'aria-label': '关注 @tuaran' }), false)
  assert.equal(context.check({ 'aria-label': '正在关注 @tuaran' }), false)
})

test('a followed-back account is kept when any name or bio fragment contains Chinese', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const profileTextParts = source.match(/  function profileTextParts\(row, handle\) \{[\s\S]*?\n  \}/)?.[0]
  const profileHasChinese = source.match(/  function profileHasChinese\(row, handle\) \{[\s\S]*?\n  \}/)?.[0]
  const profileNonChinese = source.match(/  function profileNonChinese\(row, handle\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(profileTextParts && profileHasChinese && profileNonChinese)
  const context = vm.createContext({
    textOf: (node) => String(node?.textContent || "").trim(),
    buttonLabel: (button) => String(button?.getAttribute?.("aria-label") || button?.textContent || "").trim(),
    FOLLOWS_YOU_RE: /(Follows you|关注了你)/i,
  })
  vm.runInContext(`${profileTextParts}\n${profileHasChinese}\n${profileNonChinese}\nglobalThis.check = profileNonChinese`, context)
  const row = (fragments) => ({ querySelectorAll: () => fragments.map((textContent) => ({ textContent })) })
  assert.equal(context.check(row(['wang wei', '@wangweiaigg', 'Follows you', 'gpt官方代充', 'https://example.com/very/long/english/link']), '@wangweiaigg'), false)
  assert.equal(context.check(row(['中文名', '@account', 'Follows you', 'English biography']), '@account'), false)
  assert.equal(context.check(row(['wang wei', '@wangweiaigg', 'Follows you gpt官方代充', 'English biography']), '@wangweiaigg'), false)
  assert.equal(context.check(row(['wang wei', '@wangweiaigg', 'Follows you', 'English biography']), '@wangweiaigg'), true)
  assert.equal(context.check(row(['Alice', '@english']), '@english'), true)
})

test('follow-back and target-follow require Chinese in the name or bio', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const profileTextParts = source.match(/  function profileTextParts\(row, handle\) \{[\s\S]*?\n  \}/)?.[0]
  const profileHasChinese = source.match(/  function profileHasChinese\(row, handle\) \{[\s\S]*?\n  \}/)?.[0]
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(profileTextParts && profileHasChinese && runWithStorage)
  const profileContext = vm.createContext({
    textOf: (node) => node.textContent || "",
    FOLLOWS_YOU_RE: /(Follows you|关注了你)/i,
    buttonLabel: (button) => (button?.getAttribute?.("aria-label") || button?.textContent || "").trim(),
  })
  vm.runInContext(`${profileTextParts}\n${profileHasChinese}\nglobalThis.hasChinese = profileHasChinese`, profileContext)
  const row = (...parts) => ({ querySelectorAll: () => parts.map((textContent) => ({ textContent })) })
  assert.equal(profileContext.hasChinese(row('Alice', '中文简介')), true)
  assert.equal(profileContext.hasChinese(row('中文姓名', 'English bio')), true)
  assert.equal(profileContext.hasChinese(row('Alice', 'English bio')), false)
  const described = (name, bio) => ({
    querySelector: (selector) => selector === '[data-testid="User-Name"]' ? { textContent: name }
      : selector === '[data-testid="UserDescription"]' ? { textContent: bio } : null,
    querySelectorAll: () => [{ textContent: '关注了你' }],
  })
  assert.equal(profileContext.hasChinese(described('Alice', '中文简介')), true)
  assert.equal(profileContext.hasChinese(described('中文姓名', 'English bio')), true)
  assert.equal(profileContext.hasChinese(described('Alice', 'English bio')), false)
  const latinName = { textContent: '333lbn@333lbn', contains() { return false } }
  const chineseBio = { textContent: '不必在意我发了什么，只是为了博取流量', contains() { return false } }
  const visibleBio = {
    closest() { return null },
    querySelector(selector) {
      if (selector === '[data-testid="User-Name"]' || selector === '[data-testid="UserName"]') return latinName
      return null
    },
    querySelectorAll(selector) {
      if (selector === '[dir="ltr"], [dir="auto"]') return [chineseBio]
      if (String(selector).includes('button')) return [{ textContent: 'Follow', getAttribute: () => 'Follow @333lbn' }]
      return []
    },
  }
  assert.equal(profileContext.hasChinese(visibleBio), true)
  const englishOnly = {
    textContent: 'Alice @english 关注',
    closest() { return null },
    querySelector(selector) {
      if (selector === '[data-testid="User-Name"]' || selector === '[data-testid="UserName"]') return { textContent: 'Alice@english', contains() { return false } }
      return null
    },
    querySelectorAll(selector) {
      if (String(selector).includes('button')) return [{ textContent: '关注', getAttribute: () => '关注 @english' }]
      return []
    },
  }
  assert.equal(profileContext.hasChinese(englishOnly), false)
  const followersRow = {
    textContent: 'Dora @DoraLizi 读书，看人性与社会；投资，看生意与价值。 Follow',
    closest() { return null },
    querySelector() { return null },
    querySelectorAll(selector) {
      if (String(selector).includes('button')) return [{ textContent: 'Follow', innerText: 'Follow', getAttribute: () => 'Follow @DoraLizi' }]
      return []
    },
  }
  assert.equal(profileContext.hasChinese(followersRow), true)
  const englishRow = {
    textContent: 'Dean @DeanWeberByy AI video engineer building reliable media workflows. Follow',
    closest() { return null },
    querySelector() { return null },
    querySelectorAll(selector) {
      if (String(selector).includes('button')) return [{ textContent: 'Follow', innerText: 'Follow', getAttribute: () => 'Follow @DeanWeberByy' }]
      return []
    },
  }
  assert.equal(profileContext.hasChinese(englishRow), false)

  const picked = []
  const state = { running: false, stopping: false, mode: '', sharedDailyFollowed: 0, seenHandles: new Set(), skippedHandles: new Set(), errors: 0 }
  const candidates = [
    { handle: '@english', candidate: false, hasChineseProfile: false },
    { handle: '@chinese', candidate: true, hasChineseProfile: true },
  ]
  const context = vm.createContext({
    state, isFollowingPage: () => false, isFollowersPage: () => true, targetFollowHandleFromPath: () => '', listReady: () => true,
    // The followers list has rows, so the empty-followers guard must not stop the run.
    followersPageEmpty: () => false,
    loadSharedFollowRate: async () => {}, reset: (mode) => { state.running = true; state.mode = mode },
    emit: () => {}, waitForSharedCooldown: async () => true, rateLimitVisible: () => false, automationWarningVisible: () => false,
    visibleRows: () => candidates, actFollowBack: async (item) => { picked.push(item.handle); state.stopping = true; return true },
    actUnfollow: async () => true, actTargetFollow: async () => true, reportMutualAction: () => {},
    waitForPlatformRateLimit: async () => true, persistSharedFollowRate: async () => {}, sleepActive: async () => {},
    FOLLOW_DAILY_LIMIT: 400, FOLLOW_BATCH_SIZE: 15, FOLLOW_BATCH_COOLDOWN_MS: 20 * 60 * 1000,
    FOLLOW_ACTION_DELAY_MS: 2000, MAX_STALLED_SCROLLS: 4,
    followBatchCooldownMs: () => 20 * 60 * 1000,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  assert.equal(await context.runTest('followBack', () => {}), true)
  assert.deepEqual(picked, ['@chinese'])
})

test('visible follow candidates exclude profiles with no Chinese in either field', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const definition = source.match(/  function visibleRows\(mode\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const samples = [
    { handle: '@english', chinese: false },
    { handle: '@name_cn', chinese: true },
    { handle: '@bio_cn', chinese: true },
  ]
  let activeMode = 'followBack'
  const context = vm.createContext({
    rows: () => samples,
    findFollowingButton: () => null,
    findFollowBackButton: () => activeMode === 'followBack' ? {} : null,
    findPlainFollowButton: () => activeMode === 'targetFollow' ? {} : null,
    findHandle: (row) => row.handle,
    hasFollowsYou: () => true,
    followsYouStatus: () => 'yes',
    profileNonChinese: () => false,
    profileHasChinese: (row) => row.chinese,
    state: { unfollowEnglish: false },
  })
  vm.runInContext(`function followProfileMatches(row, handle) { return profileHasChinese(row, handle); }\n${definition}\nglobalThis.visible = visibleRows`, context)
  for (const mode of ['followBack', 'targetFollow']) {
    activeMode = mode
    const candidates = context.visible(mode).filter((item) => item.candidate).map((item) => item.handle)
    assert.deepEqual(candidates, ['@name_cn', '@bio_cn'])
  }
})

test('automatic unfollow waits two seconds and rescans after reaching the bottom without applying the shared follow quota', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(runWithStorage)
  const waits = []
  let clock = 1000
  let scrollsToTop = 0
  let storageReads = 0
  const candidates = [
    { handle: '@person1', candidate: true, followsYou: false },
    { handle: '@person2', candidate: true, followsYou: false },
  ]
  const state = {
    running: false, stopping: false, mode: '', unfollowMode: 'auto', unfollowed: 0,
    sharedDailyFollowed: 400, sharedBatchProgress: 15,
    skipped: 0, errors: 0, cooldownUntil: 1,
    seenHandles: new Set(), skippedHandles: new Set(),
  }
  const context = vm.createContext({
    state, isFollowingPage: () => true, isFollowersPage: () => false, listReady: () => true,
    targetFollowHandleFromPath: () => '', targetPath: () => '',
    loadSharedFollowRate: async () => { storageReads += 1 },
    loadUnfollowReview: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode },
    emit: () => {}, waitForSharedCooldown: async () => true,
    rateLimitVisible: () => false, automationWarningVisible: () => false, visibleRows: () => candidates,
    actUnfollow: async () => { state.unfollowed += 1; if (state.unfollowed === 3) state.stopping = true; return true },
    actFollowBack: async () => true, actTargetFollow: async () => true,
    reportMutualAction: () => {}, waitForPlatformRateLimit: async () => true,
    persistSharedFollowRate: async () => {},
    sleepActive: async (ms) => { waits.push(ms); if (ms === 1000) clock += 30 * 60 * 1000 },
    scrollForward: async () => ({ progressed: false, atBottom: true }),
    window: { scrollTo: () => { scrollsToTop += 1 } },
    Date: { now: () => clock },
    formatClock: () => '30:00',
    FOLLOW_DAILY_LIMIT: 400, FOLLOW_MAX_PER_RUN: 400,
    FOLLOW_BATCH_SIZE: 15, FOLLOW_BATCH_COOLDOWN_MS: 20 * 60 * 1000,
    FOLLOW_ACTION_DELAY_MS: 2000, MAX_STALLED_SCROLLS: 4, RESCAN_INTERVAL_MS: 30 * 60 * 1000,
    SCROLL_DELAY_MS: 450,
    followBatchCooldownMs: () => 20 * 60 * 1000,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  assert.equal(await context.runTest('unfollow', () => {}), true)
  assert.deepEqual(waits, [2000, 2000, 1000, 450])
  assert.equal(storageReads, 1)
  assert.equal(state.unfollowed, 3)
  assert.equal(scrollsToTop, 1)
  assert.equal(state.cooldownUntil, 0)
})

test('manual unfollow records each candidate once and finishes without clicking Following', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  const state = { running: false, stopping: false, mode: '', unfollowMode: 'manual', unfollowReview: [],
    seenHandles: new Set(), skippedHandles: new Set(), skipped: 0, errors: 0, cooldownUntil: 0 }
  const recorded = []
  const context = vm.createContext({
    state, isFollowingPage: () => true, isFollowersPage: () => false, listReady: () => true,
    loadUnfollowReview: async () => {}, loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode }, emit: () => {},
    rateLimitVisible: () => false, automationWarningVisible: () => false,
    followingRetryButton: () => null, MANUAL_LIST_RETRY_LIMIT: 3, MANUAL_LIST_EMPTY_LIMIT: 12,
    visibleRows: () => [{ handle: '@person1', candidate: true, followsYou: false },
      { handle: '@person2', candidate: true, followsYou: false }],
    addUnfollowReview: async (item) => { recorded.push(item.handle); state.unfollowReview.push({ handle: item.handle }) },
    actUnfollow: async () => { throw new Error('manual scan clicked Following') },
    scrollForward: async () => ({ progressed: false, atBottom: true }),
    sleepActive: async () => {}, formatClock: () => '',
    FOLLOW_DAILY_LIMIT: 400, MAX_STALLED_SCROLLS: 4, TARGET_SOURCE_IDLE_MS: 10000,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  assert.equal(await context.runTest('unfollow', () => {}), true)
  assert.deepEqual(recorded, ['@person1', '@person2'])
  assert.equal(state.running, false)
  assert.equal(state.unfollowReview.length, 2)
})

test('manual unfollow retries an X error page three times, preserves candidates and then yields', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(runWithStorage)
  const review = [{ handle: 'saved1', reason: 'notFollowingBack', addedAt: 1 }]
  const state = { running: false, stopping: false, mode: '', unfollowMode: 'manual', unfollowReview: review,
    seenHandles: new Set(), skippedHandles: new Set(), skipped: 0, errors: 0, cooldownUntil: 0 }
  let clicked = 0
  const context = vm.createContext({
    state, isFollowingPage: () => true, listReady: () => true,
    loadUnfollowReview: async () => {}, loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode }, emit: () => {},
    rateLimitVisible: () => false, automationWarningVisible: () => false,
    followingRetryButton: () => ({ click() { clicked += 1 } }),
    visibleRows: () => [], sleepActive: async () => {},
    MANUAL_LIST_RETRY_LIMIT: 3, MANUAL_LIST_EMPTY_LIMIT: 12,
    FOLLOW_DAILY_LIMIT: 400, FOLLOW_MAX_PER_RUN: 400,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  const result = await context.runTest('unfollow', () => {})
  assert.equal(clicked, 3)
  assert.equal(result.attempts, 3)
  assert.match(result.error, /已保存 1 个/)
  assert.equal(state.running, false)
  assert.deepEqual(state.unfollowReview, review)
})

test('manual unfollow ends an empty loading page instead of scrolling forever', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  const state = { running: false, stopping: false, mode: '', unfollowMode: 'manual', unfollowReview: [],
    seenHandles: new Set(), skippedHandles: new Set(), skipped: 0, errors: 0, cooldownUntil: 0 }
  let waits = 0
  const context = vm.createContext({
    state, isFollowingPage: () => true, listReady: () => true,
    loadUnfollowReview: async () => {}, loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode }, emit: () => {},
    rateLimitVisible: () => false, automationWarningVisible: () => false,
    followingRetryButton: () => null, visibleRows: () => [],
    scrollForward: () => { throw new Error('empty X page must not scroll') },
    sleepActive: async () => { waits += 1 },
    MANUAL_LIST_RETRY_LIMIT: 3, MANUAL_LIST_EMPTY_LIMIT: 12,
    FOLLOW_DAILY_LIMIT: 400, FOLLOW_MAX_PER_RUN: 400,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  const result = await context.runTest('unfollow', () => {})
  assert.equal(waits, 11)
  assert.match(result.error, /检查 12 次后结束/)
})

test('unfollow review defaults to manual mode and persists account-specific removals', async () => {
  const saved = {}
  globalThis.document = { querySelector: () => null }
  globalThis.chrome = { runtime: { id: 'test-extension' }, storage: { local: {
    async get(keys) { return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map((key) => [key, saved[key]])) },
    async set(value) { Object.assign(saved, value) },
  } } }
  try {
    const initial = await mutual.loadUnfollowReview()
    assert.equal(initial.unfollowMode, 'manual')
    assert.deepEqual(initial.unfollowReview, [])
    await mutual.setUnfollowMode('auto')
    assert.equal((await mutual.loadUnfollowReview()).unfollowMode, 'auto')
    saved.xrcUnfollowReview = []
    saved['xrcUnfollowReview:default'] = [{ handle: 'person1', reason: 'notFollowingBack', addedAt: 1 }]
    assert.equal((await mutual.loadUnfollowReview()).unfollowReview.length, 1)
    await mutual.removeUnfollowReview('person1')
    assert.deepEqual(saved['xrcUnfollowReview:default'], [])
    saved.xrcAccountHandle = 'tuaran'
    saved['xrcUnfollowReview:tuaran'] = [{ handle: 'saved2', reason: 'nonChinese', addedAt: 2 }]
    const restored = await mutual.loadUnfollowReview()
    assert.equal(restored.unfollowReview[0].handle, 'saved2')
  } finally {
    delete globalThis.chrome
    delete globalThis.document
  }
})

test('mutual platform limit shows a countdown and can be stopped during cooldown', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const waitForPlatformRateLimit = source.match(/  async function waitForPlatformRateLimit\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(waitForPlatformRateLimit)
  const state = { stopping: false, cooldownUntil: 0, acknowledgedRateLimits: new Set() }
  const statuses = []
  const context = vm.createContext({
    state, Date: { now: () => 1000 }, RATE_LIMIT_COOLDOWN_MS: 30 * 60 * 1000,
    rateLimitNodes: () => [], reportMutualAction() {}, formatClock: () => '30:00',
    persistSharedFollowRate: async () => {},
    emit: (status) => { if (status) statuses.push(status) },
    sleepActive: async (ms) => { assert.equal(ms, 1000); state.stopping = true },
  })
  vm.runInContext(`${waitForPlatformRateLimit}\nglobalThis.waitTest = waitForPlatformRateLimit`, context)
  assert.equal(await context.waitTest(), false)
  assert.equal(state.cooldownUntil, 1000 + 30 * 60 * 1000)
  assert.match(statuses[0], /30:00 后继续/)
})

test('loads one shared follow quota for unfollow, follow-back, and target-follow modes', async () => {
  const now = new Date()
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  globalThis.chrome = {
    storage: {
      local: {
        get: async () => ({
          xrcTargetFollowDaily: { date: today, count: 23, batchProgress: 8, cooldownUntil: 0 },
        }),
        set: async () => {},
      },
    },
  }
  try {
    const snapshot = await mutual.refreshSharedFollowRate()
    assert.equal(snapshot.sharedDailyFollowed, 23)
    assert.equal(snapshot.sharedBatchProgress, 8)
  } finally {
    delete globalThis.chrome
  }
})

test('a confirmed follow-back increments the same persisted batch as target-follow', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const record = source.match(/  async function recordSharedFollow\(\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(record)
  const state = { mode: 'followBack', sharedDailyFollowed: 14, sharedBatchProgress: 14 }
  const saved = []
  const context = vm.createContext({
    state,
    loadSharedFollowRate: async () => {},
    persistSharedFollowRate: async () => { saved.push([state.sharedDailyFollowed, state.sharedBatchProgress]) },
  })
  vm.runInContext(`${record}\nglobalThis.recordTest = recordSharedFollow`, context)
  await context.recordTest()
  assert.deepEqual(saved, [[15, 15]])
  state.mode = 'targetFollow'
  await context.recordTest()
  assert.deepEqual(saved.at(-1), [16, 16])
})

test('invalidated follow storage keeps the last quota and stops the task without an unhandled rejection', async () => {
  const now = new Date()
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
  globalThis.window = { location: { pathname: '/tuaran/following' } }
  globalThis.chrome = {
    runtime: { id: 'test-extension' },
    storage: { local: {
      async get() { return { xrcTargetFollowDaily: { date: today, count: 23, batchProgress: 8, cooldownUntil: 0 } } },
      async set() {},
    } },
  }
  try {
    assert.equal((await mutual.refreshSharedFollowRate()).sharedDailyFollowed, 23)
    globalThis.chrome.runtime.id = undefined
    const stale = await mutual.refreshSharedFollowRate()
    assert.equal(stale.sharedDailyFollowed, 23)
    assert.match(stale.status, /刷新此 X 页面/)
    const result = await mutual.run('unfollow', () => {})
    assert.match(result.error, /刷新此 X 页面/)
    assert.equal(mutual.snapshot().running, false)
  } finally {
    delete globalThis.chrome
    delete globalThis.window
  }
})

test('follow task stops if its shared quota cannot be saved', async () => {
  const now = new Date()
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
  let writes = 0
  globalThis.window = { location: { pathname: '/tuaran/following' } }
  globalThis.chrome = {
    runtime: { id: 'test-extension' },
    storage: { local: {
      async get() { return { xrcTargetFollowDaily: { date: today, count: 23, batchProgress: 100, cooldownUntil: 0 } } },
      async set() { writes += 1; throw new Error('storage failed') },
    } },
  }
  try {
    const result = await mutual.run('unfollow', () => {})
    assert.equal(writes, 1)
    assert.match(result.error, /关注记录无法保存/)
    assert.equal(mutual.snapshot().running, false)
    assert.equal(mutual.snapshot().sharedDailyFollowed, 23)
  } finally {
    delete globalThis.chrome
    delete globalThis.window
  }
})

test('matches a saved phrase after X collapses spaces or inserts invisible characters', () => {
  const phrases = require('../../tools/x-reply-clipboard-extension/phrases.js')
  assert.equal(loop.normalizePhraseText(' 🧇.  .🧇\u200b '), '🧇..🧇')
  assert.equal(loop.phraseIndexFromText(phrases, '手写内容'), -1)
  assert.equal(loop.repeatedPhraseIndexFromText(phrases, '稳稳'), phrases.indexOf('稳'))
  assert.equal(loop.repeatedPhraseIndexFromText(phrases, '手写内容'), -1)
  assert.equal(loop.placeholderMixedPhraseIndexFromText(phrases, '稳st your reply'), phrases.indexOf('稳'))
  assert.equal(loop.placeholderMixedPhraseIndexFromText(phrases, '手写内容'), -1)
})

test('picks a different phrase index and never repeats the current one', () => {
  assert.equal(loop.nextPhraseIndex(1, 0, () => 0), 0)
  assert.equal(loop.nextPhraseIndex(55, 0, () => 0), 1)
  assert.equal(loop.nextPhraseIndex(55, 10, () => 10), 11)
  assert.equal(loop.nextPhraseIndex(55, 54, () => 53), 53)
  assert.equal(loop.nextPhraseIndex(55, 54, () => 0), 0)
  const phrases = require('../../tools/x-reply-clipboard-extension/phrases.js')
  assert.equal(phrases.length, 100)
  assert.equal(phrases[0], '原来是这样，这下前因后果就说得通了。')
  assert.equal(new Set(phrases).size, 100)
  assert.ok(phrases.every((phrase) => phrase.trim()))
  assert.ok(phrases.every((phrase) => phrase.length >= 10))
  assert.ok(phrases.includes('正解，我感觉这个没毛病。'))
  assert.ok(phrases.includes('不错😌谢谢老铁的分享～'))
  const emojiPhrases = phrases.filter((phrase) => /\p{Extended_Pictographic}/u.test(phrase))
  assert.ok(emojiPhrases.length >= 30 && emojiPhrases.length <= 45)
  assert.ok(emojiPhrases.every((phrase) => /[\p{Script=Han}A-Za-z]/u.test(phrase)))
})

test('content script keeps the randomized reply loop wired to the reply popup', async () => {
  const content = await readFile(new URL('content.js', extensionDir), 'utf8')
  const mutualSource = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const posterSource = await readFile(new URL('poster.js', extensionDir), 'utf8')
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  const posterFixture = await readFile(new URL('fixtures/poster.html', extensionDir), 'utf8')
  const timerSource = await readFile(new URL('timer.js', extensionDir), 'utf8')
  const offscreenSource = await readFile(new URL('offscreen.js', extensionDir), 'utf8')
  const timerWorkerSource = await readFile(new URL('timer-worker.js', extensionDir), 'utf8')
  const manifest = JSON.parse(await readFile(new URL('manifest.json', extensionDir), 'utf8'))
  const catalog = await readFile(new URL('../../lib/content/resourceCatalog.js', import.meta.url), 'utf8')
  const registry = await readFile(new URL('../../lib/content/contentRegistry.js', import.meta.url), 'utf8')
  const toolItems = await readFile(new URL('../../lib/site/toolItems.js', import.meta.url), 'utf8')
  const nextConfig = await readFile(new URL('../../next.config.js', import.meta.url), 'utf8')
  const resourcePage = await readFile(
    new URL('../../app/(site)/resources/x-reply-clipboard-extension/page.jsx', import.meta.url),
    'utf8',
  )
  const downloadButton = await readFile(
    new URL('../../app/(site)/resources/x-reply-clipboard-extension/ExtensionDownloadButton.jsx', import.meta.url),
    'utf8',
  )

  assert.equal(manifest.manifest_version, 3)
  assert.equal(manifest.name, '大互动智能体')
  const { X_EXTENSION_LATEST_VERSION } = await import('../../lib/community/xExtensionVersion.js')
  assert.equal(X_EXTENSION_LATEST_VERSION, '5.54.0')
  assert.equal(manifest.version, X_EXTENSION_LATEST_VERSION)
  assert.match(content, /\$\{score\}分/)
  assert.match(backgroundSource, /SCHEDULE_PRIORITY_HINT = "Harness 从统一任务池选择下一项。回退时优先评论回复，其余按分数和等待时长排序。"/)
  assert.match(backgroundSource, /MAX_TASK_PRIORITY = 10/)
  assert.ok(manifest.host_permissions.includes('https://x.com/*'))
  assert.ok(manifest.host_permissions.includes('https://twitter.com/*'))
  assert.ok(manifest.host_permissions.includes('https://juejin.cn/*'))
  assert.ok(manifest.host_permissions.includes('https://*.juejin.cn/*'))
  assert.ok(manifest.host_permissions.includes('https://www.xiaohongshu.com/*'))
  assert.ok(manifest.host_permissions.includes('https://creator.xiaohongshu.com/*'))
  assert.ok(manifest.host_permissions.includes('https://blog.csdn.net/*'))
  assert.ok(manifest.host_permissions.includes('https://mp.csdn.net/*'))
  assert.ok(manifest.host_permissions.includes('https://msg.csdn.net/*'))
  assert.ok(manifest.host_permissions.includes('https://2aran.com/*'))
  for (const host of ['https://api.b.ai/*', 'http://127.0.0.1:8765/*']) assert.ok(!manifest.host_permissions.includes(host))
  assert.equal(manifest.content_scripts[0].world, 'MAIN')
  assert.deepEqual(manifest.content_scripts[0].js, ['threadProof.js', 'draftFill.js', 'vendor/x-article/main-world.js'])
  assert.deepEqual(manifest.content_scripts[1].js, ['vendor/x-article/format-core.js', 'vendor/x-article/site-content.js'])
  assert.deepEqual(manifest.content_scripts[2].js, ['interactionAgentHandles.js', 'context.js'])
  assert.deepEqual(manifest.content_scripts[3].js, ['vendor/x-article/format-core.js', 'vendor/x-article/x-content.js', 'panelShell.js', 'platformBoard.js', 'modelAccess.js', 'actionTaxonomy.js', 'receipt.js', 'phrases.js', 'loop.js', 'timer.js', 'postImage.js', 'vendor/xhs-textcard/bundle.js', 'poster.js', 'kolMarketSources.js', 'leaderboard.js', 'interactionAgentPool.js', 'marketProfile.js', 'mutual.js', 'tweetPdf.js', 'autoLike.js', 'prunePosts.js', 'outcomeObserver.js', 'articleDraft.js', 'communityShare.js', 'communityCopy.js', 'kolRoster.js', 'workbenchCollector.js', 'extensionContext.js', 'bigInteractionArchive.js', 'interactionRecap.js', 'postPageMarks.js', 'panelTheme.js', 'idleTaskWindowAlert.js', 'agentPlanner.js', 'agentChat.js', 'statusLight.js', 'directMessages.js', 'content.js', 'experiments.js'])
  assert.deepEqual(manifest.permissions, ['storage', 'offscreen', 'alarms', 'tabs', 'unlimitedStorage', 'debugger', 'nativeMessaging'])
  assert.deepEqual(manifest.content_scripts[4].js, ['statusLight.js', 'panelShell.js', 'platformBoard.js', 'modelAccess.js', 'platformProfile.js', 'receipt.js', 'actionTaxonomy.js', 'platformReceipt.js', 'juejin/receipt.js', 'juejin/core.js', 'juejin/feed.js', 'juejin/content.js'])
  assert.deepEqual(manifest.content_scripts[6].js, ['statusLight.js', 'panelShell.js', 'platformBoard.js', 'modelAccess.js', 'actionTaxonomy.js', 'platformReceipt.js', 'xhs/tasks.js', 'xhs/receipt.js', 'xhs/note.js', 'xhs/poster.js', 'xhs/docs.js', 'xhs/studio.js', 'xhs/content.js'])
  assert.equal(manifest.content_scripts[7].world, 'MAIN')
  assert.deepEqual(manifest.content_scripts[7].js, ['xhs/creator-main.js'])
  assert.deepEqual(manifest.content_scripts[8].js, ['statusLight.js', 'panelShell.js', 'platformBoard.js', 'modelAccess.js', 'actionTaxonomy.js', 'platformReceipt.js', 'xhs/tasks.js', 'xhs/receipt.js', 'xhs/note.js', 'xhs/poster.js', 'xhs/docs.js', 'xhs/studio.js', 'xhs/creator.js', 'xhs/manager-core.js', 'xhs/manager.js'])
  assert.deepEqual(manifest.content_scripts[9].js, ['statusLight.js', 'panelShell.js', 'platformBoard.js', 'modelAccess.js', 'platformProfile.js', 'actionTaxonomy.js', 'platformReceipt.js', 'csdn/core.js', 'csdn/receipt.js', 'csdn/content.js'])
  assert.ok(manifest.content_scripts[9].matches.includes('https://blog.csdn.net/*'))
  assert.ok(manifest.content_scripts[9].matches.includes('https://msg.csdn.net/*'))
  assert.ok(manifest.host_permissions.includes('https://2aran.com/*'))
  assert.ok(manifest.host_permissions.includes('https://aihot.news/*'))
  assert.ok(manifest.host_permissions.includes('https://www.toutiao.com/*'))
  assert.ok(manifest.host_permissions.includes('https://www.zhihu.com/*'))
  assert.equal(manifest.background.service_worker, 'background.js')
  assert.match(nextConfig, /source: '\/resources\/x-mutual-cleaner-extension',[\s\S]*?destination: '\/resources\/x-reply-clipboard-extension'/)
  assert.doesNotMatch(toolItems, /sourcePath: 'tools\/x-(?:mutual-cleaner|tweet-to-pdf)-extension'/)
  assert.match(catalog, /resourceKey: 'resource:x-tweet-to-pdf-extension',[\s\S]*?legacy: true/)
  assert.match(catalog, /resourceKey: 'resource:x-mutual-cleaner-extension',[\s\S]*?legacy: true/)
  assert.match(backgroundSource, /xrc-tweet-pdf-open/)
  assert.match(backgroundSource, /RUNTIME_REPORT_MODES = Object\.freeze\(\[[\s\S]*?"notifications"[\s\S]*?"mutual-unfollow",[\s\S]*?"prune-posts", "prune-replies"\s*\]\)/)
  assert.match(backgroundSource, /phase: "idle"/)
  assert.match(backgroundSource, /phase: "unknown"/)
  const printHtml = await readFile(new URL('pdf/print.html', extensionDir), 'utf8')
  await Promise.all(['pdf/print.js', 'pdf/print.css'].map((path) => readFile(new URL(path, extensionDir), 'utf8')))
  assert.match(printHtml, /print\.js/)
  assert.match(backgroundSource, /xrc-task-open/)
  assert.match(backgroundSource, /xrc-task-register/)
  assert.match(backgroundSource, /chrome\.windows\.create/)
  assert.match(backgroundSource, /chrome\.tabs\.update/)
  assert.match(backgroundSource, /chrome\.storage\.session/)
  assert.match(backgroundSource, /chrome\.tabs\.sendMessage\(tabId, payload/)
  assert.match(backgroundSource, /scheduleBackgroundTimer\(message, sender\)/)
  assert.match(backgroundSource, /xrc-runtime-task-state/)
  assert.match(backgroundSource, /xrcPluginRuntime/)
  assert.match(timerSource, /xrc-timer-schedule/)
  assert.match(timerSource, /xrc-timer-fired/)
  assert.match(offscreenSource, /new Worker\(chrome\.runtime\.getURL\("timer-worker\.js"\)\)/)
  assert.match(offscreenSource, /tabId/)
  assert.match(timerWorkerSource, /setTimeout/)
  assert.match(timerWorkerSource, /tabId/)
  assert.match(posterSource, /tweetButtonInline/)
  assert.match(posterSource, /tweetTextarea_0/)
  assert.doesNotMatch(posterSource, /xrc-ai-post-generate/)
  assert.match(posterSource, /xrc-ai-news-rewrite/)
  assert.doesNotMatch(posterSource, /collectSourcePosts|sourceProfilePath/)
  assert.match(posterSource, /已取得\$\{sourceLabel\(item\.source\)\}素材，正在改写第/)
  assert.match(posterSource, /xrcPosterPublishList/)
  assert.match(posterSource, /列表发完前不会重新抓取/)
  assert.doesNotMatch(posterSource, /if \(!arrived\) state\.stopping = true/)
  assert.match(posterSource, /if \(!saved\?\.running\) return false/)
  assert.equal(poster.shouldCollect(0), true)
  assert.equal(poster.shouldCollect(3), false)
  assert.match(posterSource, /minGapSeconds: 10, maxGapSeconds: 18/)
  assert.match(posterSource, /sessionBatchSize/)
  assert.ok(poster.POST_SCHEDULE_PROFILES.every(profile => profile.minBatch === 1 && profile.maxBatch === 1))
  assert.match(posterSource, /RETRY_INTERVAL_MS = 60 \* 1000/)
  assert.match(posterSource, /depth < 30/)
  assert.match(posterSource, /visibleSubmits/)
  assert.match(posterSource, /上次异常：\$\{state\.lastError\}/)
  assert.match(posterSource, /正在重试待发列表中的这一条/)
  assert.match(posterSource, /发帖框有未发送内容，请手动处理/)
  assert.ok(posterSource.indexOf('const draft = editorText') < posterSource.indexOf('state.nextPostAt > Date.now()', posterSource.indexOf('const draft = editorText')))
  assert.ok(posterSource.indexOf('首页已打开，等待发帖框和 Post 按钮加载') < posterSource.indexOf('const queued = editorText'))
  assert.match(posterSource, /await waitForHomeComposer\(30000\)/)
  assert.doesNotMatch(posterSource, /为避免覆盖已暂停/)
  assert.match(posterSource, /state\.elapsedMs = state\.startedAt/)
  assert.match(posterFixture, /tweetButtonInline/)
  assert.match(posterFixture, /PASS poster sent=1/)
  assert.match(content, /data-testid="reply"/)
  assert.match(content, /tweetTextarea_/)
  assert.match(content, /contenteditable=\"true\"/)
  assert.match(content, /tweetButton/)
  assert.match(content, /location\.reload/)
  assert.match(content, /x-reply-clipboard-draft-v2/)
  assert.match(content, /nextPhraseIndex/)
  assert.match(content, /XReplyClipboardPhrases/)
  assert.doesNotMatch(content, /剪贴板是空的/)
  assert.doesNotMatch(content, /clipboard\.readText/)
  assert.doesNotMatch(content, /execCommand\("insertText"/)
  assert.match(content, /BATCH_SIZE/)
  assert.match(content, /seen === phrase/)
  assert.match(content, /SUBMIT_TIMEOUT_MS = 5000/)
  assert.match(content, /SEND_CONFIRM_TIMEOUT_MS = 5000/)
  assert.match(content, /REPLY_RECEIPT_GRACE_MS = 2000/)
  assert.match(content, /MIN_REPLY_GAP_SECONDS = 2/)
  assert.match(content, /ROUNDS_PER_RUN/)
  assert.match(content, /completedRounds/)
  assert.match(content, /processedIds: Array\.from\(processedIds\)/)
  assert.match(content, /result === "sent-composer-open" && !await closeReplyComposer\(\{ confirmedSent: true \}\)/)
  assert.match(content, /send-unconfirmed/)
  assert.match(content, /ambiguous-sent/)
  assert.match(content, /rememberRecentReply/)
  assert.match(content, /if \(result === "ambiguous-sent"\) \{[\s\S]*?rememberRecentReply\(phrase\)/)
  assert.match(content, /稍后重试同一条/)
  assert.match(content, /result === "reply-disabled"[\s\S]*replyButtonRetryPlan\(misses\)/)
  assert.match(content, /waitUntilReplyButtonReady\(next, plan\.delaySeconds \* 1000, plan\)/)
  assert.match(content, /if \(waited === "stopped"\) \{\s*if \(riskRoundRequested\) return advanceRoundAfterRisk\(\);\s*break;\s*\}/)
  assert.match(content, /这条帖子的评论按钮一直不可用，已跳过/)
  assert.match(content, /评论按钮暂时不可用，\$\{remaining\} 秒后重试同一条/)
  assert.match(content, /Your \(\?:post\|reply\) was sent/)
  assert.match(content, /回复\)已发送/)
  assert.match(content, /a\[href\*=\"\/status\/\"\]/)
  assert.match(content, /localMode && localMode !== mode/)
  assert.match(content, /Math\.max\(\s*MIN_REPLY_GAP_SECONDS/)
  assert.match(content, /currentAccountHandle/)
  assert.match(content, /tweet\.authorHandle !== ownHandle/)
  assert.doesNotMatch(content, /processedIds\.add\(next\.id\);\s*advancePhrase\(\);\s*writeSaved/)
  assert.doesNotMatch(content, /clickMatchingButton/)
  assert.doesNotMatch(content, /saveAndDismissComposer/)
  assert.doesNotMatch(content, /closeConfirmedComposer/)
  assert.match(content, /confirmedSent[\s\S]*?app-bar-close/)
  assert.doesNotMatch(content, /\bDiscard\b/)
  assert.match(content, /sent-composer-open/)
  assert.match(content, /phraseIndexFromText\(phrases, existingText\)/)
  assert.match(content, /repeatedPhraseIndexFromText\(phrases, existingText\)/)
  assert.match(content, /placeholderMixedPhraseIndexFromText\(phrases, existingText\)/)
  assert.match(content, /if \(!existingText\) \{\s*composer = existingComposer;\s*\}/)
  assert.match(content, /publishReply\(composer, outgoing\)/)
  const replyOnceBody = content.match(/async function replyOnce\(tweet, replyText\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(replyOnceBody)
  assert.ok(replyOnceBody.indexOf('await browseBeforeComment(tweet)') < replyOnceBody.indexOf('openComposer(tweet)'))
  assert.ok(replyOnceBody.indexOf('await browseBeforeComment(tweet)') < replyOnceBody.indexOf('publishReply(composer, outgoing)'))
  assert.match(content, /async function browseBeforeComment\(tweet\)/)
  assert.match(content, /randomCommentBrowsePauseMs\(Math\.random\)/)
  assert.match(content, /正在浏览这条帖子，约 \$\{seconds\} 秒后评论/)
  assert.match(content, /if \(browse === "risk-yield" \|\| browse === "stopped"\) return "stopped"/)
  assert.match(content, /if \(result === "stopped"\) \{\s*if \(riskRoundRequested\) return advanceRoundAfterRisk\(\);\s*break;\s*\}/)
  assert.doesNotMatch(content, /评论前会在这条帖子上随机停留 1、3、5 或 8 秒，再回复。/)
  assert.match(content, /getManifest/)
  assert.match(content, /大互动智能体/)
  assert.match(content, /启动排班/)
  assert.match(content, /xrc-flow-start/)
  assert.match(content, /taskWindowLabel/)
  assert.match(content, /stripManagedTaskTitle/)
  assert.match(content, /@\$\{handle\} · \$\{label\}/)
  assert.match(content, /account\.textContent = handle \? `账号：@\$\{handle\}\$\{marketSuffix\}` : "账号：—"/)
  assert.match(content, /brand\.textContent = "大互动智能体"/)
  assert.match(content, /当前已在\$\{label\}页面，任务已停止；点击下方启动/)
  assert.match(content, /document\.title/)
  assert.match(backgroundSource, /replace\(\/\^@\[A-Za-z0-9_\]\{1,40\} · \/u, ""\)/)
  assert.match(content, /data-xrc-global-bar/)
  assert.match(content, /data-xrc-key-guide/)
  assert.ok(content.indexOf('class="xrc-global-bar"') < content.indexOf('class="xrc-flow-launch"'))
  assert.doesNotMatch(content, /xrc-global-paces/)
  assert.match(content, /xrc-round-pace/)
  assert.doesNotMatch(content, /xrc-speed-section/)
  assert.doesNotMatch(content, /data-xrc-flow-help/)
  assert.match(content, /已停止 · 点击启动/)
  assert.match(content, /dataset\.busy = "true"/)
  assert.match(content, /setTaskActionBusy\(/)
  assert.doesNotMatch(content, /withNavBusy\(/)
  assert.doesNotMatch(content, /data-xrc-assistant=/)
  assert.match(content, /data-xrc-library-group/)
  assert.match(content, /data-xrc-reply-tab="timeline"/)
  assert.match(content, /data-xrc-reply-tab="notifications"/)
  assert.match(content, /data-xrc-like-tab="posts"/)
  assert.match(content, /data-xrc-like-tab="replies"/)
  assert.match(content, /data-xrc-hub-open aria-label="设置中心"/)
  assert.match(content, /data-xrc-hub hidden aria-label="设置中心"/)
  const todaySummary = content.match(/<div class="xrc-today-strip"[^>]*>([\s\S]*?)<\/section>\s*<\/div>\s*<section class="xrc-hub"/)?.[1] || ''
  const xCategories = new Set(Object.values(taxonomy.TASKS.x))
  assert.deepEqual(taxonomy.CATEGORIES.map(({ id }) => id).filter((id) => xCategories.has(id)), ['express', 'talk', 'spread', 'connect', 'create', 'close'])
  assert.match(content, /TAXONOMY\.CATEGORIES\.filter/)
  assert.match(todaySummary, /data-xrc-today-plate/)
  assert.match(todaySummary, /TASK_CATEGORIES\.map/)
  assert.match(todaySummary, /data-xrc-today-tab/)
  assert.match(todaySummary, /data-xrc-today-category/)
  assert.match(todaySummary, /TODAY_TASKS.map/)
  assert.match(todaySummary, /data-xrc-today-task-open="\$\{mode\}"/)
  assert.match(todaySummary, /title="展开任务卡 · \$\{label\}"/)
  assert.match(todaySummary, /data-xrc-today-task/)
  assert.match(content, /\[data-xrc-today-tasks\]"\)\?\.addEventListener\("click"[\s\S]{0,280}openScheduleBoard\(mode\)/)
  assert.match(content, /function focusScheduleDeskTask\(/)
  const todayCss = await readFile(new URL('content.css', extensionDir), 'utf8')
  assert.match(todayCss, /\.xrc-today-categories\s*\{[^}]*grid-template-columns: repeat\(6, minmax\(0, 1fr\)\)/)
  assert.match(todayCss, /\.xrc-today-category\.is-active/)
  assert.match(todayCss, /\.xrc-today-task\s*\{[^}]*flex: 1 0 auto;/)
  assert.match(todayCss, /\.xrc-today-task\s*\{[^}]*min-width: max-content;/)
  assert.match(todayCss, /\.xrc-today-tasks\s*\{[^}]*overflow-x: auto;/)
  assert.match(todayCss, /\.xrc-schedule-board \.xrc-schedule-item\.is-flash/)
  assert.doesNotMatch(todayCss, /xrc-today-tabs|xrc-today-strip::after[\s\S]*calc\(25%/)
  assert.ok(content.indexOf('class="xrc-today-strip"') < content.indexOf('class="xrc-hub"'))
  assert.match(content, /if \(panel\) \{\s*renderTodaySummary\(panel\)/)
  const quickActions = content.match(/<div class="xrc-quick-actions"[^>]*>([\s\S]*?)<\/div>/)?.[1] || ''
  const header = content.match(/<div class="xrc-header">([\s\S]*?)<span class="xrc-mini-progress"/)?.[1] || ''
  assert.ok(header.includes('class="xrc-quick-actions"'))
  assert.ok(header.indexOf('class="xrc-quick-actions"') < header.indexOf('data-xrc-hub-open'))
  for (const action of ['data-xrc-docs-open', 'data-xrc-collapse', 'class="xrc-close"', 'data-xrc-header-reset', 'data-xrc-hub-open']) {
    assert.ok(quickActions.includes(action), `${action} should remain visible outside the menu`)
  }
  const headerOrder = ['data-xrc-docs-open', 'data-xrc-header-reset', 'data-xrc-hub-open', 'data-xrc-collapse', 'class="xrc-close"']
  headerOrder.reduce((previous, action) => {
    const index = quickActions.indexOf(action)
    assert.ok(index > previous, `${action} should follow the previous header control`)
    return index
  }, -1)
  assert.doesNotMatch(quickActions, /data-xrc-report-open|xrc-today-report/)
  assert.match(todaySummary, /今日大互动[\s\S]*class="xrc-today-report"[^>]*data-xrc-report-open[\s\S]*class="xrc-today-categories"/)
  assert.match(quickActions, /data-xrc-header-reset[\s\S]*<svg/)
  assert.match(quickActions, /aria-label="停止插件"/)
  assert.match(content, /停止插件？/)
  assert.match(content, /function expandCollapsedPanel/)
  assert.match(todayCss, /\[data-view="collapsed"\][\s\S]*width: 40px/)
  assert.match(todayCss, /\[data-view="collapsed"\] \.xrc-header-actions[\s\S]*display: none/)
  assert.doesNotMatch(content, /data-xrc-report-page|data-xrc-monitor-current|data-xrc-limit-entries|如何处理异常|限制观察/)
  assert.match(content, /class="xrc-board-data" aria-label="数据统计"/)
  assert.match(content, /data-xrc-report-open>打开看板/)
  assert.match(content, /aria-label="看板：排班与数据。二十项任务由后台排班，共用一个执行页签"/)
  assert.match(content, /<small>BOARD<\/small>\s*<strong>看板<\/strong>/)
  assert.doesNotMatch(content, /功能导航/)
  assert.doesNotMatch(content, /当前助手/)
  assert.match(content, /通知回复/)
  assert.match(content, /关注管理/)
  assert.match(content, /定时发帖/)
  assert.match(content, /data-xrc-post-pace/)
  assert.match(content, /selectPosterPace/)
  assert.match(posterSource, /scheduleNextNormalPostAt\(Date\.now\(\), Math\.random, state\.schedulePace, \{\s*queueRemaining: state\.publishQueue\.length/)
  assert.match(content, /data-xrc-like-pace-label/)
  assert.match(content, /paintLikeProgress/)
  assert.match(content, /loopApi\.randomCycleDelayMs\(Math\.random, state\.schedulePace(?:, state\.boundaryLevel)?\)/)
  assert.match(content, /边界测试本轮稳定，升到第/)
  assert.match(content, /边界测试在 .* 条后发现限制，降到第/)
  assert.match(content, /data-xrc-boundary-info aria-label="异常监控"/)
  assert.match(content, /querySelector\("\[data-xrc-boundary-info\]"\)\?\.addEventListener\("click"/)
  assert.match(content, /data-xrc-boundary-info[\s\S]*?data-xrc-monitor-open/)
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  assert.match(css, /xrc-round-pace \.xrc-pace-options button[\s\S]*?border-radius: 50%/)
  assert.match(css, /\.xrc-inline-start\[data-busy="true"\]::before/)
  assert.match(css, /\.xrc-flow-start\[data-busy="true"\] \[data-xrc-flow-label\]::before/)
  assert.match(css, /data-assistant-mode="likes-posts"[\s\S]*--xrc-workspace: #e14276/)
  assert.match(css, /\.xrc-inline-start \{[\s\S]*background: linear-gradient\(135deg, var\(--xrc-workspace\)/)
  assert.match(css, /\.xrc-flow-end,[\s\S]*\.xrc-flow-end\.xrc-start \{[\s\S]*flex-direction: column/)
  assert.match(css, /\.xrc-pace-table-brief \.xrc-pace-table-row \{[\s\S]*grid-template-columns: 28px minmax\(0, 1fr\)/)
  assert.match(css, /data-xrc-dock="sidebar"\]:not\(\[data-view="collapsed"\]\)[\s\S]*width: 100%/)
  assert.match(content, /xrc-pace-table-brief/)
  assert.match(content, /<b data-xrc-pace-name>\$\{name\}<\/b><small>/)
  assert.match(css, /\.xrc-flow-start\[data-flow="paused"\],[\s\S]*\.xrc-flow-start\[data-flow="stopped"\]/)
  assert.doesNotMatch(content, /NOTIFICATION_CYCLE_DELAY_MS/)
  assert.match(content, /RECONNECT_INITIAL_MS = 2000/)
  assert.match(content, /RECONNECT_MAX_MS = 30000/)
  assert.match(content, /window\.addEventListener\("online"/)
  assert.match(content, /fetch\(`\$\{window\.location\.origin\}\/robots\.txt/)
  assert.match(content, /if \(result === "transient-error"\) \{[\s\S]*?skipTransientReply\(next\)/)
  assert.match(content, /if \(draft && !isManagedDraft\(draft\) && !forceClear && !automationOwnsReplyDraft\(\)\) return false/)
  assert.match(content, /回复框有残留内容，正在强制清空/)
  assert.match(content, /重新载入页面以清除残留回复框/)
  assert.match(content, /finishCycleAndScheduleNext/)
  assert.match(content, /reconnectAndResume/)
  assert.doesNotMatch(content, /data-xrc-stable-runtime/)
  assert.match(content, /xrc-runtime-task-state/)
  assert.match(content, /cycleCount/)
  assert.match(content, /nextCycleAt/)
  assert.match(content, /xrc-task-open/)
  assert.match(content, /xrc-task-register/)
  assert.match(content, /notificationConversation = await conversationOrFallback\(next, noteText \|\| " "\)/)
  assert.match(content, /allowsNotificationDialogue\(notificationConversation, currentAccountHandle\(\)\)/)
  assert.match(content, /XrcNotificationContext\?\.allowsContinuedDialogue/)
  assert.doesNotMatch(content, /rootPost\?\.authorHandle \|\| conversation\.ownPost\.authorHandle/)
  assert.match(content, /ownThread: false/)
  assert.match(content, /rootSettled: false/)
  assert.match(content, /ownPost: null,\s*reply: \{ id: tweet\.id, authorHandle: tweet\.authorHandle, text: replyText \}/)
  assert.match(content, /requestedLaunch/)
  assert.match(content, /二十项任务由后台排班，共用一个执行页签/)
  assert.match(content, /设置中心/)
  assert.match(content, /xrc-hub/)
  assert.match(content, /data-xrc-target-follow-handles/)
  assert.doesNotMatch(content, /class="xrc-phrase-row"/)
  assert.match(content, /class="xrc-status xrc-reply-status"/)
  assert.doesNotMatch(content, /data-xrc-reply-start-now/)
  assert.doesNotMatch(content, /data-xrc-post-start-now/)
  assert.match(content, /function canStartReplyNow\(now = Date\.now\(\)\)/)
  assert.match(content, /if \(state\.running && currentTaskKey\(\) === requestedMode && canStartReplyNow\(\)\) startReplyNow\(\)/)
  assert.doesNotMatch(content.match(/function canStartReplyNow\([\s\S]*?\n  \}/)?.[0] || '', /riskRoundAdvancing/)
  assert.match(content, /wakeScheduledWait\?\.\(\)/)
  assert.doesNotMatch(content, /当前 AI 回复/)
  assert.doesNotMatch(content, /读取原帖后自动生成/)
  assert.match(content, /NOTIFICATION_HISTORY_KEY = "xrcNotificationProcessedIds"/)
  assert.doesNotMatch(content, /最近 2 小时/)
  assert.match(content, /state\.assistantMode !== "notifications"/)
  assert.match(content, /persistNotificationProcessed\(next\.id\)/)
  assert.doesNotMatch(content, /document\.hidden|visibilitychange|waitForForeground/)
  assert.doesNotMatch(mutualSource, /document\.hidden|visibilitychange|waitForForeground/)
  assert.match(content, /isNotificationReplyText/)
  assert.doesNotMatch(content, /likeNotificationReply|notificationLikeOnly|likedOnlyIds|先把剩下的赞点完/)
  assert.match(content, /data-xrc-mutual-action="unfollow"/)
  assert.match(content, /data-xrc-mutual-action="followBack"/)
  assert.match(content, /data-xrc-mutual-action="targetFollow"/)
  assert.doesNotMatch(content, /一次关注 15 人，X 会提示超过限制/)
  assert.match(content, /关注 \$\{profile\.count\} 人后结束/)
  assert.match(content, /data-xrc-mutual-tab="unfollow"/)
  assert.match(content, /data-xrc-mutual-tab="followBack"/)
  assert.match(content, /data-xrc-mutual-tab="targetFollow"/)
  assert.doesNotMatch(content, /关注候选暂时停用|该功能暂时停用/)
  assert.match(content, /xrc-task-pending-remember/)
  assert.match(content, /isPosterMode\(\) && await postApi\?\.resumeIfPending/)
  assert.match(content, /function selectMutualMode/)
  assert.match(content, /function selectMutualMode\(mode\)\s*\{\s*return scheduleDashboardActive\(\) \? selectTaskForInspection\(mutualTaskKey\(mode\)\) : openTaskTab\(mutualTaskKey\(mode\)\)/)
  assert.match(content, /button\.title = taskTabHint\(mutualTaskKey\(button\.dataset\.xrcMutualTab\)\)/)
  assert.doesNotMatch(content, /data-xrc-timeline-past|data-xrc-desk-past-row/)
  assert.match(content, /\["预计", nextEntry\?\.status === "ready"[\s\S]{0,80}当前空档结束后接入[\s\S]{0,160}formatScheduleTime\(nextEntry\.readyAt\)/)
  assert.match(content, /function setTaskDisclosure\(row, button, expanded\)/)
  assert.match(content, /button\.textContent = expanded \? "收起" : "查看"/)
  assert.match(content, /action === "inspect"/)
  assert.doesNotMatch(content, /button\.disabled = anyTaskRunning\(\)/)
  assert.match(content, /mutualMode/)
  assert.match(content, /button\.disabled = false;\s*button\.title = taskTabHint/)
  assert.match(content, /mutualApi\.run/)
  assert.match(content, /result !== "sent-composer-open"/)
  assert.doesNotMatch(content, /data-xrc-round-track/)
  assert.doesNotMatch(content, /data-xrc-round-segment/)
  assert.doesNotMatch(content, /data-xrc-page-meta/)
  assert.doesNotMatch(content, /class="xrc-round-pace xrc-pace-row"/)
  assert.doesNotMatch(content, /class="xrc-phrase-pool"/)
  assert.doesNotMatch(content, /data-xrc-mode="template"/)
  assert.match(content, /aria-selected/)
  assert.doesNotMatch(content, /data-xrc-runtime/)
  assert.match(content, /randomReplyDelaySeconds\(Math\.random, replyCadencePace\(\), state\.assistantMode === "notifications" \? 1 : state\.boundaryLevel\)/)
  assert.match(content, /DEFAULT_ROUND_INTERVAL_SECONDS = 5/)
  assert.doesNotMatch(content, /data-xrc-pace-summary/)
  assert.doesNotMatch(content, /每轮条数/)
  assert.match(content, /data-xrc-wait/)
  assert.doesNotMatch(content, /data-xrc-post-wait/)
  assert.doesNotMatch(content, /data-xrc-reply-timeline-prompt/)
  assert.doesNotMatch(content, /data-xrc-reply-comment-prompt/)
  assert.doesNotMatch(content, /data-xrc-post-normal-prompt/)
  assert.doesNotMatch(content, /data-xrc-post-premium-prompt/)
  assert.doesNotMatch(content, /data-xrc-reply-prompt[^-]/)
  assert.doesNotMatch(content, /data-xrc-post-prompt[^-]/)
  assert.doesNotMatch(content, /data-xrc-config-save/)
  assert.match(content, /scheduleConfigSave\(panel/)
  assert.doesNotMatch(content, /<strong>当前内容<\/strong>/)
  assert.doesNotMatch(content, /data-xrc-post-preview/)
  assert.doesNotMatch(content, /REPLY_DAILY_LIMIT|xrcReplyDailyQuota|xrc-reply-quota|额度已用完/)
  assert.doesNotMatch(backgroundSource, /REPLY_DAILY_LIMIT|xrcReplyDailyQuota|xrc-reply-quota/)
  assert.doesNotMatch(content, /class="xrc-round-pace xrc-pace-row"/)
  assert.match(content, /data-xrc-collapse/)
  assert.doesNotMatch(content, /data-xrc-expand/)
  assert.match(content, /data-xrc-mini-progress/)
  assert.match(content, /data-xrc-start/)
  assert.match(content, /data-xrc-model-mode/)
  assert.match(content, /data-xrc-custom-base-url/)
  assert.match(content, /data-xrc-custom-model/)
  assert.match(content, /data-xrc-custom-api-key/)
  assert.match(content, /data-xrc-model-save/)
  assert.match(content, /returnHomeAfterModelSave/)
  assert.doesNotMatch(content, /data-xrc-key-save|data-xrc-reply-provider|saveSingleApiKey|data-xrc-config-key/)
  assert.match(content, /panelView/)
  assert.doesNotMatch(content, /本轮已回复/)
  assert.match(content, /replyMode: "ai"/)
  assert.match(content, /function validReplyMode\(\) \{\s*return "ai";/)
  assert.doesNotMatch(content, /data-xrc-mode="ai"/)
  assert.doesNotMatch(content, /data-xrc-ai-key/)
  assert.doesNotMatch(content, /data-xrc-mobileoffice-token|data-xrc-nas-|xrc-ai-mobileoffice-test/)
  assert.doesNotMatch(content, /data-xrc-secret-input[^>]{0,160}type="password"/)
  assert.match(content, /data-xrc-secret-input/)
  assert.match(content, /data-1p-ignore="true"/)
  assert.match(content, /不要填写 X 登录密码/)
  assert.match(content, /xrc-ai-generate/)
  assert.match(content, /data-xrc-model-test/)
  assert.doesNotMatch(content, /xrc-ai-test|data-xrc-ai-test/)
  assert.match(content, /自定义模型还没填完 · 点击前往模型设置/)
  assert.match(content, /openModelSettingsForKey\(panel\)/)
  assert.doesNotMatch(content, /state\.replyMode === "ai" && !state\.aiKeySaved/)
  assert.doesNotMatch(content, /AI 模式需要先通过连接测试/)
  assert.match(content, /不会发送 X 登录 Cookie/)
  assert.match(content, /tweetText/)
  assert.match(content, /pendingReply/)
  assert.match(content, /function waitRateLimit/)
  assert.match(content, /nextReplyDelaySeconds/)
  assert.match(content, /roundIntervalSeconds/)
  assert.match(content, /pacePositionLine\(shownRound, plannedRounds, state\.pageCount, roundSize, "条"\)/)
  assert.doesNotMatch(content, /本次执行/)
  assert.match(content, /function formatRuntime/)
  assert.match(content, /startedAt/)
  assert.match(content, /function centerPhraseItem/)
  assert.match(content, /list\.scrollTo\(\{ top: 0, behavior \}\)/)
  assert.doesNotMatch(content, /等待发送确认/)
  assert.match(content, /PHRASE_STORE = 7/)
  assert.match(content, /data-xrc-pace/)
  assert.match(content, /重启任务/)
  assert.match(content, /运行中不能改频率/)
  const downloadVersion = catalog.match(/objectKey: 'downloads\/x-reply-clipboard-extension-v([\d.]+)\.zip'/)?.[1]
  assert.ok(downloadVersion)
  assert.match(resourcePage, /SOURCE_VERSION = JSON\.parse\(readFileSync\(join\(process\.cwd\(\), 'tools\/x-reply-clipboard-extension\/manifest\.json'\)/)
  assert.match(resourcePage, /DOWNLOAD_VERSION = getResourceDelivery\('resource:x-reply-clipboard-extension', 'extension-zip'\)/)
  assert.match(resourcePage, /大互动智能体插件/)
  assert.match(resourcePage, /掘金侧签到/)
  assert.match(resourcePage, /互关浇友/)
  assert.match(resourcePage, /通知回复/)
  assert.match(resourcePage, /const VERSION_HISTORY = \[/)
  assert.match(resourcePage, /version: '3\.5\.0'/)
  assert.match(resourcePage, /version: '3\.6\.0'/)
  assert.match(resourcePage, /version: '3\.6\.1'/)
  assert.match(resourcePage, /version: '3\.6\.2'/)
  assert.match(resourcePage, /version: '3\.6\.3'/)
  assert.match(resourcePage, /version: '3\.6\.4'/)
  assert.match(resourcePage, /version: '3\.6\.5'/)
  assert.match(resourcePage, /version: '3\.6\.6'/)
  assert.match(resourcePage, /version: '3\.6\.7'/)
  assert.match(resourcePage, /version: '3\.6\.8'/)
  assert.match(resourcePage, /version: '3\.6\.9'/)
  assert.match(resourcePage, /version: '3\.6\.10'/)
  assert.match(resourcePage, /version: '3\.6\.11'/)
  const riskMatcher = content.match(/const AUTOMATION_WARNING_RE = ([^\n]+)/)?.[1] || ''
  const transientMatcher = content.match(/const TRANSIENT_ERROR_RE = ([^\n]+)/)?.[1] || ''
  assert.doesNotMatch(riskMatcher, /Something went wrong/)
  assert.match(transientMatcher, /Something went wrong/)
  assert.match(content, /本轮已结束，下一轮/)
  assert.doesNotMatch(content, /评论过于频繁，时间线和通知回复已停止/)
  assert.doesNotMatch(backgroundSource, /xrc-risk-stop-all/)
  assert.match(content, /停止全部任务/)
  assert.doesNotMatch(content, /data-xrc-flow-stop/)
  assert.doesNotMatch(content, /全流程停止/)
  assert.doesNotMatch(content, /xrc-schedule-stop-all/)
  assert.doesNotMatch(content, /data-xrc-desk-globals/)
  assert.doesNotMatch(content, /data-xrc-desk-globals-open/)
  assert.doesNotMatch(content, /xrc-desk-settings/)
  assert.doesNotMatch(content, /data-xrc-config-open="schedule"/)
  assert.doesNotMatch(content, /scheduleRuleRowsMarkup/)
  assert.match(content, /data-xrc-hub-open[\s\S]*?M19\.14 12\.94/)
  assert.doesNotMatch(content, /data-xrc-desk-home>排班台/)
  assert.doesNotMatch(content, /data-xrc-config-open="pace"/)
  assert.doesNotMatch(content, /跑完一次回到队尾/)
  assert.doesNotMatch(content, /data-xrc-schedule-window/)
  assert.doesNotMatch(content, /xrc-schedule-card-config-go/)
  assert.doesNotMatch(content, /data-xrc-schedule-config-open/)
  assert.match(content, /data-xrc-task-schedule-config/)
  assert.match(content, /xrc-task-section/)
  assert.match(content, /xrc-reply-body[\s\S]*?taskSectionHead\("运行"[\s\S]*?data-xrc-toggle[\s\S]*?taskScheduleConfigMarkup\("kol"/)
  assert.doesNotMatch(content, /data-xrc-task-config/)
  assert.doesNotMatch(content, /xrc-task-config-link/)
  assert.doesNotMatch(content, /xrc-schedule-card-expand/)
  assert.doesNotMatch(content, /data-xrc-schedule-expand/)
  assert.match(content, /data-xrc-config-open/)
  assert.match(content, /data-xrc-embed/)
  assert.match(content, /xrcPanelPlacement/)
  assert.match(content, /panelPlacement: "float"/)
  assert.doesNotMatch(content, /xrc-assistant-tabs/)
  assert.doesNotMatch(content, /xrc-schedule-strip/)
  assert.doesNotMatch(content, /xrc-tab-index/)
  assert.match(resourcePage, /右侧搜索框下方/)
  assert.match(content, /data-xrc-docs-open/)
  assert.match(content, /DOCS_BASE_URL = "https:\/\/x\.2aran\.com\/theory"/)
  assert.match(content, /AUTOMATION_WARNING_RE/)
  assert.match(content, /DUPLICATE_REPLY_RE/)
  assert.match(content, /if \(result === "send-unconfirmed"\)[\s\S]*?persistRepliedTarget\(next\.id\)/)
  assert.match(content, /if \(result === "duplicate-reply"\)/)
  assert.match(content, /forceDraft: true/)
  assert.match(content, /本轮提前结束/)
  assert.match(content, /applyRiskStop\(\)/)
  assert.match(content, /post-unavailable/)
  assert.match(content, /原帖已删除或当前账号看不到，已跳过/)
  assert.match(content, /trying to reply to has been deleted or is not visible/)
  assert.doesNotMatch(content, /openMutualWindows/)
  assert.match(content, /mutual-unfollow/)
  assert.match(content, /mutual-followBack/)
  assert.match(content, /mutual-targetFollow/)
  assert.match(mutualSource, /you are rate limited/)
  assert.match(mutualSource, /X 提示操作过密/)
  assert.match(content, /reconnectReason/)
  assert.match(content, /空评论框对不上当前帖子/)
  assert.doesNotMatch(content, /检测到其他评论弹窗/)
  assert.match(content, /nextRoundAt/)
  assert.doesNotMatch(backgroundSource, /xrc-risk-stop-all/)
  assert.match(resourcePage, /version: '3\.1\.2'/)
  assert.match(resourcePage, /version: '3\.1\.1'/)
  assert.match(resourcePage, /version: '3\.1\.0'/)
  assert.match(resourcePage, /version: '3\.0\.0'/)
  assert.match(resourcePage, /version: '2\.0\.0'/)
  assert.match(resourcePage, /version: '0\.2\.1'/)
  assert.match(resourcePage, /本地源码 v\{SOURCE_VERSION\} · 下载包配置 v\{DOWNLOAD_VERSION/)
  assert.match(resourcePage, /<ExtensionDownloadButton href=\{DOWNLOAD_URL\} version=\{DOWNLOAD_VERSION\}/)
  assert.match(downloadButton, /获取邀请码并下载 v\$\{version\}/)
  assert.match(downloadButton, /ZIP 会内置回执密钥/)
  assert.match(downloadButton, /INVITE_BOUND/)
  assert.match(downloadButton, /已激活为设备码/)
  assert.match(downloadButton, /INVALID_PASSWORD/)
  assert.match(downloadButton, /method: 'POST'/)
  assert.match(downloadButton, /qrcode-wechat\.jpg/)
  assert.match(downloadButton, /response\.blob\(\)/)
  assert.doesNotMatch(resourcePage, /\/resources\/x-clipboard-phrase/)
  assert.match(registry, /slug: 'x-reply-clipboard-extension', title: '大互动智能体'/)
  assert.match(registry, /'评论管理'/)
  assert.match(toolItems, /id: 'x-reply-clipboard',[\s\S]*title: '大互动智能体'/)
  assert.doesNotMatch(toolItems, /id: 'x-mutual-cleaner'/)
  assert.doesNotMatch(toolItems, /id: 'x-clipboard-phrase'/)
  assert.doesNotMatch(catalog, /x-clipboard-phrase/)
  assert.match(toolItems, /role: '本地智能体 · X 排班与掘金、小红书日更维护'/)
})

test('documentation center opens the 2aran.com docs route with section hashes', async () => {
  const content = await readFile(new URL('content.js', extensionDir), 'utf8')
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  const docsPage = await readFile(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx', extensionDir), 'utf8') + await readFile(new URL('../../lib/interaction/interactionBook.mjs', extensionDir), 'utf8')
  const resourcePage = await readFile(new URL('../../app/(site)/resources/x-reply-clipboard-extension/page.jsx', extensionDir), 'utf8')
  assert.doesNotMatch(content, /data-xrc-flow-docs[^>]*>打开站点文档 · 全流程说明/)
  assert.match(content, /DOCS_BASE_URL = "https:\/\/x\.2aran\.com\/theory"/)
  assert.match(content, /window\.open\(`\$\{DOCS_BASE_URL\}\$\{hash\}`, "_blank", "noopener,noreferrer"\)/)
  assert.match(content, /"xrc-docs-flow": "flow"/)
  assert.match(content, /"xrc-docs-risk": "risk"/)
  assert.match(content, /"xrc-docs-mutual-rules": "mutual-rules"/)
  assert.match(content, /data-xrc-docs-target="xrc-docs-risk"/)
  assert.match(content, /"mutual-unfollow": \["xrc-docs-mutual-unfollow"/)
  assert.doesNotMatch(content, /data-xrc-docs hidden/)
  assert.doesNotMatch(content, /data-xrc-docs-close/)
  assert.match(resourcePage, /href="https:\/\/x\.2aran\.com\/theory#quick-start"/)
  assert.match(docsPage, /id="flow"/)
  assert.match(docsPage, /按动态优先级选一项执行/)
  assert.match(docsPage, /TaskShelf/)
  assert.doesNotMatch(docsPage, /下载派生清单|deriveTaskBundle|派生清单/)
  assert.match(docsPage, /id="states"/)
  assert.match(docsPage, /id="risk"/)
  assert.match(docsPage, /id="tasks"/)
  assert.match(docsPage, /id="agent-comments"/)
  assert.match(docsPage, /id="likes"/)
  assert.match(docsPage, /id="mutual-rules"/)
  assert.match(docsPage, /id="poster"/)
  assert.match(docsPage, /id="agent-frequency"/)
  assert.match(docsPage, /title="排班排序"/)
  assert.match(docsPage, /title="频率与设置"/)
  assert.match(docsPage, /同一个浏览器配置文件里，X、掘金、小红书和 CSDN 共用一个任务池/)
  assert.match(docsPage, /Harness 只从本轮候选中选择一个序号/)
  assert.doesNotMatch(docsPage, /各平台只排自己的任务队列/)
  assert.match(docsPage, /id="platform-frequency"/)
  assert.doesNotMatch(docsPage, /排班排序（X）|频率与设置（X）/)
  assert.match(docsPage, /id="rules"/)
  assert.match(docsPage, /id="maintenance"/)
  assert.match(docsPage, /id="releases"/)
  assert.match(docsPage, /id="version-path"/)
  assert.match(docsPage, /来时路 · v0 → v5/)
  assert.match(docsPage, /id: 'era-v5'/)
  assert.match(docsPage, /VERSION_ERAS/)
  assert.match(docsPage, /id: 'era-v0'/)
  assert.match(docsPage, /title: '原型闭环'/)
  assert.match(docsPage, /id: 'era-v4'/)
  assert.match(docsPage, /title: '单页签排班'/)
  assert.match(docsPage, /flex flex-col gap-3 md:flex-row md:items-start/)
  assert.match(docsPage, /原型闭环/)
  assert.match(docsPage, /正式面板/)
  assert.match(docsPage, /AI 回复/)
  assert.match(docsPage, /从 v3 升级到 v4/)
  assert.match(docsPage, /多页签并行/)
  assert.match(docsPage, /单页签串行/)
  assert.match(docsPage, /不再为无关等待干耗时间/)
  assert.match(docsPage, /id="v3-to-v4"/)
  assert.match(docsPage, /TaskWindowPlan/)
  assert.doesNotMatch(docsPage, /TaskSchedulePrototype/)
  const windowPlan = await readFile(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/TaskWindowPlan.jsx', extensionDir), 'utf8')
  assert.match(windowPlan, /PANEL_SHOT_VERSIONS/)
  assert.match(windowPlan, /panel-v4\.15\.60-schedule\.webp/)
  assert.match(windowPlan, /panel-v4\.15\.60-task\.webp/)
  assert.match(windowPlan, /panel-v4\.3\.24-schedule\.webp/)
  assert.match(windowPlan, /panel-v4\.3\.24-task\.webp/)
  assert.match(windowPlan, /真实面板/)
  assert.match(windowPlan, /面板长什么样/)
  assert.match(windowPlan, /aria-label="面板截图版本"/)
  assert.match(windowPlan, /按版本号归档/)
  assert.doesNotMatch(windowPlan, /随发版替换实拍/)
  assert.doesNotMatch(windowPlan, /账号 A/)
  assert.match(docsPage, /评论、点赞、关注、发帖、写文章、转发站长帖、分发社群帖和清理/)
  assert.match(docsPage, /id="reply-kol"/)
  assert.match(docsPage, /id="reply-kol"[\s\S]*评论大V/)
  assert.match(docsPage, /优先评论当天的帖子/)
  assert.match(docsPage, /任务只对当前登录账号自己的原帖继续接话/)
  assert.match(docsPage, /不去别人帖子的评论区反复对话/)
  assert.match(docsPage, /换账号后按新账号重新判断/)
  assert.match(docsPage, /短、友好、自然/)
  assert.match(docsPage, /回退排班优先执行「评论回复」/)
  assert.match(docsPage, /PromptVoteLedger/)
  assert.match(docsPage, /卡片左侧勾选是否参与自动排班/)
  assert.match(docsPage, /点「收起」折叠/)
  assert.match(docsPage, /右侧「查看」在卡片内展开/)
  assert.match(docsPage, /点「查看规则」在新标签页定位到这项任务的规则/)
  assert.doesNotMatch(docsPage, /右上角「配置」/)
  assert.doesNotMatch(docsPage, /「进入」/)
  assert.doesNotMatch(docsPage, /展开配置|卡片展开区/)
  assert.match(docsPage, /当前任务 \/ 下一任务/)
  assert.match(docsPage, /完成本次全部轮次后才让出共享执行页签|完成本次全部轮次后让出共享页签/)
  assert.match(docsPage, /运行中[\s\S]*等待中[\s\S]*需处理[\s\S]*已停止/)
  assert.match(docsPage, /绿边表示运行，黄边表示等待，红边表示已停止或需处理/)
  assert.match(docsPage, /左侧「已排班」列出已加入的任务[\s\S]*右侧「未排班」按表态、对话、传播、连接、创作、收束分组/)
  assert.match(docsPage, /首页 04「执行报警」只显示最近一条摘要[\s\S]*按系统超限、重试耗尽、发送失败、结果未确认、记录失败归类/)
  assert.match(docsPage, /顶部圆点与整框状态边同色/)
  assert.match(docsPage, /红 &gt; 黄 &gt; 绿 &gt; 灰/)
  assert.match(docsPage, /id="multi-platform-strategy"[\s\S]*面板共用与平台差异/)
  assert.doesNotMatch(docsPage, /台底全局区/)
  assert.doesNotMatch(docsPage, /停止全部/)
  assert.match(docsPage, /SINGLE_BUTTON_ROWS[\s\S]*正在停止', '等待中 · 请稍候'/)
  assert.match(docsPage, /FLOW_BUTTON_ROWS[\s\S]*启动排班/)
  assert.match(docsPage, /有任务在跑', '状态点', '右上角「暂停全部」'/)
  assert.match(docsPage, /在排队等下一项', '状态点', '右上角「暂停全部」'/)
  assert.match(docsPage, /右上角「暂停全部」/)
  assert.match(content, /data-xrc-schedule-toggle data-mode="pause">暂停全部/)
  assert.match(docsPage, /只关页签不会关掉后台排班|只关执行页签不会关掉后台排班/)
  assert.match(docsPage, /右上角在「暂停全部」和「开始」之间切换/)
  assert.match(docsPage, /排班启动与状态[\s\S]*四类状态/)
  assert.match(docsPage, /一次回关 15 人，X 会提示超过限制[\s\S]*排班间隔和关注候选一样/)
  assert.match(docsPage, /从旧版多窗口扩展切到当前本地源码/)
  assert.match(docsPage, /共用同一套评论限制冷却[\s\S]*第一次等待 1 小时，再次受限等待 2 小时，第三次 4 小时，第四次及以后 8 小时/)
  assert.match(docsPage, /其中一个撞到限制，三项一起等待[\s\S]*后台保存截止时间并立即让出执行位[\s\S]*有一条评论成功就清除连续受限计数/)
  assert.match(docsPage, /回关和关注候选看到速度限制，或页面已经写出超过限制、本次结束时，这次任务结束，两项一起进入 30 分钟共享冷却/)
  assert.match(docsPage, /回退到本地规则时，已到期的「评论回复」优先执行/)
  assert.match(docsPage, /每等待 30 分钟加 1 分，最多加 8 分/)
  assert.match(docsPage, /发布互关帖默认参与每个 X 账号排班/)
  assert.doesNotMatch(docsPage, /比较有效分/)
  assert.match(docsPage, /回关粉丝只处理昵称或简介含汉字的账号/)
  assert.match(docsPage, /评论首页默认采用这组边界测试/)
  assert.match(docsPage, /评论大V · 每个账号/)
  assert.match(docsPage, /id="daily-volume"/)
  assert.match(docsPage, /短友好多表情；普通账号只在自己原帖下继续来回；大互动智能体池内账号在别人原帖下最多 10 轮/)
  assert.match(docsPage, /900 到 1100/)
  assert.match(docsPage, /20 到 30/)
  assert.match(docsPage, /10 到 20/)
  assert.doesNotMatch(docsPage, /插件不设每日回复总量/)
  assert.match(docsPage, /每日报告随心跳自动同步当日统计/)
  assert.doesNotMatch(docsPage, /同步历史/)
  assert.match(docsPage, /频率与设置/)
  assert.match(docsPage, /PostWaveTimeline/)
  assert.match(docsPage, /id="poster-wave"/)
  assert.match(docsPage, /发帖波浪时间线/)
  assert.match(docsPage, /id: 'agent-comments', label: '评论管理', depth: 2/)
  assert.match(docsPage, /id="reply-timeline"/)
  assert.match(docsPage, /id="reply-timeline"[\s\S]*一次任务会按所选速度档位生成多轮计划/)
  assert.match(docsPage, /每轮各有回复条数目标/)
  assert.match(docsPage, /正常情况下完成本次全部轮次后才让出共享执行页签/)
  assert.match(docsPage, /id: 'poster', label: '发帖', depth: 2/)
  assert.match(docsPage, /id: 'clean', label: '清理', depth: 2/)
  assert.ok(docsPage.indexOf("id: 'poster'") < docsPage.indexOf("id: 'community-share'"))
  assert.ok(docsPage.indexOf("id: 'community-share'") < docsPage.indexOf("id: 'clean'"))
  assert.match(docsPage, /id: 'tasks', label: '第八章 各平台任务规则'/)
  assert.ok(docsPage.indexOf("id: 'x-tasks'") < docsPage.indexOf("id: 'task-shelf'"))
  for (const id of ['juejin-tasks', 'xhs-tasks', 'csdn-tasks']) assert.match(docsPage, new RegExp(`id="${id}"`))
  assert.match(docsPage, /id="platform-overview"/)
  assert.match(docsPage, /id: 'practice-start', heading: '入门与运行'/)
  assert.match(docsPage, /id: 'production', heading: '内容生产线'/)
  assert.match(docsPage, /heading: '附录 · 版本与原始记录'/)
  assert.match(docsPage, /id="poster-wave"/)
  const docsToc = await readFile(new URL('../../app/(site)/resources/big-interaction-whitepaper/ChapterNav.jsx', extensionDir), 'utf8')
  assert.match(docsToc, /BOOK_GROUPS/)
  const bookToc = await readFile(new URL('../../app/(site)/components/book-reader/BookToc.jsx', extensionDir), 'utf8')
  assert.match(bookToc, /onWheel=\{holdManualScroll\}/)
  assert.match(bookToc, /Date\.now\(\) >= manualUntil\.current/)
  assert.doesNotMatch(bookToc, /list\.scrollTop = 0/)
  assert.match(docsPage, /平台边界与官方来源/)
  assert.match(docsPage, /不代表 X 认可的安全阈值/)
  assert.match(docsPage, /https:\/\/help\.x\.com\/en\/rules-and-policies\/x-automation/)
  assert.match(docsPage, /loadXExtensionReleaseWeeks/)
  assert.match(docsPage, /周总结/)
  assert.match(docsPage, /第 1 周从 README 里第一条带日期的版本所在周开始/)
  assert.match(docsPage, /id="poster-wave"/)
  const waveTimeline = await readFile(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/PostWaveTimeline.jsx', extensionDir), 'utf8')
  assert.match(waveTimeline, /普通发帖 · 一天波浪时间线/)
  assert.match(waveTimeline, /07:00–10:00/)
  assert.match(waveTimeline, /12:30–13:30/)
  assert.match(waveTimeline, /18:00–22:00/)
  assert.match(waveTimeline, /发布文字图片帖默认档位/)
  assert.match(content, /currentTaskDetail|currentTaskWaitUntil/)
  assert.match(backgroundSource, /setCommandHandler|executeRemoteCommand|flow-start/)
  assert.match(backgroundSource, /ext-update/)
  assert.match(backgroundSource, /applyLocalDevUpdate/)
})

test('each subtask info link targets its own revealed documentation section', async () => {
  const content = await readFile(new URL('content.js', extensionDir), 'utf8')
  const docsPage = await readFile(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx', import.meta.url), 'utf8')
  const hashNavigation = await readFile(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/DocsHashNavigation.jsx', import.meta.url), 'utf8')
  const targets = ['reply-timeline', 'reply-notifications', 'likes-posts', 'likes-replies', 'mutual-unfollow', 'mutual-followback', 'poster', 'poster-normal', 'poster-wave', 'poster-premium', 'poster-x']
  for (const target of targets) {
    assert.match(content, new RegExp(`xrc-docs-${target}`))
    assert.match(docsPage, new RegExp(`id="${target}"`))
  }
  assert.match(content, /"likes-replies": \["xrc-docs-likes-replies", "查看点赞评论说明"\]/)
  assert.match(content, /notifications: \["xrc-docs-reply-notifications", "查看评论回复说明"\]/)
  assert.match(content, /const docs = TASK_DOCS_TARGETS\[viewKey\]/)
  assert.match(content, /button\.addEventListener\("click", \(\) => openDocs\(button\.dataset\.xrcDocsTarget\)\)/)
  assert.match(hashNavigation, /parent instanceof HTMLDetailsElement\) parent\.open = true/)
  assert.match(hashNavigation, /target\.scrollIntoView/)
})

test('today totals keep big category cards with filtered task rows and place the calendar icon beside 01', async () => {
  const content = await readFile(new URL('content.js', extensionDir), 'utf8')
  const styles = await readFile(new URL('content.css', extensionDir), 'utf8')
  assert.match(content, /class="xrc-today-report"[^>]*data-xrc-report-open[^>]*aria-label="打开看板"/)
  assert.match(content, /今日大互动[\s\S]*class="xrc-today-report"[\s\S]*class="xrc-today-categories"[\s\S]*class="xrc-today-tasks"/)
  assert.doesNotMatch(content, /class="xrc-quick-actions"[\s\S]{0,900}class="xrc-today-report"/)
  assert.doesNotMatch(content, /<strong>今日合计<\/strong>/)
  assert.doesNotMatch(content, /class="xrc-today-tabs"|plateHead\("02", "任务详情数据"\)/)
  assert.doesNotMatch(content, /data-xrc-expand/)
  assert.match(content, /TODAY_TASKS\.map/)
  assert.match(content, /function syncHomeTodayTabs\(/)
  assert.match(content, /data-xrc-today-tab="\$\{category\.id\}"/)
  assert.match(content, /class="xrc-today-category/)
  assert.match(content, /homeTodayCategory = "talk"/)
  assert.match(content, /strip\.removeAttribute\("title"\)/)
  assert.match(styles, /\.xrc-today-plate \.xrc-today-report \{/)
  assert.match(styles, /\.xrc-today-category\.is-active/)
  assert.match(styles, /\.xrc-today-categories\s*\{[^}]*grid-template-columns: repeat\(6/)
  assert.match(styles, /\.xrc-today-detail/)
  assert.match(content, /querySelectorAll\("\[data-xrc-report-open\]"\)/)
})

test('background worker keeps AI replies short and goes through one model call', async () => {
  const backgroundText = await readFile(new URL('background.js', extensionDir), 'utf8')
  const background = require('../../tools/x-reply-clipboard-extension/background.js')

  assert.equal(background.DEEPSEEK_MODEL, undefined)
  assert.equal(background.REQUEST_TIMEOUT_MS, 20000)
  assert.equal(background.validTaskMode('poster'), 'poster')
  assert.equal(background.validTaskMode('likes'), 'likes-posts')
  assert.equal(background.validTaskMode('likes-replies'), 'likes-replies')
  assert.equal(background.validTaskMode('mutual'), 'mutual-unfollow')
  assert.equal(background.validTaskMode('mutual-followBack'), 'mutual-followBack')
  assert.equal(background.validTaskMode('reply-dm'), 'reply-dm')
  assert.equal(background.validTaskMode('unknown'), 'timeline')
  const replyDmRule = background.defaultTaskRules()['reply-dm']
  assert.equal(replyDmRule.enabled, false)
  assert.equal(replyDmRule.priority, 8)
  assert.equal(replyDmRule.minGapMs, 10 * 60 * 1000)
  assert.equal(background.taskTabUrl('notifications', 'https://x.com/home'), 'https://x.com/notifications?xrcAssistant=notifications')
  assert.equal(background.taskTabUrl('reply-dm', 'https://x.com/home', { start: true }), 'https://x.com/i/chat?xrcAssistant=reply-dm&xrcStart=1')
  assert.equal(background.taskTabUrl('likes-posts', 'https://x.com/notifications'), 'https://x.com/home?xrcAssistant=likes-posts')
  assert.equal(background.taskTabUrl('likes-replies', 'https://x.com/notifications'), 'https://x.com/home?xrcAssistant=likes-replies')
  assert.match(backgroundText, /const FLOW_TASKS = \[[^\]]+\];/)
  assert.match(backgroundText.match(/const FLOW_TASKS = \[[^\]]+\];/)?.[0] || '', /"likes-posts", "likes-replies"/)
  assert.equal(background.taskTabUrl('mutual-unfollow', 'https://x.com/home'), 'https://x.com/home?xrcAssistant=mutual-unfollow')
  assert.equal(background.taskTabUrl('poster', 'https://twitter.com/home'), 'https://twitter.com/home?xrcAssistant=poster')
  assert.equal(background.taskTabUrl('poster', 'https://x.com/home', { start: true }), 'https://x.com/home?xrcAssistant=poster&xrcStart=1')
  const repostSearch = 'https://x.com/search?q=from%3Atarsixseveneig1%20since%3A2026-09-01%20until%3A2026-10-01%20filter%3Anativereposts&src=typed_query&f=live&xrcAssistant=prune-posts&xrcStart=1'
  const resumedRepostSearch = background.taskTabUrl('prune-posts', repostSearch, { start: true, accountHandle: 'tarsixseveneig1', currentUrl: repostSearch, pruneSearchStart: true })
  assert.match(new URL(resumedRepostSearch).searchParams.get('q'), /filter:nativereposts/)
  assert.equal(background.taskPageUrl('poster', 'https://x.com/wangchangfu88', { start: true }), 'https://x.com/home')
  assert.equal(background.taskPageUrl('notifications', 'https://x.com/home'), 'https://x.com/notifications')
  assert.equal(background.taskPageUrl('mutual-unfollow', 'https://x.com/home', { start: true, accountHandle: 'Tuaran' }), 'https://x.com/Tuaran/following')
  assert.equal(background.taskTabUrl('mutual-targetFollow', 'https://twitter.com/home'), 'https://twitter.com/home?xrcAssistant=mutual-targetFollow')
  assert.match(background.taskTabUrl('mutual-targetFollow', 'https://twitter.com/home', { targetFollowHandles: ['board_a', 'board_b'] }), /^https:\/\/twitter.com\/board_[ab]\/followers\?xrcAssistant=mutual-targetFollow$/)
  assert.equal(background.taskTabUrl('timeline', 'https://x.com/home', { start: true }), 'https://x.com/home?xrcAssistant=timeline&xrcStart=1')
  assert.equal(background.taskTabUrl('mutual-unfollow', 'https://x.com/home', { start: true, accountHandle: '@Tuaran' }), 'https://x.com/Tuaran/following?xrcAssistant=mutual-unfollow&xrcStart=1')
  assert.equal(background.taskTabUrl('mutual-followBack', 'https://x.com/home', { start: true, accountHandle: 'Tuaran' }), 'https://x.com/Tuaran/followers?xrcAssistant=mutual-followBack&xrcStart=1')
  assert.equal(background.taskTabUrl('mutual-unfollow', 'https://x.com/home', { accountHandle: 'Tuaran' }), 'https://x.com/Tuaran/following?xrcAssistant=mutual-unfollow')
  assert.doesNotMatch(background.taskTabUrl('poster', 'https://x.com/home'), /xrcStart=1/)
  assert.equal(background.taskTabUrl('mutual-targetFollow', 'https://x.com/home', { start: true }), 'https://x.com/home?xrcAssistant=mutual-targetFollow&xrcStart=1')
  assert.match(background.taskTabUrl('mutual-targetFollow', 'https://x.com/home', { start: true, targetFollowHandles: ['board_c'] }), /^https:\/\/x\.com\/board_c\/followers\?xrcAssistant=mutual-targetFollow&xrcStart=1$/)
  assert.match(backgroundText, /xrc-flow-start/)
  assert.match(backgroundText, /xrc-flow-pause/)
  assert.match(backgroundText, /phase: "starting"/)
  assert.match(backgroundText, /phase: "stopped"/)
  assert.match(background.REPLY_SYSTEM_PROMPT, /短到几个字也可以/)
  assert.equal(background.cleanReply('回复：“这个角度很有意思\n值得继续观察👀”'), '这个角度很有意思 值得继续观察👀')
  assert.match(background.POST_SYSTEM_PROMPT, /不要固定开头钩子/)
  assert.match(background.POST_SYSTEM_PROMPT, /不写币、代币、合约/)
  assert.doesNotMatch(background.POST_SYSTEM_PROMPT, /\$代币/)
  assert.equal(background.cleanPost('推文：第一行\n第二行\n\n第三行'), '第一行\n\n第二行\n\n第三行')
  assert.equal(background.cleanPost('听说东北以前一家子睡一个炕。\n$KAITO'), '听说东北以前一家子睡一个炕。')
  assert.match(background.POST_PREMIUM_PROMPT, /1～3 段/)
  assert.match(backgroundText, /https:\/\/2aran\.com\/api\/community-actions\/model-chat/)
  assert.doesNotMatch(backgroundText, /api\.deepseek\.com|api\.b\.ai|127\.0\.0\.1:8765/)
  assert.match(backgroundText, /delete payload\.thinking/)
  assert.match(backgroundText, /max_tokens: grokReply \? 160 : 96/)
  assert.match(backgroundText, /已被 X 判定为重复/)
  assert.match(backgroundText, /xrc-ai-post-generate/)
  assert.match(backgroundText, /xrc-ai-news-rewrite/)
  assert.doesNotMatch(backgroundText, /xrc-ai-source-rewrite/)
  assert.match(backgroundText, /max_tokens: 160/)
  assert.match(backgroundText, /这次用一两句白话带到 AI 或 Web3/)
  assert.doesNotMatch(backgroundText, /xrc-ai-test|连通测试|test = false/)
  assert.match(backgroundText, /chrome\.storage\.local/)
  assert.match(backgroundText, /settings\.replyPrompt/)
  assert.match(backgroundText, /settings\.postPrompt/)
  assert.match(backgroundText, /replyTimelinePrompt/)
  assert.match(backgroundText, /postPremiumPrompt/)
  assert.match(backgroundText, /resolvePromptBundle/)
})

test('task windows are created once and reused without backgrounding another task', async () => {
  const background = require('../../tools/x-reply-clipboard-extension/background.js')
  let savedTabs = {}
  const sessionData = {}
  let created = 0
  const createdUrls = []
  const focusedTabs = []
  const tabUpdates = []
  const focusedWindows = []
  const movedTabs = []
  let notificationsUrl = 'https://x.com/notifications'
  let runtimeTasks = {}
  global.chrome = {
    storage: {
      session: {
        async get(key) {
          if (key === 'xrcTaskTabs') return { [key]: savedTabs }
          return { [key]: sessionData[key] }
        },
        async set(value) {
          if (Object.prototype.hasOwnProperty.call(value, 'xrcTaskTabs')) savedTabs = value.xrcTaskTabs
          Object.assign(sessionData, value)
        },
      },
      local: {
        async get(key) { return key === 'xrcPluginRuntime' ? { [key]: { tasks: runtimeTasks } } : {} },
        async set() {},
      },
    },
    tabs: {
      async get(tabId) {
        if (tabId === 77) return { id: 77, windowId: 9, url: notificationsUrl }
        if (tabId === 11) return { id: 11, windowId: 5, url: 'https://x.com/home' }
        if (tabId === 22) return { id: 22, windowId: 5, url: 'https://x.com/notifications' }
        throw new Error('missing tab')
      },
      async query() { return [{ id: 11, windowId: 5, url: 'https://x.com/home', title: '评论首页 · Home / X' }] },
      async update(tabId, options) { focusedTabs.push(tabId); tabUpdates.push(options) },
    },
    windows: {
      async create(options) {
        created += 1
        if (options.tabId) {
          movedTabs.push(options.tabId)
          return { id: 30, tabs: [{ id: options.tabId }] }
        }
        createdUrls.push(options.url)
        return { id: 10, tabs: [{ id: 77, windowId: 10, url: options.url }] }
      },
      async update(windowId) { focusedWindows.push(windowId) },
    },
  }
  try {
    const first = await background.focusTaskTab('notifications', { tab: { url: 'https://x.com/home' } })
    const second = await background.focusTaskTab('notifications', { tab: { url: 'https://x.com/home' } })
    assert.equal(first.reused, false)
    assert.equal(first.tabId, 77)
    assert.equal(second.reused, true)
    assert.equal(created, 1)
    assert.deepEqual(createdUrls, ['about:blank'])
    assert.deepEqual(focusedTabs, [77, 77])
    assert.deepEqual(focusedWindows, [9])
    assert.equal(savedTabs.notifications, 77)
    assert.deepEqual(tabUpdates[0], { url: 'https://x.com/notifications?xrcAssistant=notifications' })
    assert.deepEqual(tabUpdates[1], { active: true })
    assert.equal(sessionData['xrcPendingTab:77'].mode, 'notifications')

    const restarted = await background.focusTaskTab('notifications', { tab: { url: 'https://x.com/home' } }, { start: true })
    assert.equal(restarted.reused, true)
    assert.equal(tabUpdates.at(-1).url, 'https://x.com/notifications?xrcAssistant=notifications&xrcStart=1')
    assert.equal(sessionData['xrcPendingTab:77'].start, true)

    runtimeTasks = { notifications: { tabId: 77, phase: 'running', startedAt: Date.now() } }
    notificationsUrl = 'https://x.com/someone/status/123'
    await background.focusTaskTab('notifications', { tab: { url: 'https://x.com/home' } })
    assert.deepEqual(tabUpdates.at(-1), { active: true })
    runtimeTasks = {}

    savedTabs = {}
    const recovered = await background.focusTaskTab('timeline', { tab: { url: 'https://x.com/home' } }, { start: true })
    assert.equal(recovered.reused, true)
    assert.equal(recovered.tabId, 11)
    assert.equal(savedTabs.timeline, 11)
    assert.equal(created, 1)

    savedTabs = { timeline: 11, notifications: 22 }
    const moved = await background.focusTaskTab('notifications', { tab: { url: 'https://x.com/home' } })
    assert.equal(moved.reused, true)
    // A shared window is kept; tabs are never migrated with windows.create({ tabId }).
    assert.deepEqual(movedTabs, [])
    assert.equal(focusedWindows.at(-1), 5)

    await background.registerTaskTab('timeline', 22)
    assert.equal(savedTabs.timeline, 22)
    assert.equal(savedTabs.notifications, undefined)
  } finally {
    delete global.chrome
  }
})

test('single tab scheduler honors time windows, cooldowns and the premium posting slot', () => {
  const morning = Date.parse('2026-10-28T09:30:00+08:00')
  const afternoon = Date.parse('2026-10-28T13:00:00+08:00')
  const night = Date.parse('2026-10-28T21:00:00+08:00')
  const plan = { enabledAt: morning - 60000, rules: {
    'likes-posts': { enabled: false },
    'poster-premium': { enabled: true },
    'mutual-unfollow': { enabled: true, window: 'peak' },
  }, items: { notifications: { resumeAt: morning + 3600000 } } }
  const morningDue = background.dueTaskModes(plan, morning)
  assert.equal(morningDue[0], 'timeline')
  assert.ok(!morningDue.includes('notifications'))
  assert.ok(!morningDue.includes('poster-premium'))
  const slotMorning = Date.parse('2026-10-28T08:05:00+08:00')
  const slotDue = background.dueTaskModes(plan, slotMorning)
  assert.ok(slotDue.includes('poster-premium'))
  assert.ok(slotDue.indexOf('kol') < slotDue.indexOf('poster-premium'))
  const tenADay = { ...plan, rules: { ...plan.rules, 'poster-premium': { enabled: true, dailyQuota: 10 } } }
  assert.ok(background.dueTaskModes(tenADay, morning).includes('poster-premium'))
  const oneADay = { ...plan, rules: { ...plan.rules, 'poster-premium': { enabled: true, dailyQuota: 1 } } }
  assert.ok(!background.dueTaskModes(oneADay, slotMorning).includes('poster-premium'))
  assert.ok(background.dueTaskModes(oneADay, Date.parse('2026-10-28T12:05:00+08:00')).includes('poster-premium'))
  assert.ok(!morningDue.includes('likes-posts'))
  assert.ok(morningDue.includes('mutual-unfollow'))
  assert.ok(!background.dueTaskModes(plan, afternoon).includes('poster-premium'))
  assert.ok(background.dueTaskModes(plan, afternoon).includes('mutual-unfollow'))
  assert.ok(!background.dueTaskModes(plan, night).includes('poster-premium'))
  const fairPlan = { enabledAt: afternoon - 60 * 60000, rules: { notifications: { priority: 8 }, timeline: { priority: 8 }, 'likes-replies': { priority: 5, minGapMs: 0 } }, items: {
    timeline: { lastRunAt: afternoon - 60000 },
    'likes-replies': { lastRunAt: afternoon - 60 * 60000 },
  } }
  assert.ok(background.dueTaskModes(fairPlan, afternoon).indexOf('timeline') < background.dueTaskModes(fairPlan, afternoon).indexOf('likes-replies'))
  const sameScore = {
    enabledAt: afternoon - 6 * 60 * 60000,
    rules: { notifications: { priority: 8 } },
    items: {
      notifications: { lastRunAt: afternoon - 3 * 60 * 60000 },
      kol: { lastRunAt: afternoon - 5 * 60 * 60000 },
    },
  }
  const rotated = background.dueTaskModes(sameScore, afternoon)
  assert.ok(rotated.indexOf('notifications') < rotated.indexOf('kol'))
  sameScore.items.kol.lastRunAt = 0
  const kolNeverRan = background.dueTaskModes(sameScore, afternoon)
  assert.ok(kolNeverRan.indexOf('notifications') < kolNeverRan.indexOf('kol'))
  sameScore.items.notifications.lastRunAt = afternoon - 5 * 60 * 60000
  sameScore.items.kol.lastRunAt = afternoon - 5 * 60 * 60000
  const exactTie = background.dueTaskModes(sameScore, afternoon)
  assert.ok(exactTie.indexOf('notifications') < exactTie.indexOf('kol'))
  const threeComments = background.dueTaskModes({
    enabledAt: afternoon - 6 * 60 * 60000,
    rules: {},
    items: {
      notifications: { lastRunAt: afternoon - 60_000 },
      timeline: { lastRunAt: afternoon - 120_000 },
      kol: { lastRunAt: afternoon - 180_000 },
    },
  }, afternoon).filter((mode) => ['timeline', 'notifications', 'kol'].includes(mode))
  assert.deepEqual(threeComments, ['notifications', 'kol', 'timeline'])
  const queued = { queue: background.scheduleQueue({}), items: {} }
  background.rotateScheduleQueue(queued, 'notifications')
  assert.equal(queued.queue.at(-1), 'notifications')
  assert.equal(background.dueTaskModes(queued, afternoon).filter((mode) => ['timeline', 'notifications', 'kol'].includes(mode))[0], 'notifications')
})

test('drag reorder changes the queue order used for equal-priority due tasks', () => {
  const now = Date.parse('2026-10-28T13:00:00+08:00')
  const plan = {
    current: '',
    queue: ['kol', 'timeline', 'notifications'],
    items: {},
    rules: background.normalizedTaskRules({ notifications: { enabled: false } }),
  }
  const moved = background.moveScheduleQueueTask(plan, 'timeline', 'kol')
  assert.deepEqual(moved.slice(0, 2), ['timeline', 'kol'])
  const tie = { ...plan, queue: moved }
  assert.equal(background.dueTaskModes(tie, now).filter((mode) => ['timeline', 'kol'].includes(mode))[0], 'timeline')
  assert.equal(background.moveScheduleQueueTask(plan, 'timeline').at(-1), 'timeline')
})

test('due comment tasks prioritize own replies and the longest-waiting task', () => {
  const now = Date.parse('2026-10-28T13:00:00+08:00')
  const plan = {
    enabledAt: now - 6 * 60 * 60000,
    rules: { 'poster-premium': { enabled: false } },
    items: {
      notifications: { lastRunAt: now - 60_000 },
      timeline: { lastRunAt: now - 120_000 },
      kol: { lastRunAt: now - 180_000 },
    },
  }
  const due = background.dueTaskModes(plan, now)
  assert.deepEqual(due.filter((mode) => ['timeline', 'notifications', 'kol'].includes(mode)), ['notifications', 'kol', 'timeline'])

  const manual = { ...plan, items: { ...plan.items, notifications: { manualRequestedAt: now } } }
  assert.equal(background.dueTaskModes(manual, now)[0], 'notifications')
  const cooling = { ...plan, items: { ...plan.items, kol: { resumeAt: now + 60_000 } } }
  const coolingDue = background.dueTaskModes(cooling, now)
  assert.ok(!coolingDue.includes('kol'))
  assert.deepEqual(coolingDue.filter((mode) => ['timeline', 'notifications', 'kol'].includes(mode)), ['notifications', 'timeline'])
})

test('a comment restriction runs notifications ahead of timeline and kol', () => {
  const now = Date.parse('2026-10-28T13:00:00+08:00')
  const reason = 'X 提示疑似自动化，第 1 次冷却后自动重试（评论三项共用）'
  const queued = { queue: background.scheduleQueue({}), items: {} }
  background.rotateScheduleQueue(queued, 'notifications')
  const restricted = {
    enabled: true,
    queue: queued.queue,
    items: {
      notifications: { limitedStreak: 1, reason },
      timeline: { limitedStreak: 1, reason },
      kol: { limitedStreak: 1, reason },
    },
  }
  const commentDue = background.dueTaskModes(restricted, now).filter((mode) => ['timeline', 'notifications', 'kol'].includes(mode))
  assert.equal(commentDue[0], 'notifications')
  const desk = background.scheduleTimeline({ ...restricted, current: 'timeline' }, now)
  assert.equal(desk.future.find((entry) => entry.status === 'ready')?.mode, 'notifications')

  const manualTimeline = {
    ...restricted,
    items: { ...restricted.items, timeline: { ...restricted.items.timeline, manualRequestedAt: now } },
  }
  assert.equal(background.dueTaskModes(manualTimeline, now)[0], 'timeline')

  const notificationsOff = {
    ...restricted,
    rules: { notifications: { enabled: false } },
  }
  assert.equal(background.dueTaskModes(notificationsOff, now).filter((mode) => ['timeline', 'notifications', 'kol'].includes(mode))[0], 'timeline')

  const stillCooling = {
    ...restricted,
    items: Object.fromEntries(['notifications', 'timeline', 'kol'].map((mode) => [mode, {
      limitedStreak: 1, reason, resumeAt: now + 10 * 60 * 1000,
    }])),
  }
  assert.equal(background.dueTaskModes(stillCooling, now).some((mode) => ['timeline', 'notifications', 'kol'].includes(mode)), false)
})

test('a restricted timeline start hands the shared tab to notifications', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const reason = 'X 提示疑似自动化，第 1 次冷却后自动重试（评论三项共用）'
  const queued = { queue: background.scheduleQueue({}), items: {} }
  background.rotateScheduleQueue(queued, 'notifications')
  const updates = []
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 77, startedAt: now - 5000,
      replyRiskVersion: 2, queue: queued.queue,
      items: {
        notifications: { limitedStreak: 1, reason },
        timeline: { limitedStreak: 1, reason },
        kol: { limitedStreak: 1, reason },
      },
    },
    xrcPluginRuntime: {
      tasks: { timeline: { tabId: 77, phase: 'starting', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  const session = { xrcTaskTabs: { timeline: 77 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get() { return { id: 77, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-suspend') return { ok: true }
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'timeline', phase: 'starting' }
        return { ok: true }
      },
      async update(_id, update) { updates.push(update); return { id: 77 } },
      async remove() {},
    },
    windows: { async update() {} },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.ok(updates.some((update) => String(update.url || '').includes('/notifications')))
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('an unrestricted timeline start keeps the shared tab', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const queued = { queue: background.scheduleQueue({}), items: {} }
  background.rotateScheduleQueue(queued, 'notifications')
  const updates = []
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 77, startedAt: now - 5000,
      replyRiskVersion: 2, queue: queued.queue,
      items: { timeline: {}, notifications: {}, kol: {} },
    },
    xrcPluginRuntime: {
      tasks: { timeline: { tabId: 77, phase: 'starting', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  const session = { xrcTaskTabs: { timeline: 77 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get() { return { id: 77, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'timeline', phase: 'starting' }
        return null
      },
      async update(_id, update) { updates.push(update); return { id: 77 } },
    },
    windows: { async update() {} },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, 'timeline')
    assert.equal(updates.some((update) => String(update.url || '').includes('/notifications')), false)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('cleanup defaults to bounded slow segments and keeps a longer occupancy pass', () => {
  const now = Date.parse('2026-10-28T10:00:00+08:00')
  const rules = background.normalizedTaskRules({})
  assert.equal(rules['mutual-unfollow'].minGapMs, background.UNFOLLOW_MIN_GAP_MS)
  assert.equal(rules['prune-posts'].minGapMs, 240 * 60000)
  assert.equal(background.PRUNE_MIN_GAP_MS, 7 * 24 * 60 * 60 * 1000)
  assert.equal(background.normalizedTaskRules({ 'prune-posts': { minGapMs: background.LEGACY_PRUNE_GAP_MS } })['prune-posts'].minGapMs, 240 * 60000)
  assert.equal(background.taskUnlimitedEnabled('prune-posts', {}), false)
  assert.equal(background.taskUnlimitedEnabled('mutual-unfollow', {}), false)
  assert.equal(background.taskUnlimitedEnabled('prune-posts', { 'prune-posts': false }), false)
  assert.equal(background.taskUnlimitedEnabled('timeline', {}), false)
  assert.equal(background.sliceMsForMode('mutual-unfollow', { sliceSeconds: 30 }), background.UNFOLLOW_SLICE_MS)
  assert.equal(background.sliceMsForMode('timeline', { sliceSeconds: 30 }), background.COMMENT_TURN_MS)
  assert.equal(background.sliceMsForMode('likes-posts', { sliceSeconds: 30 }), background.LIKE_SLICE_MS)
  assert.equal(rules['likes-posts'].minGapMs, background.LIKE_MIN_GAP_MS)
  assert.equal(rules['likes-posts'].pace, 'slow')
  assert.equal(rules['likes-replies'].priority, rules['likes-posts'].priority)
  assert.equal(rules.notifications.priority, 10)
  assert.equal(rules.timeline.priority, 8)
  assert.equal(rules.kol.priority, 8)
  assert.equal(rules.timeline.priority, 8)
  assert.equal(rules.timeline.priority, rules['poster-premium'].priority)
  assert.ok(rules['poster-premium'].priority > rules.poster.priority)
  assert.equal(rules['poster-x'].priority, rules.poster.priority)
  assert.equal(rules.article.priority, rules.poster.priority)
  assert.equal(rules['site-forward'].enabled, false)
  assert.equal(rules['site-forward'].priority, rules.poster.priority)
  assert.equal(rules['site-forward'].minGapMs, background.SITE_FORWARD_RETRY_MS)
  assert.equal(background.taskWindowOpen('site-forward', rules['site-forward'], Date.parse('2026-10-28T13:59:00+08:00')), false)
  assert.equal(background.taskWindowOpen('site-forward', { ...rules['site-forward'], enabled: true }, Date.parse('2026-10-28T14:00:00+08:00')), true)
  assert.equal(background.nextSiteForwardSlot(Date.parse('2026-10-28T15:00:00+08:00')), Date.parse('2026-10-29T14:00:00+08:00'))
  assert.equal(background.dueTaskModes({
    enabledAt: Date.parse('2026-10-28T14:30:00+08:00'),
    rules: { 'site-forward': { enabled: true, minGapMs: 0 } },
    items: { 'site-forward': { successDate: '2026-10-28' } },
  }, Date.parse('2026-10-28T15:00:00+08:00')).includes('site-forward'), false)
  assert.equal(rules.article.pace, 'slow')
  assert.equal(rules.article.minGapMs, background.articleMinGapMs('slow'))
  assert.equal(background.sliceMsForMode('article', { sliceSeconds: 30 }), background.ARTICLE_SLICE_MS)
  assert.equal(rules['poster-x'].pace, 'slow')
  assert.equal(rules['poster-x'].enabled, false)
  assert.ok(rules.poster.priority > rules['likes-posts'].priority)
  assert.equal(rules['mutual-followBack'].priority, 7)
  assert.equal(rules['mutual-targetFollow'].priority, 7)
  assert.ok(rules['mutual-followBack'].priority > rules['likes-posts'].priority)

  const recent = {
    enabledAt: now - 60000,
    rules: { 'mutual-unfollow': { enabled: true } },
    items: { 'mutual-unfollow': { lastRunAt: now - 2 * 24 * 60 * 60 * 1000 } },
  }
  assert.ok(!background.dueTaskModes(recent, now).includes('mutual-unfollow'))

  const ready = {
    enabledAt: now - 60000,
    rules: { 'mutual-unfollow': { enabled: true } },
    items: { 'mutual-unfollow': { lastRunAt: now - 8 * 24 * 60 * 60 * 1000 } },
  }
  assert.ok(background.dueTaskModes(ready, now).includes('mutual-unfollow'))

  const timeline = background.scheduleTimeline({
    enabled: true,
    current: 'timeline',
    items: { 'mutual-unfollow': { lastRunAt: now - 2 * 60 * 60 * 1000, reason: '等待每周清理' } },
    rules: { 'mutual-unfollow': { enabled: true } },
  }, now)
  const unfollow = timeline.future.find((entry) => entry.mode === 'mutual-unfollow')
  assert.equal(unfollow.status, 'scheduled')
  assert.ok(unfollow.readyAt >= now + 6 * 24 * 60 * 60 * 1000)
})

test('default schedule ranks frequent actions first and allows follow-back all day', () => {
  const now = Date.parse('2026-10-28T23:00:00+08:00')
  const rules = background.normalizedTaskRules({})
  for (const mode of ['mutual-unfollow', 'mutual-unfollowNonSc', 'prune-posts', 'prune-replies', 'poster', 'poster-premium', 'poster-x', 'article', 'site-forward', 'community-share', 'community-copy']) {
    assert.equal(rules[mode].enabled, false)
    assert.equal(background.normalizedTaskRules({ [mode]: { enabled: true } })[mode].enabled, true)
  }
  assert.equal(rules.timeline.pace, 'boundary')
  assert.equal(rules.notifications.pace, 'boundary')
  assert.equal(background.normalizedTaskRules({ notifications: { pace: 'slow' } }).notifications.pace, 'slow')
  assert.equal(background.normalizedTaskRules({ 'likes-posts': { pace: 'slow' } })['likes-posts'].pace, 'slow')
  assert.equal(rules['mutual-followBack'].minGapMs, background.TARGET_FOLLOW_MIN_GAP_MS)
  assert.equal(rules['mutual-followBack'].minGapMs, background.FOLLOW_BACK_MIN_GAP_MS)
  assert.equal(rules['mutual-followBack'].window, 'all')
  assert.equal(rules['mutual-targetFollow'].minGapMs, background.TARGET_FOLLOW_MIN_GAP_MS)
  assert.equal(background.sliceMsForMode('mutual-followBack', { sliceSeconds: 30 }), background.FOLLOW_BACK_SLICE_MS)
  assert.equal(background.sliceMsForMode('mutual-targetFollow', { sliceSeconds: 30 }), background.TARGET_FOLLOW_SLICE_MS)
  assert.deepEqual(background.normalizeTargetFollowHandles('@Foo\n@bar ,foo'), ['Foo', 'bar'])
  assert.deepEqual(background.dueTaskModes({ enabledAt: now - 60000, rules: {}, items: {} }, now), [
    'notifications', 'timeline', 'kol', 'mutual-followBack', 'mutual-targetFollow', 'mutual-searchFollow',
    'likes-posts', 'likes-replies',
  ])
  const recent = { enabledAt: now - 60000, rules: {}, items: { 'mutual-followBack': { lastRunAt: now - 23 * 60 * 60 * 1000 } } }
  assert.equal(background.dueTaskModes(recent, now).includes('mutual-followBack'), true)
  recent.items['mutual-followBack'].lastRunAt = now - 2 * 60000
  assert.equal(background.dueTaskModes(recent, now).includes('mutual-followBack'), false)
  recent.items['mutual-followBack'].lastRunAt = now - 6 * 60000
  assert.equal(background.dueTaskModes(recent, now).includes('mutual-followBack'), true)
  recent.items['mutual-followBack'].lastRunAt = now - 8 * 24 * 60 * 60 * 1000
  assert.equal(background.dueTaskModes(recent, now).includes('mutual-followBack'), true)
  assert.equal(background.dueTaskModes(recent, Date.parse('2026-10-29T13:00:00+08:00')).includes('mutual-followBack'), true)
  assert.equal(background.dueTaskModes(recent, Date.parse('2026-10-29T05:00:00+08:00')).includes('mutual-followBack'), true)
  const nightSession = { enabledAt: now - 60000, rules: {}, items: { 'mutual-followBack': {
    lastRunAt: now, followBackSessionUntil: background.followBackNightEndsAt(now), resumeAt: now + 30 * 60000,
  } } }
  assert.equal(background.dueTaskModes(nightSession, now + 20 * 60000).includes('mutual-followBack'), false)
  // resumeAt has cleared; session gap is only 5 minutes, so follow-back is due again.
  assert.equal(background.dueTaskModes(nightSession, now + 31 * 60000).includes('mutual-followBack'), true)
  assert.equal(background.followBackNightEndsAt(now), Date.parse('2026-10-29T06:00:00+08:00'))
  assert.equal(background.followBackNightEndsAt(Date.parse('2026-10-29T05:00:00+08:00')), Date.parse('2026-10-29T06:00:00+08:00'))
  const dawnStart = Date.parse('2026-10-29T05:00:00+08:00')
  const nextDawn = Date.parse('2026-10-30T05:00:00+08:00')
  const afterDawnSession = { enabledAt: dawnStart, rules: {}, items: { 'mutual-followBack': {
    lastRunAt: dawnStart - 8 * 24 * 60 * 60 * 1000, followBackSessionUntil: background.followBackNightEndsAt(dawnStart), resumeAt: nextDawn,
  } } }
  assert.equal(background.dueTaskModes(afterDawnSession, Date.parse('2026-10-29T23:00:00+08:00')).includes('mutual-followBack'), false)
  assert.equal(background.dueTaskModes(afterDawnSession, nextDawn).includes('mutual-followBack'), true)
})

test('cleanup and posting checkboxes start unchecked unless saved choices enable them', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const helper = source.match(/  function scheduleRuleEnabled\(mode, rule\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(helper)
  const context = vm.createContext({})
  vm.runInContext(`${helper}\nglobalThis.enabled = scheduleRuleEnabled`, context)
  for (const mode of ['mutual-unfollow', 'mutual-unfollowNonSc', 'prune-posts', 'prune-replies', 'poster', 'poster-premium', 'poster-x', 'article', 'site-forward', 'community-share', 'community-copy']) {
    assert.equal(context.enabled(mode, {}), false)
    assert.equal(context.enabled(mode, { enabled: true }), true)
    assert.equal(context.enabled(mode, { enabled: false }), false)
  }
  assert.equal(context.enabled('timeline', {}), true)
  assert.match(source, /task\.mode === "poster-x"[\s\S]*?debugBadge\.textContent = "调试中"/)
  assert.match(source, /\["poster-x", "poster-xhs"\]\.includes\(viewKey\) \? " · 调试中"/)
})

test('an explicit start request does not bypass the shared follow cooldown', () => {
  const now = Date.parse('2026-10-28T13:00:00+08:00')
  const plan = { enabledAt: now - 60000, rules: {}, items: {
    timeline: { resumeAt: now + 60000, manualRequestedAt: now },
    'mutual-followBack': { resumeAt: now + 30 * 60000, lastRunAt: now, manualRequestedAt: now },
  } }
  const due = background.dueTaskModes(plan, now)
  assert.equal(due[0], 'timeline')
  assert.equal(due.includes('mutual-followBack'), false)
})

test('existing schedule receives the daily follow-back cadence and new default weights once', async () => {
  const previousChrome = globalThis.chrome
  const stored = { xrcTaskSchedule: {
    enabled: false, current: '', items: {}, likeDetectionVersion: 2, replyRiskVersion: 1,
    rules: {
      timeline: { priority: 2 }, notifications: { priority: 2 },
      'likes-posts': { priority: 2 }, 'likes-replies': { priority: 1 },
      poster: { priority: 1 }, 'poster-premium': { priority: 1 },
      'mutual-followBack': { priority: 1, minGapMs: 0 },
    },
  } }
  let writes = 0
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value); writes += 1 },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules.notifications.priority, 10)
    assert.equal(plan.commentEqualPriorityVersion, 1)
    assert.equal(plan.rules.notifications.pace, 'boundary')
    assert.equal(plan.notificationPaceDefaultVersion, 4)
    assert.equal(plan.rules.timeline.priority, 8)
    assert.equal(plan.rules['poster-premium'].priority, 8)
    assert.equal(plan.rules.poster.priority, 7)
    assert.equal(plan.rules['likes-posts'].priority, 6)
    assert.equal(plan.rules['likes-replies'].priority, 6)
    assert.equal(plan.rules['likes-posts'].pace, 'slow')
    assert.equal(plan.rules['likes-posts'].minGapMs, background.LIKE_MIN_GAP_MS)
    assert.equal(plan.rules['mutual-followBack'].priority, 7)
    assert.equal(plan.rules['mutual-targetFollow'].priority, 7)
    assert.equal(plan.followPriorityVersion, 1)
    assert.equal(plan.notificationsPriorityVersion, 1)
    assert.equal(plan.rules['mutual-followBack'].minGapMs, background.FOLLOW_BACK_MIN_GAP_MS)
    assert.equal(plan.rules['mutual-followBack'].window, 'all')
    assert.equal(plan.priorityOrderVersion, background.PRIORITY_ORDER_VERSION)
    assert.equal(plan.priorityScoreVersion, background.PRIORITY_SCORE_VERSION)
    assert.equal(plan.commentPrioritySwapVersion, 1)
    assert.equal(plan.followBackNightVersion, 1)
    await background.readTaskSchedule()
    assert.ok(writes >= 1)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('previous notification defaults settle on the 4 hour window once', async () => {
  const previousChrome = globalThis.chrome
  const stored = { xrcTaskSchedule: {
    enabled: false, current: '', items: {},
    notificationPaceDefaultVersion: 1,
    rules: { notifications: { pace: 'turbo' } },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules.notifications.pace, 'boundary')
    assert.equal(plan.notificationPaceDefaultVersion, 4)
    assert.equal((await background.readTaskSchedule()).rules.notifications.pace, 'boundary')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('saved notification windows stay put after the 4 hour default migration', async () => {
  const previousChrome = globalThis.chrome
  async function readStored(schedule) {
    const stored = { xrcTaskSchedule: schedule }
    let writes = 0
    globalThis.chrome = { storage: { local: {
      async get(key) { return { [key]: stored[key] } },
      async set(value) { Object.assign(stored, value); writes += 1 },
    } } }
    const plan = await background.readTaskSchedule()
    const settled = writes
    await background.readTaskSchedule()
    return { plan, extraWrites: writes - settled }
  }
  try {
    const settledVersions = { priorityOrderVersion: 3, priorityScoreVersion: 4 }
    const kept = await readStored({
      enabled: false, current: '', items: {},
      ...settledVersions,
      notificationPaceDefaultVersion: 3,
      rules: { notifications: { pace: 'slow' } },
    })
    assert.equal(kept.plan.rules.notifications.pace, 'slow')
    assert.equal(kept.plan.notificationPaceDefaultVersion, 4)
    assert.equal(kept.extraWrites, 0)

    const chosenEight = await readStored({
      enabled: false, current: '', items: {},
      ...settledVersions,
      notificationPaceDefaultVersion: 2,
      rules: { notifications: { pace: 'turbo' } },
    })
    assert.equal(chosenEight.plan.rules.notifications.pace, 'turbo')
    assert.equal(chosenEight.plan.notificationPaceDefaultVersion, 4)
    assert.equal(chosenEight.extraWrites, 0)

    const movedDefault = await readStored({
      enabled: false, current: '', items: {},
      ...settledVersions,
      notificationPaceDefaultVersion: 3,
      rules: { notifications: { pace: 'fast' } },
    })
    assert.equal(movedDefault.plan.rules.notifications.pace, 'boundary')
    assert.equal(movedDefault.plan.notificationPaceDefaultVersion, 4)
    assert.equal(movedDefault.extraWrites, 0)

    const chosenTwo = await readStored({
      enabled: false, current: '', items: {},
      ...settledVersions,
      notificationPaceDefaultVersion: 3,
      rules: { notifications: { pace: 'medium' } },
    })
    assert.equal(chosenTwo.plan.rules.notifications.pace, 'medium')
    assert.equal(chosenTwo.extraWrites, 0)

    const chosenFourAfter = await readStored({
      enabled: false, current: '', items: {},
      ...settledVersions,
      notificationPaceDefaultVersion: 4,
      rules: { notifications: { pace: 'fast' } },
    })
    assert.equal(chosenFourAfter.plan.rules.notifications.pace, 'fast')
    assert.equal(chosenFourAfter.extraWrites, 0)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('untouched default scores move up one point and a hand-edited score stays', async () => {
  const previousChrome = globalThis.chrome
  const legacyGap = 45 * 60 * 1000
  const legacyRules = {
    notifications: { priority: 9, pace: 'medium' },
    timeline: { priority: 8, pace: 'boundary' },
    'poster-premium': { priority: 7 },
    poster: { priority: 6 },
    'likes-posts': { priority: 5, pace: 'slow', minGapMs: legacyGap },
    'likes-replies': { priority: 5, pace: 'slow', minGapMs: legacyGap },
    'mutual-followBack': { priority: 4, window: 'overnight' },
    'mutual-targetFollow': { priority: 3 },
    'mutual-unfollow': { priority: 2 },
  }
  const base = {
    enabled: false, current: '', items: {},
    priorityOrderVersion: 3, followBackNightVersion: 1, likeDetectionVersion: 2, replyRiskVersion: 1,
  }
  const stored = { xrcTaskSchedule: { ...base, rules: legacyRules } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules.notifications.priority, 10)
    assert.equal(plan.rules.notifications.pace, 'boundary')
    assert.equal(plan.rules.timeline.priority, 8)
    assert.equal(plan.rules['mutual-unfollow'].priority, 3)
    assert.equal(plan.rules['likes-posts'].minGapMs, background.LIKE_MIN_GAP_MS)
    assert.equal(plan.priorityScoreVersion, background.PRIORITY_SCORE_VERSION)
    assert.equal(plan.notificationsPriorityVersion, 1)
  } finally {
    globalThis.chrome = previousChrome
  }

  const customStored = { xrcTaskSchedule: {
    ...base,
    rules: {
      ...legacyRules,
      notifications: { priority: 7, pace: 'fast' },
    },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: customStored[key] } },
    async set(value) { Object.assign(customStored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules.notifications.priority, 10)
    assert.equal(plan.rules.notifications.pace, 'boundary')
    assert.equal(plan.rules.timeline.priority, 8)
    assert.equal(plan.rules['likes-posts'].minGapMs, background.LIKE_MIN_GAP_MS)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('confirmed follow-back action stays in its daily pass until the pass ends', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const stored = { xrcTaskSchedule: {
    enabled: true, strategyVersion: 4, current: 'mutual-followBack', startedAt: now,
    priorityOrderVersion: 1, likeDetectionVersion: 2, replyRiskVersion: 1,
    items: { 'mutual-followBack': { sliceActions: 0 } },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } }, alarms: { async create() {}, async clear() {} } }
  try {
    await background.noteScheduledAction({ task: 'mutual-follow-back', result: 'success' })
    assert.equal(stored.xrcTaskSchedule.current, 'mutual-followBack')
    assert.equal(stored.xrcTaskSchedule.items['mutual-followBack'].sliceActions, 1)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('follow-back and target-follow share the pace rest after 100 confirms', async () => {
  const previousChrome = globalThis.chrome
  const previousDateNow = Date.now
  const now = Date.parse('2026-10-28T23:00:00+08:00')
  Date.now = () => now
  const otherModes = ['kol', 'article', 'prune-posts', 'prune-replies', 'poster-x', 'timeline', 'notifications', 'likes-posts', 'likes-replies', 'poster', 'poster-premium', 'mutual-unfollow']
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'mutual-followBack', workTabId: 11,
      startedAt: now - 10 * 60 * 1000 - 1000, priorityOrderVersion: 1,
      likeDetectionVersion: 2, replyRiskVersion: 1, followSessionVersion: 1,
      items: { 'mutual-followBack': { sliceActions: 100, manualRequestedAt: now }, ...Object.fromEntries(otherModes.map((mode) => [mode, { manualStopped: true }])) },
    },
    xrcPluginRuntime: { tasks: { 'mutual-followBack': { tabId: 11, phase: 'paused', waitUntil: now + 5 * 60000, detail: '每确认 100 个后休息 5 分钟', updatedAt: now } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { 'mutual-followBack': 11 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (id === 11) return { id, url: 'https://x.com/account/followers' }; throw new Error('missing') },
      async sendMessage(_id, message) { return message.type === 'xrc-task-state-probe'
        ? { ok: true, mode: 'mutual-followBack', phase: 'paused', waitUntil: now + 5 * 60000, detail: '每确认 100 个后休息 5 分钟' } : { ok: true } },
      async remove() {},
    },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, '')
    assert.equal(local.xrcTaskSchedule.items['mutual-followBack'].lastRunAt, now)
    assert.equal(local.xrcTaskSchedule.items['mutual-followBack'].resumeAt, now + 5 * 60000)
    assert.equal(local.xrcTaskSchedule.items['mutual-targetFollow'].resumeAt, now + 5 * 60000)
    assert.equal(local.xrcTaskSchedule.items['mutual-followBack'].manualRequestedAt, 0)
    assert.equal(local.xrcTaskSchedule.items['mutual-followBack'].followBackSessionUntil, undefined)
    assert.equal(background.dueTaskModes(local.xrcTaskSchedule, now + 6 * 60000).includes('mutual-followBack'), true)
    assert.equal(background.dueTaskModes(local.xrcTaskSchedule, now + 6 * 60000).includes('mutual-targetFollow'), true)
  } finally {
    globalThis.chrome = previousChrome
    Date.now = previousDateNow
  }
})

test('a running follow session is not preempted by comments before it pauses', async () => {
  const previousChrome = globalThis.chrome
  const previousDateNow = Date.now
  const now = Date.parse('2026-10-28T15:20:00+08:00')
  Date.now = () => now
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'mutual-targetFollow', workTabId: 11,
      startedAt: now - 5 * 60 * 1000, priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
      priorityScoreVersion: background.PRIORITY_SCORE_VERSION, followPriorityVersion: 1,
      likeDetectionVersion: 2, replyRiskVersion: 2, followSessionVersion: 1,
      sharedFollowCadenceVersion: 1, followBackNightVersion: 1, followBackAllDayVersion: 1,
      rules: background.defaultTaskRules(),
      items: { 'mutual-targetFollow': { sliceActions: 40 } },
    },
    xrcPluginRuntime: { tasks: { 'mutual-targetFollow': { tabId: 11, phase: 'running', waitUntil: 0, updatedAt: now } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { 'mutual-targetFollow': 11 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (id === 11) return { id, url: 'https://x.com/someone/followers' }; throw new Error('missing') },
      async sendMessage() { return { ok: true, mode: 'mutual-targetFollow', phase: 'running', waitUntil: 0 } },
      async remove() {},
    },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, 'mutual-targetFollow')
  } finally {
    globalThis.chrome = previousChrome
    Date.now = previousDateNow
  }
})

test('an open follow list is not handed to KOL when the page has not confirmed', async () => {
  const previousChrome = globalThis.chrome
  const previousDateNow = Date.now
  const now = Date.parse('2026-10-28T15:20:00+08:00')
  Date.now = () => now
  const updates = []
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'mutual-targetFollow', workTabId: 11,
      startedAt: now - 91 * 1000, priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
      priorityScoreVersion: background.PRIORITY_SCORE_VERSION, followPriorityVersion: 1,
      likeDetectionVersion: 2, replyRiskVersion: 2, followSessionVersion: 1,
      sharedFollowCadenceVersion: 1, followBackNightVersion: 1, followBackAllDayVersion: 1,
      rules: background.defaultTaskRules(),
      items: { 'mutual-targetFollow': { resumeAt: 0 } },
    },
    xrcPluginRuntime: { tasks: { 'mutual-targetFollow': { tabId: 11, phase: 'starting', waitUntil: 0, updatedAt: now } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { 'mutual-targetFollow': 11 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (id === 11) return { id, url: 'https://x.com/aduxiang/followers' }; throw new Error('missing') },
      async sendMessage() { return { ok: false, error: '模型设置还没读完' } },
      async update(id, update) { updates.push(update); return { id } },
      async remove() {},
    },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, 'mutual-targetFollow')
    assert.equal(updates.some((update) => update.url), false)
    assert.match(local.xrcTaskSchedule.items['mutual-targetFollow'].reason, /不换去评论/)
  } finally {
    globalThis.chrome = previousChrome
    Date.now = previousDateNow
  }
})

test('follow tasks get a free slot ahead of likes while below the shared daily goal', () => {
  assert.equal(background.taskUnlimitedEnabled('mutual-followBack', { 'mutual-followBack': true }), false)
  const now = Date.parse('2026-10-28T23:00:00+08:00')
  const plan = { enabledAt: now - 60000, sharedFollowTodayCount: 120, rules: {}, items: {
    'mutual-followBack': { lastRunAt: now - 31 * 60000 },
    'mutual-targetFollow': { lastRunAt: now - 31 * 60000 },
  } }
  const due = background.dueTaskModes(plan, now)
  assert.ok(due.indexOf('notifications') < due.indexOf('mutual-targetFollow'))
  assert.ok(due.indexOf('timeline') < due.indexOf('mutual-targetFollow'))
  assert.ok(due.indexOf('mutual-targetFollow') < due.indexOf('likes-posts'))
  assert.equal(due.includes('mutual-followBack'), true)
  const premiumNow = Date.parse('2026-10-29T09:35:00+08:00')
  const premiumPlan = { ...plan, rules: { 'mutual-targetFollow': { window: 'all' } } }
  const premiumDue = background.dueTaskModes(premiumPlan, premiumNow)
  assert.ok(premiumDue.indexOf('poster-premium') < premiumDue.indexOf('mutual-targetFollow'))
  plan.sharedFollowTodayCount = 300
  assert.ok(background.dueTaskModes(plan, now).indexOf('mutual-targetFollow') > background.dueTaskModes(plan, now).indexOf('notifications'))
  for (const mode of ['timeline', 'notifications', 'kol']) plan.items[mode] = { resumeAt: now + 10 * 60000 }
  const cooling = background.dueTaskModes(plan, now)
  assert.ok(!cooling.includes('timeline') && !cooling.includes('notifications') && !cooling.includes('kol'))
  assert.ok(cooling.includes('mutual-targetFollow'))
  assert.ok(cooling.indexOf('mutual-targetFollow') < cooling.indexOf('likes-posts'))
  assert.ok(cooling.includes('mutual-followBack'))
})

test('X follow restrictions pause both follow modes without a 24-hour or permanent block', async () => {
  const previousChrome = globalThis.chrome
  const stored = { xrcTaskSchedule: {
    enabled: false, current: '', items: {}, strategyVersion: 4,
    priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
    priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
    followBackNightVersion: 1, sharedFollowCadenceVersion: 1,
    likeDetectionVersion: 2, replyRiskVersion: 2,
    rules: background.defaultTaskRules(),
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } }, alarms: { async clear() {} } }
  try {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await background.noteScheduledAction({ task: 'mutual-target-follow', result: 'limited', errorCode: 'risk-blocked' })
      const followBack = stored.xrcTaskSchedule.items['mutual-followBack']
      const target = stored.xrcTaskSchedule.items['mutual-targetFollow']
      assert.equal(followBack.limitedStreak, attempt)
      assert.equal(target.limitedStreak, attempt)
      assert.equal(followBack.resumeAt, target.resumeAt)
      assert.equal(followBack.blocked, false)
      assert.ok(followBack.resumeAt <= Date.now() + 61 * 60000)
    }
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('follow rate limits release the shared schedule slot immediately', async () => {
  const previousChrome = globalThis.chrome
  const suspended = []
  const stored = {
    xrcTaskSchedule: {
      enabled: true, current: 'mutual-followBack', startedAt: Date.now() - 60000, items: {},
      strategyVersion: 4,
      priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
      priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
      followBackNightVersion: 1, sharedFollowCadenceVersion: 1,
      likeDetectionVersion: 2, replyRiskVersion: 2,
      rules: background.defaultTaskRules(),
    },
    xrcPluginRuntime: { tasks: { 'mutual-followBack': { phase: 'running', tabId: 11 } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { 'mutual-followBack': 11 } }
  globalThis.chrome = {
    storage: {
      local: {
        async get(key) { return { [key]: stored[key] } },
        async set(value) { Object.assign(stored, value) },
      },
      session: {
        async get(key) { return { [key]: session[key] } },
        async set(value) { Object.assign(session, value) },
      },
    },
    tabs: {
      async get(id) { return { id, url: 'https://x.com/tuaran/followers' } },
      async sendMessage(id, message) {
        suspended.push({ id, message })
        return { ok: true }
      },
    },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.noteScheduledAction({ task: 'mutual-follow-back', result: 'limited', errorCode: 'risk-blocked' })
    assert.equal(stored.xrcTaskSchedule.current, '')
    assert.ok(stored.xrcTaskSchedule.items['mutual-followBack'].resumeAt > Date.now())
    assert.ok(stored.xrcTaskSchedule.items['mutual-targetFollow'].resumeAt > Date.now())
    assert.ok(suspended.some(({ message }) => message.type === 'xrc-task-suspend' || message.type === 'xrc-flow-stop'))
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('stored priority steers due order while own replies and follow cooldown stay protected', () => {
  const now = Date.parse('2026-11-12T12:00:00+08:00')
  const plan = {
    enabledAt: now - 60000,
    sharedFollowTodayCount: 40,
    rules: background.defaultTaskRules(),
    items: {
      'mutual-followBack': { lastRunAt: now - 10 * 60000 },
      'likes-posts': { lastRunAt: now - 10 * 60000 },
    },
  }
  plan.rules['mutual-targetFollow'].priority = 10
  plan.rules.timeline.priority = 1
  const due = background.dueTaskModes(plan, now)
  assert.equal(due[0], 'notifications')
  assert.ok(due.indexOf('mutual-targetFollow') < due.indexOf('timeline'))
  assert.ok(due.includes('mutual-followBack'))
  plan.sharedFollowTodayCount = 300
  assert.deepEqual(background.dueTaskModes(plan, now), due)
})

test('existing follow tasks leave the old next-night and weekly waits', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const stored = { xrcTaskSchedule: {
    enabled: false, current: '', strategyVersion: 4,
    priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
    priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
    followBackNightVersion: 1, likeDetectionVersion: 2, replyRiskVersion: 2,
    rules: {
      'mutual-followBack': { minGapMs: 24 * 60 * 60000, window: 'overnight' },
      'mutual-targetFollow': { minGapMs: 7 * 24 * 60 * 60000 },
    },
    items: {
      'mutual-followBack': { resumeAt: now + 24 * 60 * 60000, reason: '本次已结束，等待下次排班', followBackSessionUntil: now + 6 * 60 * 60000 },
      'mutual-targetFollow': { blocked: true, resumeAt: 0, reason: 'risk-blocked', limitedStreak: 3 },
    },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules['mutual-followBack'].minGapMs, background.FOLLOW_BACK_MIN_GAP_MS)
    assert.equal(plan.rules['mutual-targetFollow'].minGapMs, background.TARGET_FOLLOW_MIN_GAP_MS)
    assert.equal(plan.items['mutual-followBack'].resumeAt, 0)
    assert.equal(plan.items['mutual-followBack'].followBackSessionUntil, undefined)
    assert.equal(plan.items['mutual-targetFollow'].blocked, false)
    assert.ok(plan.items['mutual-targetFollow'].resumeAt <= now + 31 * 60000)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('schedule desk records finished shifts and estimates the next ready task', () => {
  const now = Date.parse('2026-10-28T10:00:00+08:00')
  const plan = {
    enabled: true,
    current: '',
    startedAt: now - 10 * 60000,
    history: [],
    items: {
      timeline: { sliceActions: 4, resumeAt: 0 },
      notifications: { resumeAt: now + 30 * 60000, reason: '冷却中' },
      poster: { manualStopped: true },
    },
    rules: { poster: { enabled: true } },
  }
  background.recordScheduleSegment(plan, 'timeline', '本轮占用结束', now)
  assert.equal(plan.history.length, 1)
  assert.equal(plan.history[0].mode, 'timeline')
  assert.equal(plan.history[0].actions, 4)
  assert.equal(plan.history[0].reason, '本轮占用结束')
  assert.equal(plan.items.timeline.sliceActions, 0)

  const timeline = background.scheduleTimeline(plan, now)
  assert.equal(timeline.history[0].mode, 'timeline')
  assert.ok(timeline.future.some((entry) => entry.status === 'ready'))
  const waiting = timeline.future.find((entry) => entry.mode === 'notifications')
  assert.equal(waiting.status, 'scheduled')
  assert.ok(waiting.readyAt >= now + 30 * 60000)
  const stopped = timeline.future.find((entry) => entry.mode === 'poster')
  assert.equal(stopped.status, 'stopped')
})

test('a waiting schedule keeps its shared tab and reuses it when the next task is due', async () => {
  const previousChrome = globalThis.chrome
  const previousDateNow = Date.now
  const now = Date.parse('2026-10-28T13:00:00+08:00')
  let clock = now
  Date.now = () => clock
  const otherModes = ['kol', 'article', 'prune-posts', 'prune-replies', 'poster-x', 'timeline', 'notifications', 'likes-posts', 'likes-replies', 'poster-premium', 'poster-mutual', 'mutual-followBack', 'mutual-targetFollow', 'mutual-searchFollow', 'mutual-unfollow']
  const local = { xrcTaskSchedule: {
    enabled: true, strategyVersion: 4, current: '', workTabId: 11, startedAt: 0,
    priorityOrderVersion: 1, followBackNightVersion: 1, likeDetectionVersion: 2, replyRiskVersion: 1,
    cautiousQueueVersion: 1,
    rules: { poster: { enabled: true } },
    items: { poster: { resumeAt: now + 60000 }, ...Object.fromEntries(otherModes.map((mode) => [mode, { manualStopped: true }])) },
  }, xrcPluginRuntime: { tasks: {}, flow: { phase: 'running' } } }
  const session = { xrcTaskTabs: {} }
  const opened = []
  const started = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (id !== 11) throw new Error('closed'); return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage(id, message) { started.push({ id, message }); return { ok: true, phase: 'running' } },
      async update() {},
      async create(options) { opened.push(options); throw new Error('unexpected new tab') },
      async remove(id) { opened.push({ removed: id }) },
    },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, '')
    assert.equal(local.xrcTaskSchedule.workTabId, 11)
    assert.deepEqual(opened, [])
    clock += 60000
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, 'poster')
    assert.equal(local.xrcTaskSchedule.workTabId, 11)
    assert.ok(started.some(({ id, message }) => id === 11 && message.type === 'xrc-task-start' && message.mode === 'poster'))
    assert.deepEqual(opened, [])
  } finally {
    globalThis.chrome = previousChrome
    Date.now = previousDateNow
  }
})

test('a schedule with a lost tab reference adopts a previously owned X tab', async () => {
  const previousChrome = globalThis.chrome
  const otherModes = ['kol', 'article', 'prune-posts', 'prune-replies', 'poster-x', 'timeline', 'notifications', 'likes-posts', 'likes-replies', 'poster-premium', 'mutual-followBack', 'mutual-targetFollow', 'mutual-unfollow']
  const local = { xrcTaskSchedule: {
    enabled: true, strategyVersion: 4, accountHandle: 'tuaran', current: '', workTabId: 0,
    priorityOrderVersion: 1, followBackNightVersion: 1, likeDetectionVersion: 2, replyRiskVersion: 1,
    cautiousQueueVersion: 1,
    rules: { poster: { enabled: true } },
    items: { poster: {}, ...Object.fromEntries(otherModes.map((mode) => [mode, { manualStopped: true }])) },
  }, xrcPluginRuntime: { tasks: {}, flow: { phase: 'running' } } }
  const session = { xrcTaskTabs: {} }
  const opened = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async query() { return [{ id: 11, windowId: 1, active: true, url: 'https://x.com/home' }] },
      async get(id) { if (id !== 11) throw new Error('closed'); return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage(id, message) {
        assert.equal(id, 11)
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'timeline', phase: '', accountHandle: 'tuaran', scheduleEnabled: true, owned: true }
        if (message.type === 'xrc-task-start') return { ok: true, phase: 'running' }
        throw new Error(`unexpected ${message.type}`)
      },
      async create(options) { opened.push(options); throw new Error('unexpected new tab') },
    },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, 'poster')
    assert.equal(local.xrcTaskSchedule.workTabId, 11)
    assert.deepEqual(opened, [])
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('clicking a posting cooldown never marks the scheduled task as manually stopped', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const toggle = source.match(/  async function onPosterToggle\(\{ scheduledStart = false, requestedMode = "" \} = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(toggle)
  const state = { poster: { running: true, riskCooldownUntil: Date.now() + 60000, status: '' } }
  const actions = []
  const context = vm.createContext({
    state,
    keepSpectatorOnOwner: async () => false,
    posterTaskKey: () => 'poster', posterKindFromMode: () => 'normal', currentTaskKey: () => 'poster', validTaskKey: () => '',
    stopScheduledWaitingTask: async () => false,
    postApi: { stop() { actions.push('stopped') } },
    sendExtensionMessage() { actions.push('manual-stop') },
    renderPanel() {},
    Date,
  })
  vm.runInContext(`${toggle}\nglobalThis.toggle = onPosterToggle`, context)
  await context.toggle()
  assert.deepEqual(actions, [])
  assert.match(state.poster.status, /冷却中，到期后自动重试/)
  assert.match(source, /formatUserStateAction\(USER_STATE_LABELS\.waiting, "冷却后自动重试"\)/)
})

test('full flow starts one shared execution tab and keeps all eight tasks in one schedule', async () => {
  const session = {}
  const local = {}
  const opened = []
  const focused = []
  const stopped = []
  const liveTabs = new Map([[5, { id: 5, windowId: 1, url: 'https://x.com/home' }]])
  let nextTabId = 100
  globalThis.chrome = {
    storage: {
      session: {
        async get(key) { return { [key]: session[key] } },
        async set(value) { Object.assign(session, value) },
      },
      local: {
        async get(key) { return { [key]: local[key] } },
        async set(value) { Object.assign(local, value) },
      },
    },
    tabs: {
      async query() { return [...liveTabs.values()] },
      async get(id) {
        if (!liveTabs.has(id)) throw new Error('tab closed')
        return liveTabs.get(id)
      },
      async sendMessage(id, message) {
        stopped.push({ id, message })
        if (message.type === 'xrc-task-start') return { ok: true, phase: 'running' }
        if (message.type === 'xrc-task-suspend') return { ok: true }
        return { ok: true }
      },
      async create({ url }) {
        const id = ++nextTabId
        const tab = { id, windowId: 1, url }
        liveTabs.set(id, tab)
        opened.push(url)
        return tab
      },
      async update(id, options) {
        focused.push({ id, options })
        const tab = liveTabs.get(id)
        if (tab && options?.url) tab.url = options.url
      },
      async remove(id) { liveTabs.delete(id) },
    },
    windows: {
      async create({ url }) {
        const id = ++nextTabId
        const tab = { id, windowId: id, url }
        liveTabs.set(id, tab)
        opened.push(url)
        return { id, tabs: [tab] }
      },
      async update(id) { focused.push({ windowId: id }) },
    },
  }
  try {
    await background.openAllTasks({ tab: { id: 5, windowId: 1, url: 'https://x.com/home' } }, 'Tuaran')
    assert.equal(opened.length, 0, 'start-all must reuse the panel tab instead of opening new windows')
    assert.equal(local.xrcTaskSchedule.strategyVersion, 4)
    assert.equal(local.xrcTaskSchedule.workTabId, 5)
    assert.equal(Object.values(session.xrcTaskTabs)[0], 5)
    assert.ok(!focused.some((entry) => entry.options?.active || entry.windowId), 'scheduler start must not steal focus')
    const tabs = session.xrcTaskTabs
    const activeMode = local.xrcTaskSchedule.current
    assert.ok(activeMode)
    // 开局队列里评论回复排在最前，不再因为关注未满 300 或精品档位插到评论前面。
    assert.equal(activeMode, 'notifications')
    assert.ok(
      stopped.some(({ message }) => message.type === 'xrc-task-start' && message.mode === activeMode)
      || focused.some((entry) => String(entry.options?.url || '').includes(`xrcAssistant=${activeMode}`)),
    )
    local.xrcPluginRuntime = {
      tasks: Object.fromEntries(Object.entries(tabs).map(([mode, tabId]) => [mode, { tabId, phase: 'running' }])),
      flow: { phase: 'running' },
    }
    await background.pauseAllTasks()
    assert.ok(stopped.some(({ message }) => message.type === 'xrc-flow-stop'))
    assert.equal(local.xrcTaskSchedule.enabled, false)
    assert.equal(local.xrcPluginRuntime.flow.phase, 'paused')
    assert.deepEqual(local.xrcPluginRuntime.tasks, {})
    await background.updatePluginRuntime({ mode: activeMode, active: true, phase: 'running' }, { tab: { id: tabs[activeMode] } })
    assert.equal(local.xrcPluginRuntime.flow.phase, 'paused')
    assert.deepEqual(local.xrcPluginRuntime.tasks, {})
    local.xrcPluginRuntime.flow = { phase: 'paused', updatedAt: Date.now() - 30000 }
    await background.updatePluginRuntime({ mode: activeMode, active: true, phase: 'running' }, { tab: { id: tabs[activeMode] } })
    assert.equal(local.xrcPluginRuntime.flow.phase, 'running')
    assert.equal(local.xrcPluginRuntime.tasks[activeMode].phase, 'running')
    assert.ok(stopped.some(({ id, message }) => id === tabs[activeMode] && message.type === 'xrc-flow-stop'))
  } finally {
    delete globalThis.chrome
  }
})

test('legacy task windows are consolidated only after the other task confirms suspension', async () => {
  // Freeze outside 精品发帖档位 windows so tick keeps the running comment task.
  const now = Date.parse('2026-10-28T03:00:00.000Z')
  const RealDate = Date
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
  }
  const session = { xrcTaskTabs: { timeline: 11, notifications: 22 } }
  const local = { xrcPluginRuntime: { tasks: {
    timeline: { tabId: 11, phase: 'running', updatedAt: now },
    notifications: { tabId: 22, phase: 'running', updatedAt: now },
  }, flow: { phase: 'running' } } }
  const live = new Map([[11, { id: 11, windowId: 1, url: 'https://x.com/home' }], [22, { id: 22, windowId: 2, url: 'https://x.com/notifications' }]])
  const order = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value); if (value.xrcTaskSchedule) order.push('saved') } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (!live.has(id)) throw new Error('closed'); return live.get(id) },
      async sendMessage(id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: id === 11 ? 'timeline' : 'notifications', phase: 'running' }
        if (message.type === 'xrc-task-suspend') { order.push('suspended'); return { ok: true } }
        throw new Error('unexpected message')
      },
      async remove(id) { assert.equal(order.at(-1), 'suspended'); live.delete(id); order.push('closed') },
    },
  }
  try {
    await background.openAllTasks(null, 'tuaran')
    assert.deepEqual([...live.keys()], [22])
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.equal(local.xrcTaskSchedule.workTabId, 22)
    assert.deepEqual(session.xrcTaskTabs, { notifications: 22 })
    assert.ok(local.xrcTaskSchedule.items.timeline.resumeAt >= now)
  } finally {
    globalThis.Date = RealDate
    delete globalThis.chrome
  }
})

test('a legacy task that cannot confirm suspension keeps its window and stops migration', async () => {
  const now = Date.now()
  const session = { xrcTaskTabs: { timeline: 11, notifications: 22 } }
  const local = { xrcPluginRuntime: { tasks: {
    timeline: { tabId: 11, phase: 'running', updatedAt: now },
    notifications: { tabId: 22, phase: 'running', updatedAt: now },
  }, flow: { phase: 'running' } } }
  const removed = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { return { id, windowId: id, url: 'https://x.com/home' } },
      async sendMessage(id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: id === 11 ? 'timeline' : 'notifications', phase: 'running' }
        return { ok: false, error: 'busy' }
      },
      async remove(id) { removed.push(id) },
    },
  }
  try {
    await assert.rejects(background.openAllTasks(null, 'tuaran'), /尚未安全停止/)
    assert.deepEqual(removed, [])
    assert.equal(local.xrcTaskSchedule.enabled, false)
  } finally { delete globalThis.chrome }
})

test('an empty follow-back pass rotates to the next task and stores a zero-action day', async () => {
  const local = {}
  const previousChrome = globalThis.chrome
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: local[key] } },
    async set(value) { Object.assign(local, value) },
  } } }
  try {
    const plan = {
      enabled: true,
      current: 'mutual-followBack',
      startedAt: 1000,
      accountHandle: 'tuaran',
      queue: ['mutual-followBack', 'notifications', 'timeline'],
      rules: {},
      items: { 'mutual-followBack': { reloadAttempts: 1, lastStartError: '旧的启动错误' } },
    }
    const now = Date.parse('2026-12-09T00:30:00.000Z')
    const finished = await background.finishTerminalTask(plan, 'mutual-followBack', '粉丝列表没有可回关对象，本次结束', now)
    assert.equal(finished.current, '')
    assert.equal(finished.queue[0], 'notifications')
    assert.equal(finished.queue.at(-1), 'mutual-followBack')
    assert.equal(finished.items['mutual-followBack'].resumeAt, now + 5 * 60 * 1000)
    assert.equal(finished.items['mutual-followBack'].reloadAttempts, 0)
    assert.equal(background.dueTaskModes(finished, now)[0], 'notifications')
    assert.equal(local.xrcDailyReports[0].accountHandle, 'tuaran')
    assert.equal(local.xrcDailyReports[0].date, '2026-12-09')
    assert.equal(local.xrcDailyReports[0].zeroAction, true)
    assert.equal(local.xrcDailyReports[0].counts.followBacks, 0)
    assert.equal(local.xrcDailyReports[0].counts.comments, 0)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a failed start keeps a schedule that was already on', async () => {
  const now = Date.now()
  const session = { xrcTaskTabs: { timeline: 11, notifications: 22 } }
  const local = {
    xrcTaskSchedule: { enabled: true, accountHandle: 'tuaran', items: {}, rules: {} },
    xrcPluginRuntime: { tasks: {
      timeline: { tabId: 11, phase: 'running', updatedAt: now },
      notifications: { tabId: 22, phase: 'running', updatedAt: now },
    }, flow: { phase: 'running' } },
  }
  const removed = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { return { id, windowId: id, url: 'https://x.com/home' } },
      async sendMessage(id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: id === 11 ? 'timeline' : 'notifications', phase: 'running' }
        return { ok: false, error: 'busy' }
      },
      async remove(id) { removed.push(id) },
    },
  }
  try {
    await assert.rejects(background.openAllTasks(null, 'tuaran'), /尚未安全停止/)
    assert.deepEqual(removed, [])
    assert.equal(local.xrcTaskSchedule.enabled, true)
  } finally { delete globalThis.chrome }
})

test('a waiting comment saves its deadline before the shared tab switches tasks', async () => {
  const firstId = 101
  const session = { xrcTaskTabs: { timeline: firstId } }
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, accountHandle: 'tuaran', current: 'timeline',
      workTabId: firstId, startedAt: Date.now(), items: {},
      rules: { 'poster-premium': { enabled: false }, notifications: { enabled: false } },
    },
    xrcPluginRuntime: { flow: { phase: 'running', updatedAt: Date.now() }, tasks: {
      timeline: { tabId: firstId, phase: 'paused', waitUntil: Date.now() + 3600000, detail: 'X 次数限制', updatedAt: Date.now() },
    } },
  }
  const tabs = new Map([[firstId, { id: firstId, windowId: firstId, url: 'https://x.com/home' }]])
  const order = []
  let nextId = 100
  globalThis.chrome = {
    storage: {
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value); if (value.xrcTaskSchedule) order.push('saved') } },
    },
    tabs: {
      async query() { return [...tabs.values()] },
      async get(id) { if (!tabs.has(id)) throw new Error('closed'); return tabs.get(id) },
      async sendMessage(id, message) { return message.type === 'xrc-task-suspend' ? { ok: true } : { ok: true, mode: 'timeline', phase: 'paused', waitUntil: Date.now() + 3600000 } },
      async update(id, options) {
        if (options.url) {
          assert.ok(local.xrcTaskSchedule.items.timeline?.resumeAt > Date.now())
          order.push('navigated')
          tabs.set(id, { ...tabs.get(id), url: options.url })
        }
      },
      async remove(id) { order.push('closed'); tabs.delete(id) },
    },
    windows: { async create({ url }) { const id = ++nextId; const tab = { id, windowId: id, url }; tabs.set(id, tab); return { id, tabs: [tab] } } },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, 'kol')
    assert.ok(local.xrcTaskSchedule.items.timeline.resumeAt > Date.now())
    assert.ok(order.includes('navigated'))
    assert.equal(tabs.has(firstId), true)
    assert.equal(session.xrcTaskTabs.kol, firstId)
  } finally {
    delete globalThis.chrome
  }
})

test('one confirmed comment keeps the tab until the full run enters its next-cycle wait', async () => {
  const now = Date.parse('2026-10-28T03:00:00.000Z')
  const RealDate = Date
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
  }
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 11, startedAt: now - 5000, sliceSeconds: 30,
      items: {
        timeline: { sliceActions: 0 },
        notifications: { manualStopped: true },
        'likes-posts': { manualStopped: true }, 'likes-replies': { manualStopped: true },
        'mutual-unfollow': { manualStopped: true }, 'mutual-followBack': { manualStopped: true },
        poster: { manualStopped: true }, 'poster-premium': { manualStopped: true },
      },
    },
    xrcPluginRuntime: { tasks: { timeline: { tabId: 11, phase: 'running', updatedAt: now } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { timeline: 11 } }
  const suspended = []
  let probePhase = 'running'
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (id !== 11) throw new Error('closed'); return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage(id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'timeline', phase: probePhase, waitUntil: probePhase === 'paused' ? now + 60000 : 0 }
        if (message.type === 'xrc-task-suspend') { suspended.push(message.reason); return { ok: true } }
        if (message.type === 'xrc-task-start') return { ok: true }
        return { ok: true }
      },
      async update() {},
      async create() { return { id: 12, windowId: 1 } },
    },
    windows: { async update() {}, async create({ url }) { return { id: 2, tabs: [{ id: 12, url }] } } },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    await background.noteScheduledAction({ task: 'timeline-reply', result: 'success' })
    assert.equal(local.xrcTaskSchedule.current, 'timeline')
    assert.deepEqual(suspended, [])
    probePhase = 'paused'
    await background.runTaskSchedule()
    assert.ok(suspended.some((reason) => /本次计划已完成|等待冷却/.test(reason)))
    assert.equal(local.xrcTaskSchedule.current, 'kol')
    assert.ok(local.xrcTaskSchedule.items.timeline.resumeAt >= now + 60000)
  } finally {
    globalThis.Date = RealDate
    delete globalThis.chrome
  }
})

test('confirming an immediate post start safely preempts a running comment task', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const otherModes = ['notifications', 'likes-posts', 'likes-replies', 'poster-premium', 'mutual-followBack', 'mutual-targetFollow', 'mutual-unfollow']
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 11, startedAt: now - 1000,
      items: { timeline: {}, poster: { resumeAt: now + 30 * 60000 }, ...Object.fromEntries(otherModes.map((mode) => [mode, { manualStopped: true }])) },
    },
    xrcPluginRuntime: { tasks: { timeline: { tabId: 11, phase: 'running', updatedAt: now } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { timeline: 11 } }
  const tab = { id: 11, windowId: 1, url: 'https://x.com/home' }
  const actions = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { assert.equal(id, 11); return tab },
      async sendMessage(id, message) {
        assert.equal(id, 11)
        actions.push(message.type)
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'timeline', phase: 'running' }
        if (message.type === 'xrc-task-suspend') return { ok: true }
        if (message.type === 'xrc-task-start') return { ok: true, phase: 'running' }
        throw new Error(`unexpected ${message.type}`)
      },
      async update(id, options) { assert.equal(id, 11); if (options.url) tab.url = options.url; actions.push(options.active ? 'active-tab' : 'navigate') },
      async create() { throw new Error('must reuse the shared tab') },
    },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    const result = await background.markManualTaskStart('poster')
    assert.equal(result.ok, true)
    assert.equal(result.assigned, true)
    assert.equal(local.xrcTaskSchedule.current, 'poster')
    assert.ok(actions.indexOf('xrc-task-suspend') >= 0)
    assert.ok(actions.includes('navigate') || actions.includes('xrc-task-start'))
    assert.ok(actions.includes('active-tab'))
    assert.ok(actions.indexOf('xrc-task-suspend') < Math.max(actions.indexOf('navigate'), actions.indexOf('xrc-task-start')))
    assert.equal(local.xrcTaskSchedule.items.poster.manualRequestedAt, 0)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('shared exec tab stores pending launch before navigating to X', async () => {
  const previousChrome = globalThis.chrome
  const session = {}
  const local = { xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: '', workTabId: 0, items: {} } }
  const liveTabs = new Map()
  let nextTabId = 40
  const created = []
  const updates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: {
        async get(key) { return key in session ? { [key]: session[key] } : {} },
        async set(value) { Object.assign(session, value) },
      },
    },
    tabs: {
      async get(id) { if (!liveTabs.has(id)) throw new Error('missing'); return liveTabs.get(id) },
      async create({ url, active }) {
        const id = ++nextTabId
        const tab = { id, windowId: 1, url, active: Boolean(active) }
        liveTabs.set(id, tab)
        created.push({ id, url })
        return tab
      },
      async update(id, options) {
        updates.push({ id, ...options })
        const tab = liveTabs.get(id)
        if (tab && options.url) tab.url = options.url
      },
      async sendMessage() { return { ok: true, phase: 'running' } },
    },
    windows: { async update() {} },
  }
  try {
    const result = await background.focusTaskTab('timeline', null, { start: true, activate: false })
    assert.equal(created[0]?.url, 'about:blank')
    assert.ok(session[`xrcPendingTab:${result.tabId}`]?.start)
    assert.equal(session[`xrcPendingTab:${result.tabId}`].mode, 'timeline')
    assert.ok(updates.some((entry) => entry.id === result.tabId && /xrcStart=1/.test(entry.url || '')))
    assert.equal(local.xrcTaskSchedule.workTabId, result.tabId)

    local.xrcTaskSchedule.workTabId = 0
    local.xrcTaskSchedule.current = 'notifications'
    const opened = await background.focusTaskTab('notifications', null, { start: false })
    assert.equal(created.at(-1)?.url, 'about:blank')
    assert.equal(local.xrcTaskSchedule.workTabId, opened.tabId)
    assert.ok(updates.some((entry) => entry.id === opened.tabId && entry.active === true))
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a failed page launch releases the current slot and records a retry', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const modes = ['timeline', 'notifications', 'likes-posts', 'likes-replies', 'mutual-unfollow', 'mutual-followBack', 'poster', 'poster-premium']
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'likes-posts', workTabId: 41, startedAt: now - 3000,
      likeDetectionVersion: 2, replyRiskVersion: 1,
      rules: Object.fromEntries(modes.map((mode) => [mode, { enabled: mode === 'likes-posts' }])),
      items: { 'likes-posts': {} },
    },
    xrcPluginRuntime: { tasks: { 'likes-posts': { tabId: 41, phase: 'starting', updatedAt: now } }, flow: { phase: 'running' } },
  }
  globalThis.chrome = {
    storage: { local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } } },
    tabs: { async get(id) { if (id === 41) return { id, url: 'https://x.com/home' }; throw new Error('missing') }, async remove() {} },
    alarms: { async create() {}, async clear() {} },
  }
  try {
    const result = await background.failScheduledStart('likes-posts', 41, '缺少模型配置')
    assert.equal(result.ok, true)
    assert.equal(local.xrcTaskSchedule.current, '')
    assert.ok(local.xrcTaskSchedule.items['likes-posts'].resumeAt > now)
    assert.match(local.xrcTaskSchedule.items['likes-posts'].reason, /缺少模型配置/)
    assert.equal(local.xrcPluginRuntime.tasks['likes-posts'], undefined)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('background accepts an in-page start only after a running phase is confirmed', async () => {
  const previousChrome = globalThis.chrome
  let phase = 'starting'
  globalThis.chrome = { tabs: { async sendMessage(_id, message) {
    assert.equal(message.type, 'xrc-task-start')
    return { ok: true, phase }
  } } }
  try {
    await assert.rejects(background.tryInPageTaskStart(41, 'likes-posts'), /未获确认/)
    phase = 'running'
    assert.equal((await background.tryInPageTaskStart(41, 'likes-posts')).phase, 'running')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a manual reply start switches past another task that is still confirming startup', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: 'likes-posts', workTabId: 11, startedAt: now - 10000,
      items: { notifications: { manualRequestedAt: now, resumeAt: 0 }, 'likes-posts': {} } },
    xrcPluginRuntime: { tasks: { 'likes-posts': { tabId: 11, phase: 'starting', updatedAt: now } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { 'likes-posts': 11 } }
  const messages = []
  const updates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage(_id, message) {
        messages.push(message.type)
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'likes-posts', phase: 'starting' }
        if (message.type === 'xrc-task-suspend') return { ok: true }
        return { ok: true }
      },
      async update(id, update) { updates.push({ id, update }); return { id, windowId: 1, url: update.url || 'https://x.com/home' } },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.ok(messages.includes('xrc-task-suspend'))
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.ok(updates.some(({ update }) => /\/notifications/.test(update.url || '')))
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a brief probe timeout does not close the single shared tab', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 11, startedAt: now - 60000, items: {
      notifications: { manualStopped: true },
      'likes-posts': { blocked: true }, 'likes-replies': { blocked: true },
      'mutual-unfollow': { blocked: true }, 'mutual-followBack': { blocked: true }, poster: { blocked: true },
    } },
    xrcPluginRuntime: { tasks: { timeline: { tabId: 11, phase: 'running', updatedAt: now } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { timeline: 11 } }
  const removed = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (id !== 11) throw new Error('closed'); return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage() { throw new Error('content unresponsive') },
      async remove(id) { removed.push(id) },
      async update() {},
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.workTabId, 11)
    assert.equal(removed.length, 0)
    assert.equal(local.xrcTaskSchedule.current, 'timeline')
    assert.equal(local.xrcPluginRuntime.tasks.timeline.phase, 'unknown')
    assert.ok(Number(local.xrcPluginRuntime.tasks.timeline.unknownSince) > 0)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('probe unknownSince is persisted so grace can accumulate across schedule ticks', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 11, startedAt: now - 40_000,
      items: {
        notifications: { manualStopped: true },
        'likes-posts': { blocked: true }, 'likes-replies': { blocked: true },
        'mutual-unfollow': { blocked: true }, 'mutual-followBack': { blocked: true }, poster: { blocked: true },
      },
    },
    xrcPluginRuntime: { tasks: { timeline: { tabId: 11, phase: 'running', updatedAt: now } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { timeline: 11 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (id !== 11) throw new Error('closed'); return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage() { throw new Error('content unresponsive') },
      async update() {},
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    const firstUnknownSince = Number(local.xrcPluginRuntime.tasks.timeline.unknownSince)
    assert.ok(firstUnknownSince > 0)
    assert.equal(local.xrcPluginRuntime.tasks.timeline.phase, 'unknown')
    assert.equal(local.xrcTaskSchedule.current, 'timeline')
    await background.runTaskSchedule()
    assert.equal(Number(local.xrcPluginRuntime.tasks.timeline.unknownSince), firstUnknownSince)
    assert.equal(local.xrcTaskSchedule.current, 'timeline')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('sustained unknown recovers on the same shared tab without closing it', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'notifications', workTabId: 77, startedAt: now - 180000,
      items: {
        notifications: { resumeAt: now - 1, reason: '执行未确认，已保留当前页签并等待安全重试' },
        timeline: { manualStopped: true },
        'likes-posts': { blocked: true }, 'likes-replies': { blocked: true },
        'mutual-unfollow': { blocked: true }, 'mutual-followBack': { blocked: true }, poster: { blocked: true },
      },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 77, phase: 'unknown', unknownSince: now - 100000, updatedAt: now - 100000 } },
      flow: { phase: 'running' },
    },
  }
  const session = { xrcTaskTabs: { notifications: 77 } }
  const removed = []
  const starts = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: {
        async get(key) { return key in session ? { [key]: session[key] } : {} },
        async set(value) { Object.assign(session, value) },
      },
    },
    tabs: {
      async get(id) {
        if (id === 77) return { id, windowId: 1, url: 'https://x.com/notifications' }
        throw new Error('missing')
      },
      async remove(id) { removed.push(id) },
      async update() {},
      async sendMessage(id, message) {
        if (message.type === 'xrc-task-start') {
          starts.push(id)
          return { ok: true, phase: 'running' }
        }
        if (message.type === 'xrc-task-state-probe') return null
        return null
      },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.deepEqual(removed, [])
    assert.equal(local.xrcTaskSchedule.workTabId, 77)
    assert.deepEqual(starts, [77])
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.equal(local.xrcPluginRuntime.tasks.notifications.phase, 'running')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a never-started shared tab is reloaded in place after the boot grace', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 11, startedAt: now - 95_000,
      items: {
        notifications: { manualStopped: true },
        'likes-posts': { blocked: true }, 'likes-replies': { blocked: true },
        'mutual-unfollow': { blocked: true }, 'mutual-followBack': { blocked: true }, poster: { blocked: true },
      },
    },
    xrcPluginRuntime: {
      tasks: { timeline: { tabId: 11, phase: 'starting', updatedAt: now - 95_000 } },
      flow: { phase: 'running' },
    },
  }
  const session = { xrcTaskTabs: { timeline: 11 } }
  const updates = []
  const removed = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (id !== 11) throw new Error('closed'); return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage(id, message) {
        if (message.type === 'xrc-task-start') return null
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'timeline', phase: 'starting' }
        return null
      },
      async update(id, update) { updates.push(update) },
      async remove(id) { removed.push(id) },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.deepEqual(removed, [])
    assert.equal(local.xrcTaskSchedule.workTabId, 11)
    assert.equal(local.xrcTaskSchedule.current, 'timeline')
    assert.ok(session['xrcPendingTab:11']?.start)
    assert.ok(updates.some((entry) => /xrcStart=1/.test(entry.url || '') && entry.autoDiscardable === false && entry.active !== true))
    assert.match(local.xrcTaskSchedule.items.timeline.reason, /已重启 1 次/)
    assert.match(local.xrcTaskSchedule.items.timeline.reason, /同一页签重新装载/)
    assert.equal(local.xrcTaskSchedule.items.timeline.reloadAttempts, 1)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('three unconfirmed reloads rebuild the start request on the resident tab', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, replyRiskVersion: 2, current: 'notifications', workTabId: 11, startedAt: now - 95_000,
      items: {
        notifications: { reloadAttempts: 3, lastStartError: '执行页没有回报启动结果' },
        timeline: { blocked: true }, kol: { blocked: true },
        'likes-posts': { blocked: true }, 'likes-replies': { blocked: true },
        'mutual-followBack': { blocked: true }, 'mutual-targetFollow': { blocked: true },
      },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 11, phase: 'starting', updatedAt: now - 95_000 } },
      flow: { phase: 'running' },
    },
  }
  const updates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/notifications' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'notifications', phase: 'starting' }
        return null
      },
      async update(_id, update) { updates.push(update) },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.items.notifications.blocked, false)
    assert.ok(local.xrcTaskSchedule.items.notifications.reloadAttempts <= 1)
    assert.ok(local.xrcTaskSchedule.items.notifications.autoStartRecoveredAt > 0)
    // Notification replies run in a background tab and must not steal focus.
    assert.equal(updates.some((entry) => entry.active === true), false)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a start that already shows a platform limit is recorded as 系统超限 and is not reloaded', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, replyRiskVersion: 2, current: 'mutual-targetFollow', workTabId: 11, startedAt: now - 95_000,
      accountHandle: 'tarsixseveneig1',
      items: { 'mutual-targetFollow': { reloadAttempts: 1, lastStartError: '执行页没有回报启动结果' } },
    },
    xrcPluginRuntime: {
      tasks: { 'mutual-targetFollow': { tabId: 11, phase: 'starting', updatedAt: now - 95_000, detail: 'X 提示疑似自动化，当前关注任务等待后自动重试' } },
      flow: { phase: 'running' },
    },
  }
  const updates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage() { return { ok: true, mode: 'mutual-targetFollow', phase: 'starting', detail: 'X 提示疑似自动化，当前关注任务等待后自动重试' } },
      async update(_id, update) { updates.push(update) },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    await new Promise((resolve) => setTimeout(resolve, 30))
    const item = local.xrcTaskSchedule.items['mutual-targetFollow']
    assert.equal(item.blocked, true)
    assert.equal(item.reloadAttempts, 1)
    assert.match(item.reason, /^系统超限。X 提示疑似自动化/)
    assert.equal(updates.some((entry) => /followers|xrcAssistant=mutual-targetFollow/u.test(String(entry.url || ''))), false)
    const alerts = local[background.EXECUTION_ALERTS_KEY] || []
    const limitAlert = alerts.find((entry) => entry.task === 'mutual-targetFollow')
    assert.equal(limitAlert?.kind, 'rate-limit')
    assert.match(limitAlert?.message || '', /系统超限/)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a counted reload keeps its count while the page is idle during the boot hold', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, replyRiskVersion: 2, current: 'notifications', workTabId: 11,
      startedAt: now - 5_000,
      items: {
        notifications: { reloadAttempts: 1, resumeAt: now + 50_000, reason: '已重启 1 次，已在同一页签重新装载', lastStartError: '执行页没有回报启动结果' },
        timeline: { blocked: true }, kol: { blocked: true },
        'likes-posts': { blocked: true }, 'likes-replies': { blocked: true },
        'mutual-followBack': { blocked: true }, 'mutual-targetFollow': { blocked: true },
      },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 11, phase: 'starting', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  const updates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/notifications' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'notifications', phase: '', idle: true, detail: '执行页已打开，回复循环还没开始' }
        return null
      },
      async update(_id, update) { updates.push(update) },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(updates.some((entry) => entry.url), false)
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.equal(local.xrcTaskSchedule.items.notifications.reloadAttempts, 1)
    assert.match(local.xrcTaskSchedule.items.notifications.reason, /已重启 1 次/)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a page reload during start confirmation increments the restart count', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, replyRiskVersion: 2, current: 'notifications', workTabId: 11, startedAt: now - 12_000,
      items: {
        notifications: { reloadAttempts: 0 },
        timeline: { blocked: true }, kol: { blocked: true },
      },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 11, phase: 'running', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: { async get() { return { id: 11 } }, async update() {} },
  }
  try {
    const noted = await background.noteUnconfirmedReload('notifications', 11)
    assert.equal(noted.reloadAttempts, 1)
    assert.equal(local.xrcTaskSchedule.items.notifications.reloadAttempts, 1)
    assert.match(local.xrcTaskSchedule.items.notifications.reason, /已重启 1 次/)
    assert.equal(local.xrcPluginRuntime.tasks.notifications.phase, 'starting')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a finished notification scan reports stopped instead of staying on 启动中', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, replyRiskVersion: 2, current: 'notifications', workTabId: 11, startedAt: now - 20_000,
      items: {
        notifications: { reloadAttempts: 1, lastStartError: '执行页没有回报启动结果' },
        timeline: { blocked: true }, kol: { blocked: true },
        'likes-posts': { blocked: true }, 'likes-replies': { blocked: true },
        'poster-mutual': { blocked: true }, 'mutual-searchFollow': { blocked: true },
        'mutual-followBack': { blocked: true }, 'mutual-targetFollow': { blocked: true },
      },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 11, phase: 'starting', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/notifications' } },
      async sendMessage() {
        return { ok: true, mode: 'notifications', phase: '', idle: true, detail: '已看完最近 4 小时 的回复，本次确认 1 条' }
      },
      async update() {},
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, '')
    assert.equal(local.xrcTaskSchedule.items.notifications.reloadAttempts, 0)
    assert.equal(local.xrcPluginRuntime.tasks.notifications.phase, 'stopped')
    assert.match(local.xrcPluginRuntime.tasks.notifications.detail, /已看完最近 4 小时/)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a running task with no new action or error for three minutes reloads the same tab', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const updates = []
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, replyRiskVersion: 2, priorityOrderVersion: 3, priorityScoreVersion: 4,
      current: 'timeline', workTabId: 11, startedAt: now - 4 * 60 * 1000,
      items: { timeline: { reloadAttempts: 0 } },
    },
    xrcPluginRuntime: {
      tasks: {
        timeline: {
          tabId: 11, phase: 'running', detail: '正在评论', waitUntil: 0,
          progressAt: now - background.STALL_RELOAD_MS - 1000, updatedAt: now - background.STALL_RELOAD_MS - 1000,
        },
      },
      flow: { phase: 'running' },
    },
  }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage() { return { ok: true, mode: 'timeline', phase: 'running', detail: '正在评论', waitUntil: 0 } },
      async update(id, info) { updates.push(info || {}); return { id } },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(updates.some((entry) => typeof entry.url === 'string' && entry.url.includes('x.com')), true)
    assert.equal(local.xrcTaskSchedule.items.timeline.reloadAttempts, 1)
    assert.match(local.xrcTaskSchedule.items.timeline.reason, /长时间没有动作或报错/)
    assert.equal(local.xrcTaskSchedule.current, 'timeline')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a manual page refresh reloads the occupied tab without spending an automatic retry', async () => {
  const previousChrome = globalThis.chrome
  const updates = []
  const reloads = []
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'timeline', workTabId: 11, startedAt: Date.now() - 1000,
      items: { timeline: { reloadAttempts: 2, reason: '长时间没有动作或报错，已刷新（2/3）' } },
    },
    xrcPluginRuntime: { tasks: {}, flow: { phase: 'running' } },
  }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/home' } },
      async update(id, info) { updates.push(info || {}); return { id } },
      async reload(id, info) { reloads.push({ id, info }) },
    },
  }
  try {
    const refreshed = await background.refreshOccupiedTaskPage('timeline', 11)
    assert.equal(refreshed.ok, true)
    assert.equal(reloads.length, 0)
    assert.match(updates[0]?.url || '', /xrcAssistant=timeline/)
    assert.match(updates[0]?.url || '', /xrcStart=1/)
    assert.equal(local.xrcTaskSchedule.current, 'timeline')
    assert.equal(local.xrcTaskSchedule.items.timeline.reloadAttempts, 2)
    assert.match(local.xrcTaskSchedule.items.timeline.reason, /已手动刷新页面，继续当前任务/)
    const rejected = await background.refreshOccupiedTaskPage('timeline', 12)
    assert.equal(rejected.ok, false)
    assert.equal(updates.length, 1)

    globalThis.chrome.tabs.get = async (id) => ({
      id,
      windowId: 1,
      url: 'https://x.com/home?xrcAssistant=timeline&xrcStart=1',
    })
    const samePage = await background.refreshOccupiedTaskPage('timeline', 11)
    assert.equal(samePage.ok, true)
    assert.equal(reloads.length, 1)
    assert.equal(reloads[0].id, 11)
    assert.equal(reloads[0].info?.bypassCache, true)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a follow page that already hit the rate limit skips instead of restarting', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const updates = []
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, replyRiskVersion: 2, priorityOrderVersion: 3, priorityScoreVersion: 4,
      current: 'mutual-targetFollow', workTabId: 11, startedAt: now - 20_000,
      items: {
        'mutual-targetFollow': { reloadAttempts: 1, lastStartError: '执行页没有回报启动结果' },
        notifications: { blocked: true }, timeline: { blocked: true }, kol: { blocked: true },
        'likes-posts': { blocked: true }, 'likes-replies': { blocked: true },
        'poster-mutual': { blocked: true }, 'mutual-searchFollow': { blocked: true },
        'mutual-followBack': { blocked: true },
      },
    },
    xrcPluginRuntime: {
      tasks: { 'mutual-targetFollow': { tabId: 11, phase: 'starting', updatedAt: now, detail: '已关注 1 人，X 提示超过限制，本次结束' } },
      flow: { phase: 'running' },
    },
  }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/someone/followers' } },
      async sendMessage() {
        return { ok: true, mode: 'mutual-targetFollow', phase: '', idle: true, detail: '已关注 1 人，X 提示超过限制，本次结束' }
      },
      async update(id, info) { updates.push(info || {}); return { id } },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(local.xrcTaskSchedule.current, '')
    assert.equal(updates.some((entry) => entry.url), false)
    assert.equal(local.xrcTaskSchedule.items['mutual-targetFollow'].reloadAttempts, 0)
    assert.match(local.xrcTaskSchedule.items['mutual-targetFollow'].reason, /超过限制，本次结束/)
    assert.ok(local.xrcTaskSchedule.items['mutual-targetFollow'].resumeAt >= now + 20 * 60 * 1000)
    assert.ok(local.xrcTaskSchedule.items['mutual-followBack'].resumeAt >= now + 20 * 60 * 1000)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a follow start reload recovers once on the same tab, then stops for the new-tab repair', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, replyRiskVersion: 2, priorityOrderVersion: 3, priorityScoreVersion: 4,
      current: 'mutual-targetFollow', workTabId: 11, startedAt: now - 5_000,
      items: { 'mutual-targetFollow': { reloadAttempts: 0 } },
    },
    xrcPluginRuntime: {
      tasks: { 'mutual-targetFollow': { tabId: 11, phase: 'running', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
  }
  try {
    const counted = await background.noteUnconfirmedReload('mutual-targetFollow', 11)
    assert.equal(counted.reloadAttempts, 1)
    assert.equal(local.xrcTaskSchedule.current, 'mutual-targetFollow')
    local.xrcTaskSchedule.items['mutual-targetFollow'].reloadAttempts = 3
    local.xrcPluginRuntime.tasks['mutual-targetFollow'].phase = 'starting'
    const recovered = await background.noteUnconfirmedReload('mutual-targetFollow', 11)
    assert.equal(recovered.recovered, true)
    const item = local.xrcTaskSchedule.items['mutual-targetFollow']
    assert.equal(item.blocked, false)
    assert.equal(item.reloadAttempts, 0)
    assert.ok(item.manualRequestedAt > 0)
    local.xrcTaskSchedule.current = 'mutual-targetFollow'
    local.xrcTaskSchedule.startedAt = Date.now()
    item.reloadAttempts = 3
    const again = await background.noteUnconfirmedReload('mutual-targetFollow', 11)
    assert.notEqual(again.recovered, true)
    assert.equal(local.xrcTaskSchedule.current, '')
    const stopped = local.xrcTaskSchedule.items['mutual-targetFollow']
    assert.equal(stopped.blocked, true)
    assert.match(stopped.reason, /^已重启 3 次，已跳过这项任务/)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a reload on another account does not count toward this account restart skip', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, replyRiskVersion: 2, priorityOrderVersion: 3, priorityScoreVersion: 4,
      restartAccountVersion: 1,
      accountHandle: 'alpha', current: 'mutual-targetFollow', workTabId: 11, startedAt: now - 5_000,
      items: { 'mutual-targetFollow': { reloadAttempts: 2, lastStartError: '执行页没有回报启动结果' } },
    },
    xrcPluginRuntime: {
      tasks: { 'mutual-targetFollow': { tabId: 11, phase: 'starting', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
  }
  try {
    const ignored = await background.noteUnconfirmedReload('mutual-targetFollow', 11, 'beta')
    assert.equal(ignored.ignored, true)
    assert.equal(local.xrcTaskSchedule.items['mutual-targetFollow'].reloadAttempts, 2)
    assert.equal(local.xrcTaskSchedule.items['mutual-targetFollow'].blocked, undefined)
    assert.equal(local.xrcTaskSchedule.current, 'mutual-targetFollow')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('an existing restart skip from another account is cleared once and does not stay blocked', async () => {
  const previousChrome = globalThis.chrome
  const stored = { xrcTaskSchedule: {
    enabled: false, current: '', accountHandle: 'beta', restartAccountVersion: 0,
    items: { 'mutual-targetFollow': { blocked: true, reloadAttempts: 3, reason: '已重启 3 次，已跳过这项任务' } },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.restartAccountVersion, 1)
    assert.equal(plan.items['mutual-targetFollow'].blocked, false)
    assert.equal(plan.items['mutual-targetFollow'].reloadAttempts, 0)
    assert.equal(plan.items['mutual-targetFollow'].reason, '')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a manually selected timeline task retries in-page during startup instead of waiting for the 90-second guard', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: 'timeline', manualFocusMode: 'timeline', workTabId: 11, startedAt: now - 5000,
      items: { timeline: { recoveryAttempts: 1, lastStartError: '上次未确认' } } },
    xrcPluginRuntime: { tasks: { timeline: { tabId: 11, phase: 'starting', updatedAt: now } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { timeline: 11 } }
  const starts = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'timeline', phase: 'starting' }
        if (message.type === 'xrc-task-start') { starts.push(message.mode); return { ok: true, phase: 'running' } }
        return null
      },
      async update() {},
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.deepEqual(starts, ['timeline'])
    assert.equal(local.xrcTaskSchedule.current, 'timeline')
    assert.equal(local.xrcTaskSchedule.items.timeline.recoveryAttempts, 0)
    assert.equal(local.xrcTaskSchedule.items.timeline.lastStartError, '')
    assert.equal(local.xrcPluginRuntime.tasks.timeline.phase, 'running')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('an immediate timeline start rejection records the reason and stops after three attempts', async () => {
  const previousChrome = globalThis.chrome
  const local = {
    xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: '', manualFocusMode: 'timeline', workTabId: 11,
      items: { timeline: { manualRequestedAt: Date.now() } } },
    xrcPluginRuntime: { tasks: {}, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { timeline: 11 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/home' } },
      async sendMessage(_id, message) { return message.type === 'xrc-task-start' ? { ok: false, error: '模型设置读取失败' } : null },
      async update() {},
    },
    windows: { async update() {} },
  }
  try {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      await background.runTaskSchedule()
      assert.equal(local.xrcTaskSchedule.current, '')
      assert.equal(local.xrcTaskSchedule.items.timeline.recoveryAttempts, attempt)
      assert.match(local.xrcTaskSchedule.items.timeline.lastStartError, /模型设置读取失败/)
      if (attempt < 3) local.xrcTaskSchedule.items.timeline.resumeAt = Date.now() - 1
    }
    assert.equal(local.xrcTaskSchedule.items.timeline.blocked, true)
    assert.equal(local.xrcTaskSchedule.items.timeline.resumeAt, 0)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a reply page that refuses to start keeps the failure count and stops after three attempts', async () => {
  const previousChrome = globalThis.chrome
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'notifications', manualFocusMode: 'notifications', workTabId: 77,
      startedAt: Date.now() - 95_000,
      rules: {
        timeline: { enabled: false }, kol: { enabled: false },
        'likes-posts': { enabled: false }, 'likes-replies': { enabled: false },
        'mutual-followBack': { enabled: false }, 'mutual-targetFollow': { enabled: false },
      },
      items: { notifications: { manualRequestedAt: Date.now() } },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 77, phase: 'starting', updatedAt: Date.now() - 95_000 } },
      flow: { phase: 'running' },
    },
  }
  const session = { xrcTaskTabs: { notifications: 77 } }
  const updates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/notifications' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-start') return { ok: false, error: '没有可用的回复模型' }
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'notifications', phase: 'starting' }
        return null
      },
      async update(_id, update) { updates.push(update) },
    },
    windows: { async update() {} },
  }
  try {
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const schedule = local.xrcTaskSchedule
      schedule.current = 'notifications'
      schedule.startedAt = Date.now() - 95_000
      schedule.workTabId = 77
      schedule.items.notifications.resumeAt = Date.now() - 1
      local.xrcPluginRuntime.tasks.notifications = { tabId: 77, phase: 'starting', updatedAt: Date.now() - 95_000 }
      updates.length = 0
      await background.runTaskSchedule()
      const item = local.xrcTaskSchedule.items.notifications
      assert.equal(local.xrcTaskSchedule.current, '')
      assert.equal(item.recoveryAttempts, attempt)
      assert.match(item.lastStartError, /没有可用的回复模型/)
      assert.equal(updates.some((entry) => entry.url), false)
      if (attempt < 3) assert.equal(item.blocked, false)
    }
    const stopped = local.xrcTaskSchedule.items.notifications
    assert.equal(stopped.blocked, true)
    assert.equal(stopped.resumeAt, 0)
    assert.match(stopped.reason, /连续 3 次启动未确认/)
    assert.match(stopped.reason, /没有可用的回复模型/)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('redispatching an unconfirmed reply keeps the previous failure count', async () => {
  const previousChrome = globalThis.chrome
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: '', manualFocusMode: 'notifications', workTabId: 77,
      items: {
        notifications: {
          manualRequestedAt: Date.now(),
          recoveryAttempts: 1,
          lastStartError: '页内启动失败：没有可用的回复模型',
          resumeAt: Date.now() - 1,
        },
      },
      rules: {
        timeline: { enabled: false }, kol: { enabled: false },
        'likes-posts': { enabled: false }, 'likes-replies': { enabled: false },
        'mutual-followBack': { enabled: false }, 'mutual-targetFollow': { enabled: false },
      },
    },
    xrcPluginRuntime: { tasks: {}, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { notifications: 77 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { return { id, windowId: 1, url: 'https://x.com/notifications' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-start') return null
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'notifications', phase: '' }
        return null
      },
      async update() {},
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    const item = local.xrcTaskSchedule.items.notifications
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.equal(item.recoveryAttempts, 1)
    assert.match(item.lastStartError, /没有可用的回复模型/)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('an open idle notifications page starts comment replies without waiting out the boot grace', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'notifications', workTabId: 77, startedAt: now - 5000,
      rules: {
        timeline: { enabled: false }, kol: { enabled: false },
        'likes-posts': { enabled: false }, 'likes-replies': { enabled: false },
        'mutual-followBack': { enabled: false }, 'mutual-targetFollow': { enabled: false },
      },
      items: { notifications: {} },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 77, phase: 'starting', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  const session = { xrcTaskTabs: { notifications: 77 } }
  const starts = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get() { return { id: 77, windowId: 1, url: 'https://x.com/notifications' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-state-probe') {
          return { ok: true, mode: 'notifications', phase: '', idle: true, detail: '执行页已打开，回复循环还没开始' }
        }
        if (message.type === 'xrc-task-start') {
          starts.push(message.mode)
          return { ok: true, phase: 'running' }
        }
        return null
      },
      async update() {},
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.deepEqual(starts, ['notifications'])
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.equal(local.xrcPluginRuntime.tasks.notifications.phase, 'running')
    assert.equal(local.xrcTaskSchedule.items.notifications.recoveryAttempts, 0)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a booting notifications page keeps the start instead of dropping it', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'notifications', workTabId: 77, startedAt: now - 5000,
      rules: {
        timeline: { enabled: false }, kol: { enabled: false },
        'likes-posts': { enabled: false }, 'likes-replies': { enabled: false },
        'mutual-followBack': { enabled: false }, 'mutual-targetFollow': { enabled: false },
      },
      items: { notifications: {} },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 77, phase: 'starting', detail: '正在装载执行页', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  const updates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get() { return { id: 77, windowId: 1, url: 'https://x.com/notifications' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, booting: true }
        return null
      },
      async update(_id, update) { updates.push(update) },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(updates.some((entry) => entry.url), false)
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.equal(local.xrcPluginRuntime.tasks.notifications.phase, 'starting')
    assert.equal(local.xrcPluginRuntime.tasks.notifications.booting, true)
    assert.equal(local.xrcTaskSchedule.items.notifications.reloadAttempts || 0, 0)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a default timeline probe does not drop a notifications start on the notifications page', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'notifications', workTabId: 77, startedAt: now - 5000,
      rules: {
        timeline: { enabled: false }, kol: { enabled: false },
        'likes-posts': { enabled: false }, 'likes-replies': { enabled: false },
        'mutual-followBack': { enabled: false }, 'mutual-targetFollow': { enabled: false },
      },
      items: { notifications: {} },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 77, phase: 'starting', updatedAt: now } },
      flow: { phase: 'running' },
    },
  }
  const starts = []
  const updates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get() { return { id: 77, windowId: 1, url: 'https://x.com/notifications' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-state-probe') return { ok: true, mode: 'timeline', phase: '', idle: false }
        if (message.type === 'xrc-task-start') {
          starts.push(message.mode)
          return { ok: true, phase: 'running' }
        }
        return null
      },
      async update(_id, update) { updates.push(update) },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.deepEqual(starts, ['notifications'])
    assert.equal(updates.some((entry) => entry.url), false)
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.equal(local.xrcPluginRuntime.tasks.notifications.phase, 'running')
    assert.equal(local.xrcTaskSchedule.items.notifications.reloadAttempts || 0, 0)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a dropped notifications runtime row still starts an idle notifications page', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'notifications', workTabId: 77, startedAt: now - 8000,
      rules: {
        timeline: { enabled: false }, kol: { enabled: false },
        'likes-posts': { enabled: false }, 'likes-replies': { enabled: false },
        'mutual-followBack': { enabled: false }, 'mutual-targetFollow': { enabled: false },
      },
      items: { notifications: {} },
    },
    xrcPluginRuntime: { tasks: {}, flow: { phase: 'running' } },
  }
  const starts = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} }, async set() {} },
    },
    tabs: {
      async get() { return { id: 77, windowId: 1, url: 'https://x.com/notifications' } },
      async sendMessage(_id, message) {
        if (message.type === 'xrc-task-state-probe') {
          return { ok: true, mode: 'notifications', phase: '', idle: true, detail: '执行页已打开，回复循环还没开始' }
        }
        if (message.type === 'xrc-task-start') {
          starts.push(message.mode)
          return { ok: true, phase: 'running' }
        }
        return null
      },
      async update() {},
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.deepEqual(starts, ['notifications'])
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.equal(local.xrcPluginRuntime.tasks.notifications.phase, 'running')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('a briefly unresponsive likes task holds the shared tab without reloading', async () => {
  const previousChrome = globalThis.chrome
  const local = {
    xrcTaskSchedule: { enabled: true, strategyVersion: 4, current: 'likes-posts', workTabId: 22, startedAt: Date.now() - 60000, cursor: 1,
      items: { timeline: { manualStopped: true }, notifications: { manualStopped: true } } },
    xrcPluginRuntime: { tasks: { 'likes-posts': { tabId: 22, phase: 'running', updatedAt: Date.now() } }, flow: { phase: 'running' } },
  }
  const session = { xrcTaskTabs: { 'likes-posts': 22 } }
  const updates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) { if (id !== 22) throw new Error('closed'); return { id, windowId: 2, url: 'https://x.com/home' } },
      async sendMessage() { throw new Error('content unresponsive') },
      async update(id, update) { updates.push(update) },
    },
    windows: { async update() {} },
  }
  try {
    await background.runTaskSchedule()
    assert.equal(updates.length, 0)
    assert.equal(local.xrcTaskSchedule.current, 'likes-posts')
    assert.equal(local.xrcTaskSchedule.workTabId, 22)
    assert.equal(local.xrcPluginRuntime.tasks['likes-posts'].phase, 'unknown')
    assert.ok(Number(local.xrcPluginRuntime.tasks['likes-posts'].unknownSince) > 0)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('comment tasks share one growing cooldown and clear it together on success', async () => {
  const local = { xrcTaskSchedule: { enabled: true, current: '', cursor: 0, items: {}, replyRiskVersion: 2 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} } },
    },
    tabs: { async sendMessage() {} },
  }
  try {
    const replyModes = ['timeline', 'notifications', 'kol']
    for (let index = 1; index <= 4; index += 1) {
      const before = Date.now()
      const task = index % 3 === 1 ? 'timeline-reply' : index % 3 === 2 ? 'notification-reply' : 'kol-reply'
      await background.noteScheduledAction({ task, result: 'limited', errorCode: 'risk-blocked' })
      for (const mode of replyModes) {
        const item = local.xrcTaskSchedule.items[mode]
        assert.equal(item.blocked, false)
        assert.equal(item.limitedStreak, index)
        assert.ok(item.resumeAt >= before + Math.min(8, 2 ** (index - 1)) * 3600000)
        assert.match(item.reason, /评论三项共用/)
      }
    }
    await background.noteScheduledAction({ task: 'kol-reply', result: 'success' })
    for (const mode of replyModes) {
      assert.equal(local.xrcTaskSchedule.items[mode].limitedStreak, 0)
      assert.equal(local.xrcTaskSchedule.items[mode].resumeAt, 0)
    }
  } finally {
    delete globalThis.chrome
  }
})

test('text posts wait and retry after repeated risk blocks', async () => {
  const local = { xrcTaskSchedule: { enabled: true, current: '', items: {}, replyRiskVersion: 2, postRiskVersion: 1 } }
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get() { return {} } },
    },
    tabs: { async sendMessage() {} },
  }
  try {
    for (let index = 1; index <= 7; index += 1) {
      const before = Date.now()
      await background.noteScheduledAction({ task: 'tweet-post', result: 'limited', errorCode: 'risk-blocked' })
      const item = local.xrcTaskSchedule.items.poster
      const minutes = Math.min(60, index * 10)
      assert.equal(item.blocked, false)
      assert.equal(item.limitedStreak, index)
      assert.ok(item.resumeAt >= before + minutes * 60000)
      assert.ok(item.resumeAt < before + minutes * 60000 + 2000)
      assert.match(item.reason, new RegExp(`第 ${index} 次冷却后自动重试`))
    }
    await background.noteScheduledAction({ task: 'tweet-post', result: 'success' })
    assert.equal(local.xrcTaskSchedule.items.poster.limitedStreak, 0)
    assert.equal(local.xrcTaskSchedule.items.poster.resumeAt, 0)
    assert.equal(local.xrcTaskSchedule.items.poster.blocked, false)
  } finally {
    delete globalThis.chrome
  }
})

test('a blocked text post migrates back to an automatic cooldown that manual start cannot skip', async () => {
  const now = Date.now()
  const schedule = {
    enabled: true,
    current: '',
    replyRiskVersion: 2,
    items: { poster: { blocked: true, limitedStreak: 3, resumeAt: 0, reason: 'risk-blocked', manualRequestedAt: now } },
  }
  globalThis.chrome = { storage: { local: {
    async get() { return { xrcTaskSchedule: schedule } },
    async set(value) { Object.assign(schedule, value.xrcTaskSchedule) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.postRiskVersion, 1)
    assert.equal(plan.items.poster.blocked, false)
    assert.match(plan.items.poster.reason, /第 3 次冷却后自动重试/)
    assert.ok(plan.items.poster.resumeAt >= now + 30 * 60000)
    plan.rules.poster.enabled = true
    assert.ok(!background.dueTaskModes(plan, now).includes('poster'))
    const ordinaryWait = {
      ...plan,
      items: { ...plan.items, poster: { ...plan.items.poster, reason: '等待发帖' } },
    }
    assert.ok(background.dueTaskModes(ordinaryWait, now).includes('poster'))
    assert.equal(plan.items.poster.manualRequestedAt, now)
  } finally {
    delete globalThis.chrome
  }
})

test('execution alerts persist locally, deduplicate repeats, and do not change the schedule', async () => {
  const previousChrome = globalThis.chrome
  const local = { xrcTaskSchedule: { enabled: true, current: 'likes-posts', items: {} } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: local[key] } },
    async set(value) { Object.assign(local, value) },
  } } }
  try {
    await Promise.all([
      background.recordExecutionAlert({ task: 'community-share', kind: 'retry-exhausted', message: '找不到 Send', attempts: 24 }),
      background.recordExecutionAlert({ task: 'community-share', kind: 'retry-exhausted', message: '找不到 Send', attempts: 24 }),
      background.recordExecutionAlert({ task: 'timeline', kind: 'rate-limit', message: 'X 提示疑似自动化' }),
    ])
    const alerts = local[background.EXECUTION_ALERTS_KEY]
    assert.equal(alerts.length, 2)
    assert.equal(alerts.find((item) => item.task === 'community-share').count, 2)
    assert.equal(alerts.find((item) => item.task === 'community-share').attempts, 24)
    assert.equal(local.xrcTaskSchedule.current, 'likes-posts')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('manual comment focus retains shared risk cooling and lets another ready task run', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  let schedule = { enabled: false, current: '', replyRiskVersion: 2, manualFocusMode: 'timeline', items: {
    timeline: { manualRequestedAt: now - 1000, limitedStreak: 1, resumeAt: now + 10 * 60000, reason: 'X 提示疑似自动化，评论三项共用冷却' },
    notifications: { limitedStreak: 1, resumeAt: now + 10 * 60000, reason: 'X 提示疑似自动化，评论三项共用冷却' },
    kol: { limitedStreak: 1, resumeAt: now + 10 * 60000, reason: 'X 提示疑似自动化，评论三项共用冷却' },
    'likes-posts': {},
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: key === 'xrcTaskSchedule' ? schedule : undefined } },
    async set(value) { if (value.xrcTaskSchedule) schedule = value.xrcTaskSchedule },
  } }, alarms: { async create() {} } }
  try {
    await background.markManualTaskStart('timeline')
    assert.equal(schedule.items.timeline.resumeAt, now + 10 * 60000)
    assert.equal(schedule.items.timeline.manualRequestedAt, 0)
    assert.match(schedule.items.timeline.reason, /疑似自动化/)
    assert.equal(background.scheduledManualFocusMode(schedule, now), '')
    assert.ok(background.dueTaskModes({ ...schedule, enabled: true }, now).includes('likes-posts'))
    assert.ok(!background.dueTaskModes({ ...schedule, enabled: true }, now).includes('timeline'))
    assert.equal(background.scheduledManualFocusMode(schedule, now + 10 * 60000 + 1), 'timeline')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('old blocked comment tasks migrate once to a shared automatic cooldown', async () => {
  const local = { xrcTaskSchedule: { enabled: true, current: '', cursor: 0, items: {
    timeline: { blocked: true, limitedStreak: 3, reason: 'risk-blocked' },
    notifications: { blocked: true, limitedStreak: 2, reason: 'risk-blocked' },
  } } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: local[key] } },
    async set(value) { Object.assign(local, value) },
  } } }
  try {
    const before = Date.now()
    const plan = await background.readTaskSchedule()
    assert.equal(plan.replyRiskVersion, 2)
    for (const mode of ['timeline', 'notifications', 'kol']) {
      assert.equal(plan.items[mode].blocked, false)
      assert.equal(plan.items[mode].limitedStreak, 3)
      assert.ok(plan.items[mode].resumeAt >= before + 30 * 60000)
      assert.match(plan.items[mode].reason, /评论三项共用|自动重试/)
    }
    const deadline = plan.items.timeline.resumeAt
    assert.equal(plan.items.notifications.resumeAt, deadline)
    assert.equal(plan.items.kol.resumeAt, deadline)
    assert.equal((await background.readTaskSchedule()).items.timeline.resumeAt, deadline)
  } finally {
    delete globalThis.chrome
  }
})

test('stopping one task leaves other task tabs and the flow running', async () => {
  const previousChrome = globalThis.chrome
  const session = { xrcTaskTabs: { timeline: 11, poster: 22 } }
  const local = { xrcPluginRuntime: {
    tasks: { timeline: { tabId: 11, phase: 'running' }, poster: { tabId: 22, phase: 'running' } },
    flow: { phase: 'running' },
  } }
  const messages = []
  globalThis.chrome = {
    storage: {
      session: { async get(key) { return { [key]: session[key] } } },
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
    },
    tabs: {
      async get(id) { return { id } },
      async sendMessage(id, message) { messages.push({ id, message }) },
    },
  }
  try {
    const result = await background.stopAllTaskTabs('当前任务受限', { modes: ['timeline'], phase: 'stopped' })
    assert.deepEqual(messages.map(({ id }) => id), [11])
    assert.equal(result.runtime.flow.phase, 'running')
    assert.equal(result.runtime.tasks.timeline, undefined)
    assert.equal(result.runtime.tasks.poster.phase, 'running')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('pending task launch is consumed only by its assigned tab and destination', async () => {
  const sessionData = {}
  globalThis.chrome = {
    storage: {
      session: {
        async get(key) { return { [key]: sessionData[key] } },
        async set(value) { Object.assign(sessionData, value) },
        async remove(key) { delete sessionData[key] },
      },
    },
  }
  try {
    await background.rememberPendingLaunch('notifications', 'https://x.com/notifications', true, 22)
    await background.rememberPendingLaunch('timeline', 'https://x.com/home', true, 11)
    await background.rememberPendingLaunch('mutual-followBack', '/account/followers', true, 33)
    assert.equal(sessionData['xrcPendingTab:33'].path, '/account/followers')
    assert.equal((await background.consumePendingLaunch({ tab: { id: 11, url: 'https://x.com/notifications' } })).launch, null)
    assert.equal(sessionData['xrcPendingTab:11'].mode, 'timeline')
    assert.equal((await background.consumePendingLaunch({ tab: { id: 22, url: 'https://x.com/notifications' } })).launch.mode, 'notifications')
    assert.equal(sessionData['xrcPendingTab:22'], undefined)
    assert.equal((await background.consumePendingLaunch({ tab: { id: 11, url: 'https://x.com/home' } })).launch.mode, 'timeline')
  } finally {
    delete globalThis.chrome
  }
})

test('notifications pending launch survives X redirect to /notifications/mentions', async () => {
  const sessionData = {}
  globalThis.chrome = {
    storage: {
      session: {
        async get(key) { return { [key]: sessionData[key] } },
        async set(value) { Object.assign(sessionData, value) },
        async remove(key) { delete sessionData[key] },
      },
    },
  }
  try {
    assert.equal(background.onTaskPath('notifications', 'https://x.com/notifications/mentions'), true)
    assert.equal(background.onTaskPath('notifications', 'https://x.com/notifications/all'), true)
    assert.equal(background.onTaskPath('notifications', 'https://x.com/home'), false)
    await background.rememberPendingLaunch('notifications', 'https://x.com/notifications?xrcAssistant=notifications&xrcStart=1', true, 44)
    const consumed = await background.consumePendingLaunch({
      tab: { id: 44, url: 'https://x.com/notifications/mentions' },
      url: 'https://x.com/notifications/mentions',
    })
    assert.equal(consumed.launch?.mode, 'notifications')
    assert.equal(consumed.launch?.start, true)
    assert.equal(sessionData['xrcPendingTab:44'], undefined)
  } finally {
    delete globalThis.chrome
  }
})

test('unresponsive notifications on a redirected path restarts in-page instead of waiting forever', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const local = {
    xrcTaskSchedule: {
      enabled: true, strategyVersion: 4, current: 'notifications', workTabId: 55, startedAt: now - 95_000,
      items: {
        notifications: { resumeAt: now - 1, reason: '执行未确认，已保留当前页签并等待安全重试' },
        timeline: { manualStopped: true },
        'likes-posts': { blocked: true }, 'likes-replies': { blocked: true },
        'mutual-unfollow': { blocked: true }, 'mutual-followBack': { blocked: true }, poster: { blocked: true },
      },
    },
    xrcPluginRuntime: {
      tasks: { notifications: { tabId: 55, phase: 'starting', updatedAt: now - 95_000 } },
      flow: { phase: 'running' },
    },
  }
  const session = { xrcTaskTabs: { notifications: 55 } }
  const starts = []
  const updates = []
  const windowUpdates = []
  globalThis.chrome = {
    storage: {
      local: { async get(key) { return { [key]: local[key] } }, async set(value) { Object.assign(local, value) } },
      session: { async get(key) { return { [key]: session[key] } }, async set(value) { Object.assign(session, value) } },
    },
    tabs: {
      async get(id) {
        if (id !== 55) throw new Error('closed')
        return { id, windowId: 1, url: 'https://x.com/notifications/mentions' }
      },
      async sendMessage(id, message) {
        if (message.type === 'xrc-task-start') {
          starts.push({ id, mode: message.mode })
          return { ok: true, phase: 'running' }
        }
        return null
      },
      async update(id, update) { updates.push({ id, update }) },
    },
    windows: { async update(id, update) { windowUpdates.push({ id, update }) } },
  }
  try {
    await background.runTaskSchedule()
    assert.deepEqual(starts, [{ id: 55, mode: 'notifications' }])
    assert.equal(updates.some((entry) => /xrcStart=1|\/notifications\?/.test(entry.update?.url || '')), false)
    assert.equal(updates.some((entry) => entry.update?.active === true), false)
    assert.deepEqual(windowUpdates, [])
    assert.equal(local.xrcTaskSchedule.current, 'notifications')
    assert.equal(local.xrcTaskSchedule.items.notifications.resumeAt, 0)
    assert.equal(local.xrcTaskSchedule.items.notifications.reason, '')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('remote start resumes an idle comment task in its existing window and reports a blocked start', async () => {
  const previousChrome = globalThis.chrome
  let runtime = { tasks: {}, flow: { phase: 'running' } }
  let reply = { ok: true, phase: 'running' }
  const updates = []
  globalThis.chrome = {
    storage: {
      session: { async get() { return { xrcTaskTabs: { timeline: 11 } } }, async set() {} },
      local: { async get() { return { xrcPluginRuntime: runtime } }, async set(value) { runtime = value.xrcPluginRuntime } },
    },
    tabs: {
      async get() { return { id: 11, windowId: 5, url: 'https://x.com/home' } },
      async sendMessage(id, message) { assert.equal(id, 11); assert.equal(message.type, 'xrc-task-start'); return reply },
      async update(id, options) { updates.push(options) },
    },
    windows: { async update() {} },
  }
  try {
    const started = await background.focusTaskTab('timeline', null, { start: true })
    assert.equal(started.started, true)
    assert.deepEqual(updates, [{ active: true }])
    reply = { ok: false, error: '缺少回复模型密钥' }
    await assert.rejects(background.focusTaskTab('timeline', null, { start: true }), /缺少回复模型密钥/)
    assert.deepEqual(updates, [{ active: true }], 'blocked starts must not navigate or open another window')
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('writes the phrase into Draft state and keeps Reply disabled until that write', () => {
  const draft = require('../../tools/x-reply-clipboard-extension/draftFill.js')
  assert.equal(draft.visibleDraftText({ textContent: '  学习了\u200b  ' }), '学习了')
  assert.equal(draft.visibleDraftText({ textContent: 'Post your reply' }), '')
  assert.equal(draft.comparableDraftText({ innerText: '第一行\n\n\n第二行' }, 'post'), '第一行\n\n第二行')
  assert.equal(draft.isRecoverableDuplicateOrPlaceholderMix('稳稳', '稳'), true)
  assert.equal(draft.isRecoverableDuplicateOrPlaceholderMix('稳st your reply', '稳'), true)

  function Style() {}
  Style.prototype.clear = function clear() { return new Style() }

  function Character(style, entity) {
    this.style = style || new Style()
    this.entity = entity === undefined ? null : entity
  }
  Character.prototype.getStyle = function getStyle() { return this.style }
  Character.prototype.set = function set(key, value) {
    const next = new Character(this.style, this.entity)
    if (key === 'style') next.style = value
    if (key === 'entity') next.entity = value
    return next
  }

  function CharacterList(items) {
    if (!(this instanceof CharacterList)) return new CharacterList(items)
    this.items = items || []
    this.size = this.items.length
  }
  CharacterList.prototype.get = function get(index) { return this.items[index] }
  CharacterList.prototype.first = function first() { return this.items[0] }
  CharacterList.prototype.push = function push(item) { return new CharacterList([...this.items, item]) }

  function Block(props) {
    Object.assign(this, props)
  }
  Block.prototype.getText = function getText() { return this.text || '' }
  Block.prototype.getCharacterList = function getCharacterList() { return this.characterList }
  Block.prototype.merge = function merge(props) { return Object.assign(new Block(this), props) }

  function BlockMap(entries) {
    if (!(this instanceof BlockMap)) return new BlockMap(entries)
    this.entries = entries || []
  }
  BlockMap.prototype.set = function set(key, value) {
    return new BlockMap([...this.entries.filter((entry) => entry[0] !== key), [key, value]])
  }
  BlockMap.prototype.forEach = function forEach(fn) {
    this.entries.forEach((entry) => fn(entry[1], entry[0]))
  }

  function Content(blockMap) {
    this.blockMap = blockMap
  }
  Content.prototype.getBlockMap = function getBlockMap() { return this.blockMap }
  Content.prototype.set = function set(key, value) {
    const next = new Content(key === 'blockMap' ? value : this.blockMap)
    next[key] = value
    return next
  }

  function SelectionState() {}
  SelectionState.createEmpty = function createEmpty() { return new SelectionState() }

  function EditorState(content) {
    this.content = content
  }
  EditorState.prototype.getCurrentContent = function getCurrentContent() { return this.content }
  EditorState.prototype.getSelection = function getSelection() { return { constructor: SelectionState } }
  EditorState.push = function push(_editorState, content) { return new EditorState(content) }
  EditorState.moveSelectionToEnd = function moveSelectionToEnd(state) { return state }

  const phrase = '学习了'
  let editorState = new EditorState(new Content(new BlockMap([
    ['empty', new Block({ text: '', characterList: new CharacterList([new Character()]) })],
  ])))
  let replyEnabled = false
  const node = {
    props: {
      get editorState() { return editorState },
      onChange(next) {
        editorState = next
        replyEnabled = draft.readDraftText(node) === phrase
      },
    },
  }

  assert.equal(replyEnabled, false)
  draft.writeReplyDraft(node, phrase)
  assert.equal(draft.readDraftText(node), phrase)
  assert.equal(replyEnabled, true)

  const multiline = '第一行\n\n第二行'
  draft.writeReplyDraft(node, multiline)
  assert.equal(draft.readDraftText(node), multiline)
  assert.deepEqual(editorState.content.blockMap.entries.map((entry) => entry[1].text), ['第一行', '', '第二行'])

  const mentionReply = '粉丝破万挺快的。@grok 开通后按什么标准结算？'
  draft.writeReplyDraft(node, mentionReply)
  assert.equal(draft.readDraftText(node), mentionReply)
  assert.equal((draft.readDraftText(node).match(/@grok/gu) || []).length, 1)

  const seen = []
  let index = 0
  for (let step = 0; step < 8; step += 1) {
    seen.push(require('../../tools/x-reply-clipboard-extension/phrases.js')[index])
    index = loop.nextPhraseIndex(55, index, () => 0)
  }
  assert.equal(seen[0], require('../../tools/x-reply-clipboard-extension/phrases.js')[0])
  assert.notEqual(seen[1], seen[0])
  for (let step = 1; step < seen.length; step += 1) assert.notEqual(seen[step], seen[step - 1])
})

function matchSelector(node, selector) {
  return selector.split(',').some((part) => {
    const text = part.trim()
    if (!text) return false
    if (text.startsWith('#')) return node.id === text.slice(1)
    const tagMatch = text.match(/^([a-zA-Z][\w-]*)/)
    let rest = text
    if (tagMatch && !text.startsWith('[')) {
      if (node.tag !== tagMatch[1]) return false
      rest = text.slice(tagMatch[1].length)
    }
    const attrs = [...rest.matchAll(/\[([^\]=]+)(?:=(['"])(.*?)\2)?\]/g)]
    if (rest.trim() && attrs.length === 0) return false
    return attrs.every((match) => (match[3] == null ? node.getAttribute(match[1]) != null : node.getAttribute(match[1]) === match[3]))
  })
}

function mountTree(spec, parent = null) {
  const node = {
    tag: spec.tag,
    attrs: spec.attrs || {},
    parentElement: parent,
    nodeType: 1,
    id: spec.attrs?.id || '',
    children: [],
  }
  node.getAttribute = (name) => node.attrs[name] ?? null
  node.matches = (selector) => matchSelector(node, selector)
  node.querySelector = (selector) => {
    for (const child of node.children) {
      if (child.matches(selector)) return child
      const found = child.querySelector(selector)
      if (found) return found
    }
    return null
  }
  node.querySelectorAll = (selector) => node.children.flatMap((child) => [
    ...(child.matches(selector) ? [child] : []),
    ...child.querySelectorAll(selector),
  ])
  node.closest = (selector) => {
    let current = node
    while (current) {
      if (current.matches?.(selector)) return current
      current = current.parentElement
    }
    return null
  }
  node.children = (spec.children || []).map((child) => mountTree(child, node))
  return node
}

function loadSidebarMountPoint(source) {
  const start = source.indexOf('const SIDEBAR_MODULE_SELECTOR')
  const end = source.indexOf('function dockPanel(')
  return new Function(`${source.slice(start, end)}\nreturn sidebarMountPoint;`)()
}

test('panel mounts under the search box inside the right sidebar', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const css = await readFile(new URL('content.css', extensionDir), 'utf8')
  const sidebarMountPoint = loadSidebarMountPoint(source)
  assert.match(source, /function sidebarMountPoint/)
  assert.match(source, /function dockPanel/)
  assert.match(source, /SearchBox_Search_Input/)
  assert.match(source, /xrcDock/)
  assert.match(css, /#x-reply-clipboard-panel\[data-xrc-dock="pending"\]/)
  assert.match(css, /#x-reply-clipboard-panel\[data-xrc-dock="float"\]/)
  assert.match(css, /position:\s*fixed/)
  assert.match(css, /right:\s*18px/)
  assert.match(css, /bottom:\s*18px/)
  assert.match(source, /function floatPanel/)
  assert.match(source, /state\.panelPlacement === "embed"/)

  const sidebar = mountTree({
    tag: 'div',
    attrs: { 'data-testid': 'sidebarColumn' },
    children: [{
      tag: 'div',
      attrs: { id: 'column' },
      children: [
        {
          tag: 'div',
          attrs: { id: 'search-block' },
          children: [{
            tag: 'form',
            attrs: { role: 'search', 'aria-label': 'Search' },
            children: [{ tag: 'input', attrs: { 'data-testid': 'SearchBox_Search_Input' } }],
          }],
        },
        { tag: 'div', attrs: { id: 'hidden' } },
        {
          tag: 'div',
          attrs: { id: 'modules' },
          children: [
            { tag: 'aside', attrs: { role: 'complementary', 'aria-label': 'Upgrade to Premium+' } },
            { tag: 'div', attrs: { 'data-testid': 'trend' } },
            { tag: 'nav', attrs: { role: 'navigation', 'aria-label': 'Footer' } },
          ],
        },
      ],
    }],
  })
  const mounted = sidebarMountPoint(sidebar)
  assert.equal(mounted.type, 'prepend')
  assert.equal(mounted.parent.id, 'modules')

  const flat = mountTree({
    tag: 'div',
    attrs: { 'data-testid': 'sidebarColumn' },
    children: [
      {
        tag: 'div',
        attrs: { id: 'search-block' },
        children: [{
          tag: 'form',
          attrs: { role: 'search' },
          children: [{ tag: 'input', attrs: { 'data-testid': 'SearchBox_Search_Input' } }],
        }],
      },
      { tag: 'aside', attrs: { role: 'complementary', 'aria-label': 'Who to follow' } },
    ],
  })
  const flatMount = sidebarMountPoint(flat)
  assert.equal(flatMount.type, 'after')
  assert.equal(flatMount.anchor.id, 'search-block')

  const page = mountTree({
    tag: 'div',
    children: [
      { tag: 'nav', attrs: { role: 'navigation', 'aria-label': 'Primary' } },
      {
        tag: 'div',
        attrs: { 'data-testid': 'primaryColumn' },
        children: [{
          tag: 'form',
          attrs: { role: 'search' },
          children: [{ tag: 'input', attrs: { 'data-testid': 'SearchBox_Search_Input' } }],
        }],
      },
      sidebar,
    ],
  })
  assert.equal(sidebarMountPoint(page).parent.id, 'modules')
  assert.equal(sidebarMountPoint(mountTree({
    tag: 'div',
    children: [{
      tag: 'form',
      attrs: { role: 'search' },
      children: [{ tag: 'input', attrs: { 'data-testid': 'SearchBox_Search_Input' } }],
    }],
  })), null)
})

test('main-world writer replaces the whole editor and supersedes an earlier listener', async () => {
  const source = await readFile(new URL('draftFill.js', extensionDir), 'utf8')
  assert.match(source, /x-reply-clipboard-draft-v2/)
  assert.match(source, /HANDLER_KEY/)
  assert.match(source, /removeEventListener\("message", previousHandler\)/)
  assert.match(source, /range\.selectNodeContents\(editor\)/)
  assert.match(source, /command-replace/)
  assert.doesNotMatch(source, /execCommand\("selectAll"/)
})


test('X account action denial is recognized as a restriction in every action module', async () => {
  for (const filename of ['content.js', 'poster.js', 'mutual.js', 'autoLike.js']) {
    const source = await readFile(new URL(filename, extensionDir), 'utf8')
    const literal = source.match(/const AUTOMATION_WARNING(?:_RE)? = (\/[^\n]+\/[a-z]+);/)?.[1]
    assert.ok(literal, filename)
    const matcher = vm.runInNewContext(literal)
    assert.equal(matcher.test('Your account may not be allowed to perform this action. Please refresh the page and try again.'), true, filename)
    assert.equal(matcher.test('Your post was sent.'), false, filename)
    assert.equal(matcher.test('Something went wrong. Try again.'), false, filename)
  }
})

test('notification priority 10 stays top while other hand-tuned scores stay', async () => {
  const previousChrome = globalThis.chrome
  const stored = { xrcTaskSchedule: {
    enabled: false, current: '', items: {},
    priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
    priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
    followPriorityVersion: 1,
    followBackNightVersion: 1,
    likeDetectionVersion: 2,
    replyRiskVersion: 2,
    rules: {
      notifications: { priority: 10, pace: 'medium', enabled: true, window: 'all', minGapMs: 0 },
      timeline: { priority: 6, pace: 'boundary', enabled: true, window: 'all', minGapMs: 0 },
    },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules.notifications.priority, 10)
    assert.equal(plan.rules.timeline.priority, 6)
    assert.equal(plan.notificationsPriorityVersion, 1)
    assert.equal(plan.notificationsTopPriorityVersion, 1)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('existing comment defaults converge to 8 without changing other custom scores', async () => {
  const previousChrome = globalThis.chrome
  const stored = { xrcTaskSchedule: {
    enabled: false, current: '', items: {},
    priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
    priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
    notificationsPriorityVersion: 1, followPriorityVersion: 1, followBackNightVersion: 1,
    rules: { notifications: { priority: 8 }, timeline: { priority: 9 }, kol: { priority: 6 } },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules.notifications.priority, 10)
    assert.equal(plan.rules.timeline.priority, 8)
    assert.equal(plan.rules.kol.priority, 6)
    assert.equal(plan.commentPrioritySwapVersion, 1)
    assert.equal(plan.commentEqualPriorityVersion, 1)
    assert.equal(plan.timelineEqualPriorityVersion, 1)
    const again = await background.readTaskSchedule()
    assert.equal(again.rules.notifications.priority, 10)
    assert.equal(again.rules.timeline.priority, 8)
    const rotated = background.dueTaskModes({ ...plan, enabled: true, items: {
      notifications: { lastRunAt: Date.now() - 60_000 },
    } })
    assert.ok(rotated.indexOf('notifications') < rotated.indexOf('timeline'))
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('leftover timeline priority 9 migrates to 8 after comment equal-priority versions', async () => {
  const previousChrome = globalThis.chrome
  const stored = { xrcTaskSchedule: {
    enabled: false, current: '', items: {},
    priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
    priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
    notificationsPriorityVersion: 1, followPriorityVersion: 1, followBackNightVersion: 1,
    commentPrioritySwapVersion: 1, commentEqualPriorityVersion: 1,
    rules: { notifications: { priority: 8 }, timeline: { priority: 9 }, kol: { priority: 8 } },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules.timeline.priority, 8)
    assert.equal(plan.timelineEqualPriorityVersion, 1)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('notification replies accept emoji-only responses and apply brevity to saved prompts', async () => {
  const previousChrome = globalThis.chrome
  const previousFetch = globalThis.fetch
  let request
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: { apiKey: 'sk-test-key', replyProviders: ['deepseek'], replyCommentPrompt: '已有自定义回复提示词' } } } } } }
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body)
    return { ok: true, async json() { return { choices: [{ message: { content: '😂👍' } }] } } }
  }
  try {
    const result = await background.callDeepSeek({ postText: '哈哈太有意思了', mode: 'notifications', conversation: { ownPost: { text: '今天遇到的趣事' }, reply: { text: '哈哈太有意思了' } } })
    assert.equal(result, '😂👍')
    assert.match(request.messages[0].content, /已有自定义回复提示词/)
    assert.match(request.messages[0].content, /短、友好、多表情/)
    assert.match(request.messages[0].content, /鼓励带/)
    assert.match(request.messages[0].content, /语气贴合上下文/)
    await background.callDeepSeek({ postText: '一个普通首页帖子', mode: 'timeline' })
    assert.doesNotMatch(request.messages[0].content, /本次以短、友好、多表情为先/)
  } finally {
    globalThis.chrome = previousChrome
    globalThis.fetch = previousFetch
  }
})

test('notification model receives the root post and every earlier turn in order', async () => {
  const previousChrome = globalThis.chrome
  const previousFetch = globalThis.fetch
  let request
  globalThis.chrome = { storage: { local: { async get() { return { xrcAiSettings: { apiKey: 'sk-test-key', replyProviders: ['deepseek'] } } } } } }
  globalThis.fetch = async (_url, options) => {
    request = JSON.parse(options.body)
    return { ok: true, async json() { return { choices: [{ message: { content: '接上了😂' } }] } } }
  }
  try {
    const longRoot = `我的原文${'正文'.repeat(700)}结尾保留`
    await background.callDeepSeek({ mode: 'notifications', postText: '对方第二次回', conversation: {
      ownPost: { text: '我第一次回' }, reply: { text: '对方第二次回' },
      thread: [
        { authorHandle: 'me', text: longRoot },
        { authorHandle: 'friend', text: '对方第一次回' },
        { authorHandle: 'me', text: '我第一次回' },
        { authorHandle: 'friend', text: '对方第二次回' },
      ], rootPost: { authorHandle: 'me', text: longRoot },
    } })
    const prompt = request.messages[1].content
    assert.ok(prompt.indexOf('我的原文') < prompt.indexOf('对方第一次回'))
    assert.ok(prompt.indexOf('对方第一次回') < prompt.indexOf('我第一次回'))
    assert.ok(prompt.indexOf('我第一次回') < prompt.indexOf('对方第二次回'))
    assert.match(prompt, /只回应对方最新一句/)
    assert.match(prompt, /结尾保留/)
  } finally {
    globalThis.chrome = previousChrome
    globalThis.fetch = previousFetch
  }
})

test('target-follow scans other configured sources before rescanning an exhausted list', () => {
  const handles = ['Alpha', 'Beta', 'Gamma']
  assert.equal(mutual.nextTargetFollowSource(handles, 'alpha', []), 'Beta')
  assert.equal(mutual.nextTargetFollowSource(handles, 'Beta', ['alpha']), 'Gamma')
  assert.equal(mutual.nextTargetFollowSource(handles, 'Gamma', ['Alpha', 'beta']), '')
  assert.equal(mutual.nextTargetFollowSource(['Alpha'], 'alpha', []), '')
})

test('target-follow leaves a loaded list when nobody remains to follow', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(runWithStorage)
  const state = { running: false, stopping: false, mode: '', sharedDailyFollowed: 0,
    seenHandles: new Set(), skippedHandles: new Set(), errors: 0 }
  const rows = [{ handle: '@seen', candidate: false }]
  let scrolls = 0
  let advances = 0
  const context = vm.createContext({
    state, Date: { now: () => 1000 },
    isFollowingPage: () => false, isFollowersPage: () => true,
    targetFollowHandleFromPath: () => 'alpha', loadTargetFollowHandles: async () => {},
    writeTargetNavGuard: () => {},
    listReady: () => true, loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode },
    emit: () => {}, waitForSharedCooldown: async () => true,
    rateLimitVisible: () => false, automationWarningVisible: () => false,
    visibleRows: () => rows, scrollForward: async () => {
      scrolls += 1
      if (scrolls > 3) state.stopping = true
      return { progressed: false, atBottom: true, items: rows }
    },
    advanceTargetFollowSource: () => { advances += 1; return 'beta' },
    targetSourceMayAdvance: mutual.targetSourceMayAdvance,
    FOLLOW_DAILY_LIMIT: 400, MAX_STALLED_SCROLLS: 4, TARGET_SOURCE_IDLE_MS: 10000,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  const moved = await context.runTest('targetFollow', () => {})
  assert.equal(moved.navigate, '/beta/followers')
  assert.equal(advances, 1)
  state.stopping = false
  state.running = false
  scrolls = 0
  advances = 0
  context.followingRetryButton = () => ({})
  context.visibleRows = () => []
  const switched = await context.runTest('targetFollow', () => {})
  assert.equal(switched.navigate, '/beta/followers')
  assert.equal(advances, 1)
})

test('an open followers page clicks follow without waiting on a model or a new batch', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const content = await readFile(new URL('content.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(runWithStorage)
  assert.match(content, /function taskUsesModel\(key\)/)
  assert.match(content, /if \(!taskUsesModel\(viewTaskKey\(\)\)\) \{\s*globalBar\.hidden = true/)
  const state = { running: false, stopping: false, mode: '', sharedDailyFollowed: 0,
    seenHandles: new Set(), skippedHandles: new Set(), errors: 0, targetFollowed: 0 }
  let clicked = false
  let boardWaited = false
  const context = vm.createContext({
    state, Date: { now: () => 1000 },
    isFollowingPage: () => false, isFollowersPage: () => true,
    followerHandleFromPath: () => 'mierer001',
    targetFollowHandleFromPath: () => '',
    loadTargetFollowHandles: async () => { boardWaited = true },
    beginTargetTask: () => new Promise(() => { boardWaited = true }),
    TARGET_FOLLOW_HANDLES: ['someoneelse'],
    writeTargetNavGuard: () => {},
    listReady: () => true, loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode },
    emit: () => {}, waitForSharedCooldown: async () => true,
    rateLimitVisible: () => false, automationWarningVisible: () => false,
    visibleRows: () => [{ handle: 'jhetha', candidate: true, followButton: {} }],
    actTargetFollow: async () => { clicked = true; state.stopping = true; return true },
    noteSeenTargetSources: () => {},
    FOLLOW_DAILY_LIMIT: 400, MAX_STALLED_SCROLLS: 4, TARGET_SOURCE_IDLE_MS: 10000,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  await context.runTest('targetFollow', () => {})
  assert.equal(clicked, true)
  assert.equal(boardWaited, false)
})

test('target-follow does not advance while the follower list has not loaded', () => {
  assert.equal(mutual.targetSourceMayAdvance({ seenRows: false, stalled: 4, idleMs: 10000 }), false)
  assert.equal(mutual.targetSourceMayAdvance({ seenRows: false, stalled: 99, idleMs: 60000 }), false)
  assert.equal(mutual.targetSourceMayAdvance({ seenRows: true, stalled: 4, idleMs: 0, followed: false }), false)
  assert.equal(mutual.targetSourceMayAdvance({ seenRows: true, stalled: 4, idleMs: 0, followed: false, followable: false }), true)
  assert.equal(mutual.targetSourceMayAdvance({ seenRows: true, stalled: 0, idleMs: 10000, followable: false }), true)
  assert.equal(mutual.targetSourceMayAdvance({ seenRows: false, stalled: 4, followable: false }), false)
  assert.equal(mutual.targetSourceMayAdvance({ seenRows: true, stalled: 4, idleMs: 0, followed: true }), true)
  assert.equal(mutual.targetSourceMayAdvance({ seenRows: true, stalled: 0, idleMs: 10000, followed: true }), true)
  assert.equal(mutual.targetSourceMayAdvance({ seenRows: false, retry: true }), true)
})

test('an unloaded follower list does not navigate to the next source', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(runWithStorage)
  assert.match(runWithStorage, /粉丝列表还没刷出来/)
  assert.doesNotMatch(runWithStorage, /rotateTargetBatchNow/)
  const state = { running: false, stopping: false, mode: '', sharedDailyFollowed: 0,
    seenHandles: new Set(), skippedHandles: new Set(), errors: 0 }
  let clock = 1000
  let advances = 0
  const context = vm.createContext({
    state, Date: { now: () => clock },
    isFollowingPage: () => false, isFollowersPage: () => true,
    targetFollowHandleFromPath: () => 'alpha', loadTargetFollowHandles: async () => {},
    writeTargetNavGuard: () => {},
    listReady: () => true, loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode },
    emit: () => {}, waitForSharedCooldown: async () => true,
    rateLimitVisible: () => false, automationWarningVisible: () => false,
    visibleRows: () => [],
    scrollForward: async () => {
      clock += 20000
      state.stopping = true
      return { progressed: false, atBottom: true, items: [] }
    },
    advanceTargetFollowSource: () => { advances += 1; return 'beta' },
    rotateTargetBatchNow: () => { advances += 1; return 'gamma' },
    targetSourceMayAdvance: mutual.targetSourceMayAdvance,
    FOLLOW_DAILY_LIMIT: 400, MAX_STALLED_SCROLLS: 4, TARGET_SOURCE_IDLE_MS: 10000,
    SCROLL_DELAY_MS: 1,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  const result = await context.runTest('targetFollow', () => {})
  assert.equal(advances, 0)
  assert.equal(result?.navigate, undefined)
})

test('a followers page outside the locked batch does not keep navigating', () => {
  const batch = ['alpha', 'beta', 'gamma', 'delta', 'epsilon']
  const first = mutual.targetFollowOpenDecision({ pathHandle: 'other', batch, guard: null })
  assert.equal(first.navigate, '/alpha/followers')
  const again = mutual.targetFollowOpenDecision({ pathHandle: 'other', batch, guard: first.guard })
  assert.equal(again.navigate, '')
  assert.equal(again.guard.stopped, true)
  const staying = mutual.targetFollowOpenDecision({ pathHandle: 'beta', batch, guard: first.guard })
  assert.equal(staying.navigate, '')
  assert.equal(staying.guard, null)
  const seeds = ['crazypig9y', 'jianlvup', 'jianlvya', 'kyotom08', 'Chill_Alpha']
  assert.equal(mutual.targetFollowOpenDecision({ pathHandle: 'crazypig9y', batch: seeds, guard: null }).navigate, '')
})

test('source rescan waits do not pause the other follow task', () => {
  assert.equal(background.shouldShareFollowWait('本轮名单已检查，30:00 后重新扫描'), false)
  assert.equal(background.shouldShareFollowWait('起始名单已检查，暂无新的粉丝来源，05:00:00 后再看'), false)
  assert.equal(background.shouldShareFollowWait('每确认 100 个后共享暂停 5 分钟'), true)
  assert.equal(background.shouldShareFollowWait('X 关注受限，回关与关注候选共用冷却 30 分钟'), true)
})

test('follow-back session gap migrates weekly waits down to the target-follow cadence', async () => {
  const previousChrome = globalThis.chrome
  const now = Date.now()
  const stored = { xrcTaskSchedule: {
    enabled: false, current: '', strategyVersion: 4,
    priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
    priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
    followBackNightVersion: 1, followBackAllDayVersion: 1,
    sharedFollowCadenceVersion: 1, followSessionVersion: 1,
    followBackWeeklyGapVersion: 2,
    cleanupPaceVersion: 1,
    likeDetectionVersion: 2, replyRiskVersion: 2,
    rules: {
      'mutual-followBack': { minGapMs: 7 * 24 * 60 * 60 * 1000, pace: 'medium', priority: 7, window: 'all', enabled: true },
      'mutual-targetFollow': { minGapMs: 5 * 60 * 1000, pace: 'medium', priority: 7, window: 'all', enabled: true },
      'mutual-unfollow': { minGapMs: 240 * 60 * 1000, pace: 'slow', priority: 3, window: 'all', enabled: true },
      poster: { minGapMs: 0, pace: 'slow', priority: 7, window: 'all', enabled: true },
      'poster-premium': { minGapMs: 0, pace: 'medium', priority: 8, window: 'day', enabled: true },
      article: { minGapMs: 50 * 60000, pace: 'slow', priority: 7, window: 'all', enabled: true },
    },
    items: {
      'mutual-followBack': { resumeAt: now + 3 * 24 * 60 * 60 * 1000, lastRunAt: now - 60 * 1000, reason: '回关粉丝按每周间隔等待下次排班' },
      'mutual-targetFollow': { resumeAt: now + 5 * 60 * 1000, lastRunAt: now - 10 * 60 * 1000, reason: '关注候选等待下次扫描或共享关注冷却' },
      'mutual-unfollow': { resumeAt: now + 4 * 60 * 60 * 1000, lastRunAt: now - 60 * 60 * 1000, reason: '清理未回关按速度档等待下次排班' },
    },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.followBackWeeklyGapVersion, 2)
    assert.equal(plan.followBackSessionGapVersion, 1)
    assert.equal(plan.unfollowWeeklyGapVersion, 1)
    assert.equal(plan.rules['mutual-followBack'].minGapMs, background.TARGET_FOLLOW_MIN_GAP_MS)
    assert.equal(plan.rules['mutual-targetFollow'].minGapMs, background.TARGET_FOLLOW_MIN_GAP_MS)
    assert.equal(plan.rules['mutual-targetFollow'].pace, 'fast')
    assert.equal(plan.targetFollowCountVersion, 1)
    assert.equal(plan.followBackCountVersion, 1)
    assert.equal(plan.rules['mutual-followBack'].pace, 'fast')
    assert.equal(plan.cautiousQueueVersion, 1)
    assert.equal(plan.rules.poster.enabled, false)
    assert.equal(plan.rules['poster-premium'].enabled, false)
    assert.equal(plan.rules.article.enabled, false)
    assert.equal(plan.rules['mutual-unfollow'].enabled, true)
    assert.equal(plan.rules['mutual-unfollowNonSc'].enabled, false)
    assert.equal(plan.rules['mutual-unfollowNonSc'].minGapMs, background.UNFOLLOW_MIN_GAP_MS)
    assert.equal(plan.rules['mutual-unfollow'].minGapMs, background.UNFOLLOW_MIN_GAP_MS)
    assert.ok(plan.items['mutual-followBack'].resumeAt <= Date.now() + background.TARGET_FOLLOW_MIN_GAP_MS + 5000)
    assert.match(plan.items['mutual-followBack'].reason, /同频|下次扫描或共享关注冷却/)
    assert.equal(plan.items['mutual-targetFollow'].resumeAt, now + 5 * 60 * 1000)
    assert.ok(plan.items['mutual-unfollow'].resumeAt >= now + background.UNFOLLOW_MIN_GAP_MS - 2 * 60 * 60 * 1000)
    assert.equal(background.dueTaskModes(plan, now + 10 * 60 * 1000).includes('mutual-followBack'), true)
    const again = await background.readTaskSchedule()
    assert.equal(again.items['mutual-followBack'].resumeAt, plan.items['mutual-followBack'].resumeAt)
    plan.targetFollowTurnVersion = 0
    plan.items['mutual-targetFollow'].resumeAt = now + 6 * 60 * 60 * 1000
    plan.items['mutual-targetFollow'].reason = '起始名单已检查，暂无新的粉丝来源'
    const shortened = await background.readTaskSchedule()
    assert.ok(shortened.items['mutual-targetFollow'].resumeAt <= Date.now())
    assert.match(shortened.items['mutual-targetFollow'].reason, /换五个新人/)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('target-follow seeds expand to accounts followed in this run and skip self, visited, and overflow', () => {
  const seeds = ['alphaone', 'betatwo', 'gammathree', 'deltafour', 'epsilonfive']
  const visited = [...seeds]
  let scan = { visited, queue: [], refreshAfter: 0 }
  assert.equal(mutual.nextTargetFollowSource(mutual.expansionSources(scan, seeds), 'epsilonfive', visited), '')
  assert.equal(mutual.queueFollowedSource('tuaran', scan, { self: 'tuaran', seeds }).added, false)
  assert.equal(mutual.queueFollowedSource('alphaone', scan, { self: 'tuaran', seeds }).added, false)
  assert.equal(mutual.queueFollowedSource('@epsilonfive', scan, { self: 'tuaran', seeds }).added, false)
  const first = mutual.queueFollowedSource('@NewPerson', scan, { self: 'tuaran', seeds })
  assert.equal(first.added, true)
  assert.equal(mutual.nextTargetFollowSource(mutual.expansionSources(first.scan, seeds), 'epsilonfive', visited), 'NewPerson')
  assert.equal(mutual.queueFollowedSource('NewPerson', first.scan, { self: 'tuaran', seeds }).added, false)
  const revisited = { visited: [...visited, 'NewPerson'], queue: ['NewPerson'], refreshAfter: 0 }
  assert.equal(mutual.queueFollowedSource('NewPerson', revisited, { self: 'tuaran', seeds }).added, false)
  let full = { visited: [], queue: [] }
  for (let index = 0; index < mutual.constants.TARGET_EXPANSION_LIMIT; index += 1) {
    const queued = mutual.queueFollowedSource(`user${index}x`, full, { self: 'tuaran', seeds })
    assert.equal(queued.added, true)
    full = queued.scan
  }
  assert.equal(mutual.queueFollowedSource('overflowuser', full, { self: 'tuaran', seeds }).added, false)
  assert.equal(mutual.expansionCount(full, seeds), mutual.constants.TARGET_EXPANSION_LIMIT)
  assert.ok(mutual.constants.TARGET_SEED_REFRESH_MS > mutual.constants.RESCAN_INTERVAL_MS)
  assert.equal(mutual.constants.FOLLOW_BACK_LIST_GAP_MS, background.FOLLOW_BACK_MIN_GAP_MS)
  assert.equal(background.FOLLOW_BACK_MIN_GAP_MS, background.TARGET_FOLLOW_MIN_GAP_MS)
  assert.equal(background.TARGET_FOLLOW_MIN_GAP_MS, 5 * 60 * 1000)
})

test('each target-follow task can switch to a new batch without following the seed accounts first', () => {
  // planTargetTaskBatch filters sources by the viewed account's market; no visible account means the zh market.
  globalThis.document = { querySelector: () => null }
  try {
    const seeds = ['crazypig9y', 'jianlvup', 'jianlvya', 'kyotom08', 'Chill_Alpha']
    const seen = mutual.rememberPoolHandles({ handles: seeds.map((handle) => ({ handle, seenAt: 0, usedAt: 1 })), lastBatch: seeds, batch: seeds },
      ['fresh_a', 'fresh_b', 'fresh_c', 'fresh_d', 'fresh_e'], 10)
    const board = ['fresh_a', 'fresh_b', 'fresh_c', 'fresh_d', 'fresh_e', 'fresh_f', 'fresh_g', 'fresh_h', 'fresh_i', 'fresh_j']
    const next = mutual.selectTargetBatch({ ...seen, lastBatch: seeds }, { size: 5, sources: board })
    assert.equal(next.changed, true)
    assert.deepEqual(next.handles, ['fresh_a', 'fresh_b', 'fresh_c', 'fresh_d', 'fresh_e'])
    assert.ok(next.handles.every((handle) => !seeds.includes(handle)))
    const first = mutual.selectTargetBatch({ handles: [], lastBatch: [], batch: [] }, { size: 5, sources: board })
    assert.equal(first.handles.length, 5)
    assert.ok(first.handles.every((handle) => !seeds.includes(handle)))
    assert.deepEqual(mutual.selectTargetBatch({ handles: [], lastBatch: [], batch: [] }, { size: 5 }).handles, [])
    assert.deepEqual(mutual.normalizeTargetFollowHandles(''), [])
    assert.deepEqual(background.normalizeTargetFollowHandles(''), [])
    const locked = mutual.planTargetTaskBatch({ handles: [], lastBatch: [], batch: [] }, { locked: true, batch: first.handles })
    assert.equal(locked.changed, false)
    assert.deepEqual(locked.handles, first.handles)
    const continued = mutual.planTargetTaskBatch(seen, { locked: true, batch: ['fresh_a', 'fresh_b', 'fresh_c', 'fresh_d', 'fresh_e'] })
    assert.equal(continued.changed, false)
    assert.deepEqual(continued.handles, ['fresh_a', 'fresh_b', 'fresh_c', 'fresh_d', 'fresh_e'])
    const nextTask = mutual.planTargetTaskBatch({ ...seen, lastBatch: seeds }, { locked: false }, 5, board)
    assert.deepEqual(nextTask.handles, ['fresh_a', 'fresh_b', 'fresh_c', 'fresh_d', 'fresh_e'])
    const retiredLock = mutual.planTargetTaskBatch({}, { locked: true, batch: seeds }, 5, board)
    assert.deepEqual(retiredLock.handles, board.slice(0, 5))
    assert.deepEqual(require('../../tools/x-reply-clipboard-extension/leaderboard.js').withoutRetired(seeds), [])
    const leaderboard = require('../../tools/x-reply-clipboard-extension/leaderboard.js')
    assert.deepEqual(leaderboard.parseLeaderboardHandles('快来寒季吧@AvelyraX7点击查看详情 https://x.com/home @disonyyds'), ['AvelyraX7', 'disonyyds'])
    const wrap = leaderboard.selectBatch(['one', 'two', 'three', 'four', 'five', 'six', 'seven'], ['one', 'two', 'three', 'four', 'five'], 5)
    assert.deepEqual(wrap.handles, ['six', 'seven', 'one', 'two', 'three'])
    assert.equal(wrap.reused, true)
    const recycle = leaderboard.selectBatch(['one', 'two', 'three', 'four', 'five'], ['one', 'two', 'three', 'four', 'five'], 5)
    assert.deepEqual(recycle.handles, ['one', 'two', 'three', 'four', 'five'])
    assert.equal(recycle.reused, true)
  } finally {
    delete globalThis.document
  }
})

test('target-follow falls back to discovery or built-in pool when the leaderboard is empty', async () => {
  const leaderboard = require('../../tools/x-reply-clipboard-extension/leaderboard.js')
  const kol = require('../../tools/x-reply-clipboard-extension/kolRoster.js')
  assert.deepEqual(leaderboard.selectBatch([], [], 5).handles, [])
  const pool = kol.taskCandidatePool({ custom: false, boardHandles: [], discoveryHandles: [], now: Date.parse('2026-11-16T12:00:00+08:00') })
  assert.equal(pool.length >= 5, true)
  const batch = leaderboard.selectBatch(pool, [], 5)
  assert.equal(batch.handles.length, 5)
  const backgroundSource = await readFile(new URL('background.js', extensionDir), 'utf8')
  assert.match(backgroundSource, /暂时没有可用关注源头，交回排班/)
  assert.match(backgroundSource, /taskCandidatePool\?\.\(\{[\s\S]*boardHandles: board,[\s\S]*discoveryHandles: discovered/)
  const mutualSource = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  assert.match(mutualSource, /暂时没有可用关注源头，交回排班/)
  assert.match(mutualSource, /XrcKolRoster/)
})

test('each KOL task batch avoids the previous batch and keeps a custom list intact', async () => {
  const kol = require('../../tools/x-reply-clipboard-extension/kolRoster.js')
  const steady = () => 0.999
  const catalog = ['one_a', 'two_b', 'three_c', 'four_d', 'five_e', 'six_f', 'seven_g', 'eight_h', 'nine_i', 'ten_j']
  const first = kol.selectTaskBatch(catalog, [], 5, steady)
  assert.deepEqual(first.handles, catalog.slice(0, 5))
  const second = kol.selectTaskBatch(catalog, first.handles, 5, steady)
  assert.deepEqual(second.handles, catalog.slice(5, 10))
  const avoid = kol.taskBatchAvoid({})
  assert.deepEqual(avoid, [])
  const opened = kol.selectTaskBatch(catalog, first.handles, 5, steady)
  assert.equal(opened.handles.length, 5)
  assert.ok(opened.handles.every((handle) => !first.handles.includes(handle)))
  assert.deepEqual(kol.displayedTaskHandles({ handles: catalog, meta: {} }, []), [])
  assert.deepEqual(kol.displayedTaskHandles({ handles: catalog, meta: { taskBatch: { handles: opened.handles } } }, []), opened.handles)
  assert.deepEqual(kol.taskBatchAvoid({ taskBatch: { handles: ['kept_one'] } }), ['kept_one'])
  assert.equal(second.reused, false)
  const custom = ['mine_a', 'mine_b', 'mine_c', 'mine_d', 'mine_e', 'mine_f', 'mine_g', 'mine_h']
  const customFirst = kol.selectTaskBatch(custom, [], 5, steady)
  const customSecond = kol.selectTaskBatch(custom, customFirst.handles, 5, steady)
  assert.ok(customSecond.handles.every((handle) => !customFirst.handles.includes(handle) || customSecond.reused))
  assert.deepEqual(custom, ['mine_a', 'mine_b', 'mine_c', 'mine_d', 'mine_e', 'mine_f', 'mine_g', 'mine_h'])
  const pool = kol.taskCandidatePool({ custom: true, customHandles: custom })
  assert.deepEqual(pool, custom)
  assert.deepEqual(kol.taskCandidatePool({ custom: false, boardHandles: ['board_a', 'board_b'] }), ['board_a', 'board_b'])
  assert.deepEqual(
    kol.taskCandidatePool({ custom: false, boardHandles: [], now: Date.parse('2026-01-05T12:00:00+08:00') }),
    kol.poolHandles(0)
  )
  assert.deepEqual(
    kol.taskCandidatePool({
      custom: false,
      boardHandles: [],
      discoveryHandles: ['disc_a', 'disc_b', 'disc_c', 'disc_d', 'disc_e'],
      now: Date.parse('2026-01-05T12:00:00+08:00')
    }),
    ['disc_a', 'disc_b', 'disc_c', 'disc_d', 'disc_e']
  )
  const zhBuiltin = kol.poolHandles(0, 'zh').slice(0, 3)
  const mixedBoard = [...zhBuiltin, 'karpathy', 'sama']
  const stripped = kol.filterHandlesForMarket(mixedBoard, 'en')
  assert.deepEqual(stripped, ['karpathy', 'sama'])
  assert.deepEqual(kol.taskCandidatePool({ custom: false, boardHandles: mixedBoard, market: 'en' }), stripped)
  const resumed = kol.resumeActiveKolCycle({ active: true, order: ['alpha', 'beta'], visited: ['alpha'], createdAt: 5 })
  assert.deepEqual(resumed.order, ['alpha', 'beta'])
  assert.deepEqual(resumed.visited, ['alpha'])
  assert.equal(kol.resumeActiveKolCycle({ active: true, order: ['alpha', 'beta'], visited: ['alpha', 'beta'] }), null)
  const content = await readFile(new URL('content.js', extensionDir), 'utf8')
  const ensure = content.slice(content.indexOf('async function ensureKolVisitOrder'), content.indexOf('async function rotateKolTaskBatch'))
  assert.ok(ensure.indexOf('resumeActiveKolCycle') < ensure.indexOf('rotateKolTaskBatch'))
  const mutualSource = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const seenFn = mutualSource.slice(mutualSource.indexOf('function noteSeenTargetSources'), mutualSource.indexOf('function rotateTargetBatchNow'))
  assert.equal(seenFn.includes('return { navigate'), false)
  assert.match(seenFn, /return "";/)
})

test('the panel shows the live target-follow list and a visible KOL roster status', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const statusText = source.match(/  function kolRosterStatusText\(decision\) \{[\s\S]*?\n  \}/)?.[0]
  const rosterStatus = source.match(/  function targetFollowRosterStatus\([\s\S]*?\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(statusText && rosterStatus)
  const context = vm.createContext({ kolRoster: { KOL_POOLS: [[], []] } })
  vm.runInContext(`${statusText}\n${rosterStatus}\nfunction kolLeaderboardMarket() { return globalThis.__kolMarket || 'zh'; }\nglobalThis.kolStatus = kolRosterStatusText\nglobalThis.followStatus = targetFollowRosterStatus\nglobalThis.__kolMarket = 'zh'`, context)
  const seeds = ['crazypig9y', 'jianlvup', 'jianlvya', 'kyotom08', 'Chill_Alpha']
  assert.match(context.followStatus(seeds, seeds), /五个源头/)
  assert.match(context.followStatus(seeds, []), /五个源头/)
  assert.match(context.followStatus(seeds, ['fresh_a', 'fresh_b', 'fresh_c', 'fresh_d', 'fresh_e']), /五个源头/)
  context.__kolMarket = 'en'
  assert.match(context.followStatus([], ['karpathy', 'sama']), /英文市场/)
  context.__kolMarket = 'zh'
  assert.doesNotMatch(source, /每次任务直接换成五个新人；这一页还有可关注的人就先关注，人都关注过了就换下一个。/)
  assert.doesNotMatch(context.followStatus(seeds, ['fresh_a', 'fresh_b', 'fresh_c', 'fresh_d', 'fresh_e']), /@fresh_a|crazypig9y/)
  assert.doesNotMatch(source, /还没有换批/)
  assert.doesNotMatch(source, /本批源头可能还是/)
  assert.doesNotMatch(source, /<textarea data-xrc-target-follow-current/)
  assert.doesNotMatch(source, /<textarea data-xrc-kol-handles/)
  assert.match(context.kolStatus({ custom: true, handles: ['mine_a', 'mine_b', 'mine_c', 'mine_d', 'mine_e', 'mine_f'], meta: { taskBatch: { handles: ['mine_f'] } } }), /不会清掉/)
  assert.doesNotMatch(context.kolStatus({ custom: true, handles: ['mine'], meta: { taskBatch: { handles: ['mine'] } } }, ['mine']), /@mine/)
  assert.match(context.kolStatus({ custom: false, handles: seeds, meta: { taskBatch: { handles: ['fresh_a'] } } }), /五个新人/)
  assert.match(context.kolStatus({ custom: false, handles: seeds, meta: { taskBatch: { handles: ['fresh_a'] } } }), /内置组/)
  assert.doesNotMatch(context.kolStatus({ custom: false, handles: seeds, meta: { taskBatch: { handles: ['fresh_a'] } } }), /@fresh_a/)
  assert.match(source, /data-xrc-target-follow-status/)
  assert.match(source, /每次任务直接换成五个新人/)
  assert.match(source, /function endKolEmptyCycle\(/)
  assert.match(source, /function finishKolCycle\(/)
  assert.match(source, /echoSavedModelSettings\(panel\)/)
  assert.doesNotMatch(source, /<span>起始种子<\/span>/)
  const sync = source.slice(source.indexOf('async function syncKolHandlesField'), source.indexOf('async function saveKolHandlesFromField'))
  assert.match(sync, /displayedTaskHandles/)
  assert.doesNotMatch(sync, /decision\.handles/)
  const ensure = source.slice(source.indexOf('async function ensureKolVisitOrder'), source.indexOf('async function rotateKolTaskBatch'))
  assert.doesNotMatch(ensure, /loadKolHandles\(/)
  const readme = await readFile(new URL('README.md', extensionDir), 'utf8')
  assert.match(readme, /每次任务直接换成五个新人/)
  assert.match(readme, /约每周一次/)
})

test('exhausted target-follow does not rescan the same list after 30 minutes', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(runWithStorage)
  const state = { running: false, stopping: false, mode: '', sharedDailyFollowed: 0,
    seenHandles: new Set(), skippedHandles: new Set(), errors: 0, cooldownUntil: 0 }
  let clock = 1_000
  let scrollsToTop = 0
  const seenCooldown = []
  const context = vm.createContext({
    state, Date: { now: () => clock },
    isFollowingPage: () => false, isFollowersPage: () => true,
    targetFollowHandleFromPath: () => 'alpha', loadTargetFollowHandles: async () => {},
    writeTargetNavGuard: () => {},
    listReady: () => true, loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode },
    emit: () => { if (state.cooldownUntil) seenCooldown.push(state.cooldownUntil - clock) },
    waitForSharedCooldown: async () => true,
    rateLimitVisible: () => false, automationWarningVisible: () => false,
    visibleRows: () => [{ handle: 'seen', candidate: false }],
    scrollForward: async () => ({ progressed: false, atBottom: true, items: [{ handle: 'seen', candidate: false }] }),
    advanceTargetFollowSource: () => '',
    targetSourceMayAdvance: mutual.targetSourceMayAdvance,
    readTargetScan: () => ({ refreshAfter: clock + mutual.constants.TARGET_SEED_REFRESH_MS }),
    formatClock: () => '06:00:00',
    sleepActive: async () => { state.stopping = true },
    window: { scrollTo: () => { scrollsToTop += 1 } },
    sessionStorage: { removeItem() {} },
    TARGET_FOLLOW_HANDLES: ['alpha'],
    FOLLOW_DAILY_LIMIT: 400, MAX_STALLED_SCROLLS: 4, TARGET_SOURCE_IDLE_MS: 10000,
    TARGET_SEED_REFRESH_MS: mutual.constants.TARGET_SEED_REFRESH_MS,
    RESCAN_INTERVAL_MS: 30 * 60 * 1000,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  const result = await context.runTest('targetFollow', () => {})
  assert.equal(scrollsToTop, 0)
  assert.equal(seenCooldown.length, 0)
  assert.equal(state.cooldownUntil, 0)
  assert.match(result?.error || '', /交回队列后再换五个新人/)
  assert.notEqual(result?.navigate, '/alpha/followers')
})

test('exhausted follow-back does not idle-rescan its own followers list', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(runWithStorage)
  const state = { running: false, stopping: false, mode: '', sharedDailyFollowed: 0,
    seenHandles: new Set(), skippedHandles: new Set(), errors: 0, cooldownUntil: 0 }
  let scrollsToTop = 0
  const waits = []
  const context = vm.createContext({
    state,
    isFollowingPage: () => false, isFollowersPage: () => true, listReady: () => true,
    targetFollowHandleFromPath: () => '', loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode },
    emit: () => {}, waitForSharedCooldown: async () => true,
    rateLimitVisible: () => false, automationWarningVisible: () => false,
    followersPageEmpty: () => false,
    followBackEmptyStopReason: () => (state.followedBack > 0
      ? `粉丝列表没有新的可回关对象，本次已回关 ${state.followedBack} 人`
      : '粉丝列表没有可回关对象，本次结束'),
    followingRetryButton: () => null,
    visibleRows: () => [{ handle: 'seen', candidate: false }],
    scrollForward: async () => ({ progressed: false, atBottom: true, items: [{ handle: 'seen', candidate: false }] }),
    sleepActive: async (ms) => { waits.push(ms) },
    window: { scrollTo: () => { scrollsToTop += 1 } },
    MANUAL_LIST_EMPTY_LIMIT: 12, MANUAL_LIST_RETRY_LIMIT: 3,
    FOLLOW_DAILY_LIMIT: 400, MAX_STALLED_SCROLLS: 4, RESCAN_INTERVAL_MS: 30 * 60 * 1000,
    SCROLL_DELAY_MS: 450,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  const result = await context.runTest('followBack', () => {})
  assert.match(result.error, /粉丝列表没有可回关对象，本次结束/)
  assert.equal(scrollsToTop, 0)
  assert.ok(!waits.includes(30 * 60 * 1000))
  assert.equal(state.running, false)
})

test('follow-back stops immediately when X shows an empty followers list', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(runWithStorage)
  const state = { running: false, stopping: false, mode: '', followedBack: 0, sharedDailyFollowed: 0,
    seenHandles: new Set(), skippedHandles: new Set(), errors: 0, cooldownUntil: 0 }
  let scrolls = 0
  const context = vm.createContext({
    state,
    isFollowingPage: () => false, isFollowersPage: () => true, listReady: () => true,
    targetFollowHandleFromPath: () => '', loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode },
    emit: () => {}, waitForSharedCooldown: async () => true,
    followersPageEmpty: () => true,
    followBackEmptyStopReason: () => '粉丝列表为空，没有可回关的粉丝，本次结束',
    visibleRows: () => [],
    scrollForward: async () => { scrolls += 1; return { progressed: false, atBottom: true, items: [] } },
    sleepActive: async () => {},
    FOLLOW_DAILY_LIMIT: 400,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  const result = await context.runTest('followBack', () => {})
  assert.match(result.error, /粉丝列表为空，没有可回关的粉丝/)
  assert.equal(scrolls, 0)
  assert.equal(state.running, false)
})

test('follow-back ends a followers page that never moves instead of scrolling forever', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const runWithStorage = source.match(/  async function runWithStorage\(mode, onUpdate, options = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(runWithStorage)
  const state = { running: false, stopping: false, mode: '', followedBack: 0, sharedDailyFollowed: 0,
    seenHandles: new Set(), skippedHandles: new Set(), errors: 0, cooldownUntil: 0 }
  let scrolls = 0
  const context = vm.createContext({
    state,
    isFollowingPage: () => false, isFollowersPage: () => true, listReady: () => true,
    targetFollowHandleFromPath: () => '', loadSharedFollowRate: async () => {},
    reset: (mode) => { state.running = true; state.mode = mode; state.followedBack = 0 },
    emit: () => {}, waitForSharedCooldown: async () => true,
    rateLimitVisible: () => false, automationWarningVisible: () => false,
    followersPageEmpty: () => false,
    followBackEmptyStopReason: () => '粉丝列表为空，没有可回关的粉丝，本次结束',
    followingRetryButton: () => null,
    visibleRows: () => [{ handle: 'seen', candidate: false }],
    scrollForward: async () => {
      scrolls += 1
      if (scrolls > 8) throw new Error('follow-back kept scrolling a page that does not move')
      return { progressed: false, moved: false, scrollable: false, atBottom: false, items: [{ handle: 'seen', candidate: false }] }
    },
    sleepActive: async () => {},
    window: { scrollTo() {} },
    MANUAL_LIST_EMPTY_LIMIT: 12, MANUAL_LIST_RETRY_LIMIT: 3,
    FOLLOW_DAILY_LIMIT: 400, MAX_STALLED_SCROLLS: 4, RESCAN_INTERVAL_MS: 30 * 60 * 1000,
    SCROLL_DELAY_MS: 450,
  })
  vm.runInContext(`${runWithStorage}\nglobalThis.runTest = runWithStorage`, context)
  const result = await context.runTest('followBack', () => {})
  assert.equal(scrolls, 4)
  assert.match(result.error, /粉丝列表没有可回关对象，本次结束/)
  assert.equal(state.running, false)
})

test('uncertain follows-you rows are skipped instead of queued as not following back', () => {
  const userCell = ({ name = '张三', follows = '', busy = false, testId = 'UserCell' } = {}) => ({
    getAttribute: (key) => (key === 'data-testid' ? testId : key === 'aria-busy' && busy ? 'true' : null),
    querySelector: (selector) => {
      if (selector === '[data-testid="userFollowIndicator"]') return follows === 'badge' ? { textContent: 'Follows you' } : null
      if (selector === '[data-testid="User-Name"]') return name ? { textContent: name } : null
      if (selector === '[data-testid="UserCell"]') return testId === 'UserCell' ? {} : null
      return null
    },
    innerText: `${name} ${follows === 'text' ? '关注了你' : ''}`.trim(),
  })
  assert.equal(mutual.followsYouStatus(userCell({ follows: 'badge' })), 'yes')
  assert.equal(mutual.followsYouStatus(userCell({ follows: 'text' })), 'yes')
  assert.equal(mutual.followsYouStatus(userCell({ name: '张三' })), 'no')
  assert.equal(mutual.followsYouStatus(userCell({ name: '' })), 'unknown')
  assert.equal(mutual.followsYouStatus(userCell({ busy: true, name: '' })), 'unknown')
  assert.equal(mutual.followsYouStatus(userCell({ testId: 'cellInnerDiv', name: '张三' })), 'unknown')
  assert.equal(mutual.hasFollowsYou(userCell({ follows: 'text' })), true)
  assert.equal(mutual.hasFollowsYou(userCell({ name: '张三' })), false)
})

test('unfollow candidates skip uncertain rows and leave followers to the separate non-simplified task', async () => {
  const source = await readFile(new URL('mutual.js', extensionDir), 'utf8')
  const definition = source.match(/  function visibleRows\(mode\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const samples = [
    { handle: '@unknown', status: 'unknown', nonSimplified: false },
    { handle: '@fan', status: 'yes', nonSimplified: true },
    { handle: '@quiet', status: 'no', nonSimplified: false },
  ]
  const context = vm.createContext({
    rows: () => samples,
    findFollowingButton: () => ({}),
    findFollowBackButton: () => null,
    findPlainFollowButton: () => null,
    findHandle: (row) => row.handle,
    followsYouStatus: (row) => row.status,
    profileIsNonSimplified: (row) => row.nonSimplified,
    profileHasChinese: () => false,
    state: { unfollowEnglish: false },
  })
  vm.runInContext(`${definition}\nglobalThis.visible = visibleRows`, context)
  assert.deepEqual(context.visible('unfollow').filter((item) => item.candidate).map((item) => item.handle), ['@quiet'])
  context.state.unfollowEnglish = true
  assert.deepEqual(context.visible('unfollow').filter((item) => item.candidate).map((item) => item.handle), ['@quiet'])
  assert.deepEqual(context.visible('unfollowNonSc').filter((item) => item.candidate).map((item) => item.handle), ['@fan'])
})

test('weekly cleanup copy stays on unfollow and prune keeps pace intervals', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  const paceTableHtml = source.match(/  function paceTableHtml\(\{[\s\S]*?\n  \}/)?.[0]
  const cleanupPaceTableHtml = source.match(/  function cleanupPaceTableHtml\(\{ weekly = false \} = \{\}\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(paceTableHtml && cleanupPaceTableHtml)
  const context = vm.createContext({})
  vm.runInContext(`${paceTableHtml}\n${cleanupPaceTableHtml}\nglobalThis.table = cleanupPaceTableHtml`, context)
  const unfollow = context.table({ weekly: true })
  const prune = context.table()
  assert.match(unfollow, /约 7 天/)
  assert.doesNotMatch(unfollow, /240 分钟/)
  for (const minutes of ['240 分钟', '120 分钟', '60 分钟', '30 分钟']) assert.match(prune, new RegExp(minutes))
  assert.doesNotMatch(prune, /约 7 天/)
  const unfollowCard = source.slice(source.indexOf('data-xrc-mutual-card="unfollow"'), source.indexOf('data-xrc-mutual-card="followBack"'))
  const pruneCard = source.slice(source.indexOf('aria-label="清理历史内容"'), source.indexOf('data-xrc-prune-post-schedule'))
  assert.match(unfollowCard, /cleanupPaceTableHtml\(\{ weekly: true \}\)/)
  assert.match(pruneCard, /\$\{cleanupPaceTableHtml\(\)\}/)
  assert.doesNotMatch(pruneCard, /weekly:\s*true|约 7 天/)
  const defaults = background.normalizedTaskRules({})
  assert.equal(defaults['prune-posts'].minGapMs, 240 * 60000)
  assert.equal(defaults['prune-replies'].minGapMs, 240 * 60000)
  assert.equal(background.normalizedTaskRules({ 'prune-posts': { pace: 'medium' } })['prune-posts'].minGapMs, 120 * 60000)
  assert.equal(background.normalizedTaskRules({ 'prune-replies': { pace: 'fast' } })['prune-replies'].minGapMs, 60 * 60000)
  assert.equal(background.normalizedTaskRules({ 'prune-replies': { pace: 'turbo' } })['prune-replies'].minGapMs, 30 * 60000)
  assert.equal(defaults['mutual-unfollow'].minGapMs, background.UNFOLLOW_MIN_GAP_MS)
})

test('saved unfollowEnglish stays off until an explicit choice after the new default version', async () => {
  const source = await readFile(new URL('content.js', extensionDir), 'utf8')
  assert.match(source, /unfollowEnglishDefaultVersion: 2/)
  assert.match(source, /Number\(parsed\.unfollowEnglishDefaultVersion \|\| 0\) >= 2 \? Boolean\(parsed\.unfollowEnglish\) : false/)
  assert.match(source, /每次任务直接换成五个新人/)
  assert.match(source, /约每周一次/)
  assert.doesNotMatch(source, /认不出「关注了你」时跳过/)
  const manual = await readFile(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx', import.meta.url), 'utf8')
  assert.match(manual, /id="mutual-unfollow"[^\n]*认不出「关注了你」时跳过/)
  assert.equal(mutual.snapshot().unfollowEnglish, false)
  const definition = source.match(/  function readSaved\(mode = currentTaskKey\(\)\) \{[\s\S]*?\n  \}/)?.[0]
  assert.ok(definition)
  const saved = { phraseStore: 'test', assistantMode: 'mutual', mutualMode: 'unfollow', unfollowEnglish: true, unfollowEnglishDefaultVersion: 1 }
  const context = vm.createContext({
    sessionStorage: { getItem: () => JSON.stringify(saved) },
    STORAGE_KEY: 'test-storage',
    taskStateKey: () => 'test-task-storage',
    savedDefaults: () => ({ unfollowEnglish: false }),
    PHRASE_STORE: 'test',
    NOTIFICATION_CYCLE_POLICY_VERSION: 2,
    loopApi: { scheduleProfile: () => ({ id: 'medium' }), DEFAULT_SCHEDULE_PACE: 'medium' },
    clampInterval: (value) => value || 60,
    DEFAULT_ROUND_INTERVAL_SECONDS: 60,
    MIN_ROUND_INTERVAL_SECONDS: 1,
    MAX_ROUND_INTERVAL_SECONDS: 300,
    normalizeRunPlan: () => null,
    validPanelView: (value) => value || 'normal',
    validAssistantMode: (value) => value || 'mutual',
    validMutualMode: (value) => value || 'unfollow',
    validReplyMode: (value) => value || 'ai',
    RUN_SIZE: 100,
    isScriptFailureReason: () => false,
    state: {},
  })
  vm.runInContext(`${definition.replace(/return savedDefaults\(\);\n    \}/gu, 'throw error;\n    }')}\nglobalThis.read = readSaved`, context)
  assert.equal(context.read('mutual-unfollow').unfollowEnglish, false)
  saved.unfollowEnglishDefaultVersion = 2
  saved.unfollowEnglish = true
  assert.equal(context.read('mutual-unfollow').unfollowEnglish, true)
  saved.unfollowEnglish = false
  assert.equal(context.read('mutual-unfollow').unfollowEnglish, false)
})

test('manual follow requests skip ordinary scan spacing but retain explicit cooldown deadlines', () => {
  const now = Date.parse('2026-11-01T19:00:00+08:00')
  const plan = { enabledAt: now - 60000, rules: {}, items: { 'mutual-targetFollow': { lastRunAt: now - 60000, manualRequestedAt: now } } }
  assert.ok(background.dueTaskModes(plan, now).includes('mutual-targetFollow'))
  plan.items['mutual-targetFollow'].resumeAt = now + 30 * 60000
  assert.ok(!background.dueTaskModes(plan, now).includes('mutual-targetFollow'))
})

 test('follow-back all-day migration preserves real cooldown and later custom windows', async () => {
  const previousChrome = globalThis.chrome
  const resumeAt = Date.now() + 30 * 60000
  const stored = { xrcTaskSchedule: {
    priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
    priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
    followBackNightVersion: 1, sharedFollowCadenceVersion: 1,
    items: { 'mutual-followBack': { resumeAt, reason: 'X 关注受限，回关与关注候选共用冷却 30 分钟' } },
    rules: { 'mutual-followBack': { window: 'overnight' } },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules['mutual-followBack'].window, 'all')
    assert.equal(plan.followBackAllDayVersion, 1)
    assert.equal(plan.items['mutual-followBack'].resumeAt, resumeAt)
    stored.xrcTaskSchedule.rules['mutual-followBack'].window = 'day'
    assert.equal((await background.readTaskSchedule()).rules['mutual-followBack'].window, 'day')
  } finally { globalThis.chrome = previousChrome }
})

const communityShare = require('../../tools/x-reply-clipboard-extension/communityShare.js')

test('group chat sharing chooses the latest own post and excludes pinned or reposted items', () => {
  const picked = communityShare.latestOwnPost([
    { id: '1', own: true, pinned: true },
    { id: '2', own: true, repost: true },
    { id: '3', own: false },
    { id: '4', own: true },
  ])
  assert.equal(picked.id, '4')
})

test('group chat sharing reads the pinned marker from the post page', () => {
  const article = (id, marker) => {
    const link = {
      getAttribute: () => `/tuaran/status/${id}`,
      querySelector: () => ({}),
      closest: () => post,
    }
    const post = {
      parentElement: null,
      querySelectorAll: () => [link],
      querySelector: () => ({ innerText: marker }),
    }
    return post
  }
  const posts = communityShare.profilePosts({ querySelectorAll: () => [article('1', 'Pinned'), article('2', '')] }, 'tuaran')
  assert.equal(posts[0].pinned, true)
  assert.equal(communityShare.latestOwnPost(posts).id, '2')
})

test('group chat sharing waits for the profile feed and skips its pinned post', async () => {
  const article = (id, marker) => {
    const post = {
      parentElement: null,
      querySelectorAll: () => [{ getAttribute: () => `/tuaran/status/${id}`, querySelector: () => ({}), closest: () => post }],
      querySelector: () => ({ innerText: marker }),
    }
    return post
  }
  const pinned = article('1', 'Pinned')
  const newest = article('2', '')
  let reads = 0
  let waits = 0
  const doc = { querySelectorAll: () => (++reads < 3 ? [] : reads < 5 ? [pinned] : [pinned, newest]) }
  const found = await communityShare.waitForLatestPost(doc, 'tuaran', async () => { waits += 1 })
  assert.equal(found.post.id, '2')
  assert.equal(waits, 4)
})

test('group chat sharing scrolls the profile repeatedly before reporting no post', async () => {
  const scroller = { scrollTop: 0, scrollHeight: 10000, clientHeight: 600 }
  const doc = { querySelectorAll: () => [], querySelector: () => null, scrollingElement: scroller }
  let waits = 0
  const found = await communityShare.waitForLatestPost(doc, 'tuaran', async () => { waits += 1 })
  assert.equal(found.post, null)
  assert.ok(scroller.scrollTop >= 4 * 550)
  assert.equal(waits, 48)
})

test('group chat sharing retries until the visible Share dialog appears', async () => {
  const heading = { innerText: 'Share' }
  const search = { placeholder: 'Search' }
  const dialog = {
    innerText: 'Share Search BlueV Mutual Follow Group 825 people',
    closest: () => null,
    querySelectorAll: (selector) => selector.includes('heading') ? [heading] : selector.includes('input') ? [search] : [],
  }
  let reads = 0
  const doc = { querySelectorAll: (selector) => selector.includes('xchatEmbedShare') ? [] : ++reads < 4 ? [] : [dialog] }
  let waits = 0
  const found = await communityShare.waitForShareDialog(doc, async () => { waits += 1 })
  assert.equal(found, dialog)
  assert.ok(waits >= 2)
})

test('group chat sharing only targets enabled group rows, never personal accounts', () => {
  const row = (label, disabled = false) => ({
    innerText: label,
    disabled,
    ownerDocument: { defaultView: { getComputedStyle: () => ({ pointerEvents: 'auto' }) } },
    getAttribute: (key) => key === 'aria-disabled' && disabled ? 'true' : null,
    getClientRects: () => [1],
    closest: () => null,
    contains: () => false,
  })
  const rows = [row('BlueV Mutual Follow Group 825 people'), row('NGSLin @NGSLin99'), row('Rory, Seayo and 843 others 845 people', true), row('汤臣一品 43 people')]
  const dialog = { querySelectorAll: () => rows }
  assert.deepEqual(communityShare.groupRows(dialog).map((item) => item.name), ['BlueV Mutual Follow Group', '汤臣一品'])
})

test('group chat sharing finds controls with both a label and visible text', () => {
  const button = {
    innerText: 'Send via Chat',
    ownerDocument: { defaultView: { getComputedStyle: () => ({ pointerEvents: 'auto' }) } },
    getAttribute: (key) => key === 'aria-label' ? 'Send via Chat' : null,
    getClientRects: () => [1],
    closest: () => null,
  }
  assert.equal(communityShare.findAction({ querySelectorAll: () => [button] }, /^Send via Chat$/u), button)
})

test('group chat sharing finds the share control immediately after bookmark', () => {
  const article = { querySelector: (selector) => selector.includes('bookmark') ? bookmark : null, querySelectorAll: () => [] }
  const group = { parentElement: article, querySelectorAll: () => [bookmark, share] }
  const control = () => ({
    parentElement: group,
    ownerDocument: { defaultView: { getComputedStyle: () => ({ pointerEvents: 'auto' }) } },
    getAttribute: () => null,
    getClientRects: () => [1],
    closest: (selector) => selector.includes('article[data-testid') ? article : null,
  })
  const bookmark = control()
  const share = control()
  assert.equal(communityShare.findPostShareButton(article), share)
})

test('group chat sharing stays off by default and runs on the own profile', () => {
  const rules = background.normalizedTaskRules({})
  assert.equal(rules['community-share'].enabled, false)
  assert.equal(rules['community-share'].priority, 7)
  assert.equal(rules['community-copy'].enabled, false)
  assert.equal(rules['community-copy'].priority, 7)
  assert.equal(background.communityCopySlotOpen(Date.parse('2026-11-16T08:05:00+08:00')), true)
  assert.equal(background.communityCopySlotId(8 * 60 + 5), 'morning')
  assert.equal(background.communityCopySlotOpen(Date.parse('2026-11-16T08:20:00+08:00')), false)
  assert.equal(background.onTaskPath('community-share', 'https://x.com/tuaran', { accountHandle: 'tuaran' }), true)
  assert.equal(background.onTaskPath('community-share', 'https://x.com/i/communities/11', { accountHandle: 'tuaran' }), false)
  assert.match(background.taskTabUrl('community-share', 'https://x.com/home', { accountHandle: 'tuaran', start: true }), /\/tuaran\?xrcAssistant=community-share&xrcStart=1/)
})

test('group chat sharing has one batch Send and no speed picker', async () => {
  const content = await readFile(new URL('content.js', extensionDir), 'utf8')
  const docs = await readFile(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(content, /communityPaceTableHtml\(\)|data-xrc-community-pace/)
  assert.doesNotMatch(content, /选中所有可点击的群聊后，只点一次 Send；多选后页面显示 Send separately 时，同样只点这一次。选择窗关闭或出现新提示，且没有失败提示，就记成功/)
  assert.match(docs, /书签右侧的分享按钮/)
  assert.match(docs, /没有群聊速度设置/)
})

test('comment tasks share a daily cap drawn once from 900 to 1100', async () => {
  assert.equal(receipt.COMMENT_DAILY_CAP_MIN, 900)
  assert.equal(receipt.COMMENT_DAILY_CAP_MAX, 1100)
  assert.equal(receipt.rollCommentDailyCap(0), 900)
  assert.equal(receipt.rollCommentDailyCap(0.999999999), 1100)
  const drawn = new Set()
  for (let index = 0; index < 201; index += 1) {
    const cap = receipt.rollCommentDailyCap(index / 201)
    assert.ok(cap >= 900 && cap <= 1100)
    drawn.add(cap)
  }
  assert.ok(drawn.size > 1)
  const previousChrome = globalThis.chrome
  const store = {}
  globalThis.chrome = { storage: { local: {
    async get(keys) {
      const names = Array.isArray(keys) ? keys : [keys]
      return Object.fromEntries(names.map((key) => [key, store[key]]))
    },
    async set(value) { Object.assign(store, value) },
  } } }
  try {
    const now = Date.parse('2026-11-16T15:00:00+08:00')
    store.xrcDailyReports = [{
      date: '2026-11-16', accountHandle: 'tuaran',
      counts: { timelineComments: 400, notificationComments: 300, kolComments: 199, comments: 899 },
    }]
    const first = await receipt.commentDailyBudget('tuaran', now, 0.2)
    const second = await receipt.commentDailyBudget('tuaran', now, 0.9)
    assert.equal(first.uncertain, false)
    assert.equal(first.reached, false)
    assert.equal(first.count, 899)
    assert.equal(second.cap, first.cap)
    assert.ok(first.cap >= 900 && first.cap <= 1100)
    store.xrcDailyReports[0].counts = { timelineComments: 500, notificationComments: 400, kolComments: first.cap - 900, comments: first.cap }
    const full = await receipt.commentDailyBudget('tuaran', now, 0)
    assert.equal(full.reached, true)
    assert.equal(full.cap, first.cap)
    assert.equal(full.count, first.cap)
    const tomorrow = await receipt.commentDailyBudget('tuaran', Date.parse('2026-11-17T00:10:00+08:00'), 0)
    assert.equal(tomorrow.reached, false)
    assert.equal(tomorrow.count, 0)
    assert.equal(tomorrow.cap, 900)
    const missing = await receipt.commentDailyBudget('', now, 0)
    assert.equal(missing.reached, false)
    assert.equal(missing.uncertain, true)
    const resumeAt = Date.parse('2026-11-17T00:00:00+08:00')
    const reason = `今日评论已到 ${first.cap}/${first.cap}，明天继续`
    const plan = {
      enabled: true,
      items: {
        notifications: { manualRequestedAt: now, resumeAt, reason },
        timeline: { resumeAt, reason },
        kol: { resumeAt, reason },
        'likes-posts': { resumeAt: 0, reason: '' },
      },
      rules: {
        notifications: { enabled: true, window: 'all' },
        timeline: { enabled: true, window: 'all' },
        kol: { enabled: true, window: 'all' },
        'likes-posts': { enabled: true, window: 'all' },
      },
    }
    const due = background.dueTaskModes(plan, now)
    assert.equal(due.includes('notifications'), false)
    assert.equal(due.includes('timeline'), false)
    assert.equal(due.includes('kol'), false)
    assert.equal(due.includes('likes-posts'), true)
    const content = await readFile(new URL('content.js', extensionDir), 'utf8')
    const sendAt = content.indexOf('const result = await replyOnce(next, phrase);')
    const gateAt = content.lastIndexOf('commentDailyCapStop()', sendAt)
    assert.ok(gateAt > 0 && gateAt < sendAt)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('post tasks share a daily cap drawn once from 20 to 30', async () => {
  assert.equal(receipt.POST_DAILY_CAP_MIN, 20)
  assert.equal(receipt.POST_DAILY_CAP_MAX, 30)
  assert.equal(receipt.rollPostDailyCap(0), 20)
  assert.equal(receipt.rollPostDailyCap(0.999999999), 30)
  const drawn = new Set()
  for (let index = 0; index < 11; index += 1) {
    const cap = receipt.rollPostDailyCap(index / 11)
    assert.ok(cap >= 20 && cap <= 30)
    drawn.add(cap)
  }
  assert.equal(drawn.size, 11)
  const previousChrome = globalThis.chrome
  const store = {}
  globalThis.chrome = { storage: { local: {
    async get(keys) {
      const names = Array.isArray(keys) ? keys : [keys]
      return Object.fromEntries(names.map((key) => [key, store[key]]))
    },
    async set(value) { Object.assign(store, value) },
  } } }
  try {
    const now = Date.parse('2026-11-16T15:00:00+08:00')
    store.xrcDailyReports = [{
      date: '2026-11-16', accountHandle: 'tuaran',
      counts: { posts: 10, articleDrafts: 8, siteForwards: 1, comments: 5000 },
    }]
    const first = await receipt.postDailyBudget('tuaran', now, 0.2)
    const second = await receipt.postDailyBudget('tuaran', now, 0.9)
    assert.equal(first.uncertain, false)
    assert.equal(first.reached, false)
    assert.equal(first.count, 19)
    assert.equal(second.cap, first.cap)
    assert.ok(first.cap >= 20 && first.cap <= 30)
    store.xrcDailyReports[0].counts = {
      posts: first.cap - 2,
      articleDrafts: 1,
      siteForwards: 1,
      comments: 0,
    }
    const full = await receipt.postDailyBudget('tuaran', now, 0)
    assert.equal(full.reached, true)
    assert.equal(full.cap, first.cap)
    assert.equal(full.count, first.cap)
    const tomorrow = await receipt.postDailyBudget('tuaran', Date.parse('2026-11-17T00:10:00+08:00'), 0)
    assert.equal(tomorrow.reached, false)
    assert.equal(tomorrow.count, 0)
    assert.equal(tomorrow.cap, 20)
    const missing = await receipt.postDailyBudget('', now, 0)
    assert.equal(missing.reached, false)
    assert.equal(missing.uncertain, true)
    const resumeAt = Date.parse('2026-11-17T00:00:00+08:00')
    const reason = `今日发帖已到 ${first.cap}/${first.cap}，明天继续`
    const postModes = ['poster', 'poster-premium', 'poster-x', 'poster-xhs', 'article', 'site-forward']
    const plan = {
      enabled: true,
      items: {
        notifications: { resumeAt: 0, reason: '' },
        'likes-posts': { resumeAt: 0, reason: '' },
      },
      rules: {
        notifications: { enabled: true, window: 'all' },
        'likes-posts': { enabled: true, window: 'all' },
      },
    }
    for (const mode of postModes) {
      plan.items[mode] = { manualRequestedAt: now, resumeAt, reason }
      plan.rules[mode] = { enabled: true, window: 'all' }
    }
    const due = background.dueTaskModes(plan, now)
    for (const mode of postModes) assert.equal(due.includes(mode), false, mode)
    assert.equal(due.includes('notifications'), true)
    assert.equal(due.includes('likes-posts'), true)
    const poster = await readFile(new URL('poster.js', extensionDir), 'utf8')
    const sendAt = poster.lastIndexOf('const result = await publishPost(state.currentPost, state.publishQueue[0]);')
    const gateAt = poster.lastIndexOf('holdPostDailyCap()', sendAt)
    assert.ok(gateAt > 0 && gateAt < sendAt)
    const draftAt = poster.indexOf('await publishPost(item.text, item);')
    const draftGate = poster.lastIndexOf('holdPostDailyCap()', draftAt)
    assert.ok(draftGate > 0 && draftGate < draftAt)
    const article = await readFile(new URL('articleDraft.js', extensionDir), 'utf8')
    const writeAt = article.indexOf('await writeDraft(state.draft);')
    const articleGate = article.lastIndexOf('holdPostDailyCap()', writeAt)
    assert.ok(articleGate > 0 && articleGate < writeAt)
    const forward = await readFile(new URL('siteForward.js', extensionDir), 'utf8')
    const fetchAt = forward.indexOf('const payload = await fetchTask')
    const forwardGate = forward.lastIndexOf('sharedPostBudget()', fetchAt)
    assert.ok(forwardGate > 0 && forwardGate < fetchAt)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('community tasks share a daily cap drawn once from 10 to 20', async () => {
  assert.equal(receipt.COMMUNITY_DAILY_CAP_MIN, 10)
  assert.equal(receipt.COMMUNITY_DAILY_CAP_MAX, 20)
  assert.equal(receipt.rollCommunityDailyCap(0), 10)
  assert.equal(receipt.rollCommunityDailyCap(0.999999999), 20)
  const drawn = new Set()
  for (let index = 0; index < 11; index += 1) {
    const cap = receipt.rollCommunityDailyCap(index / 11)
    assert.ok(cap >= 10 && cap <= 20)
    drawn.add(cap)
  }
  assert.equal(drawn.size, 11)
  const previousChrome = globalThis.chrome
  const store = {}
  globalThis.chrome = { storage: { local: {
    async get(keys) {
      const names = Array.isArray(keys) ? keys : [keys]
      return Object.fromEntries(names.map((key) => [key, store[key]]))
    },
    async set(value) { Object.assign(store, value) },
  } } }
  try {
    const now = Date.parse('2026-11-16T15:00:00+08:00')
    store.xrcDailyReports = [{
      date: '2026-11-16', accountHandle: 'tuaran',
      counts: { communityShares: 9, posts: 40, comments: 2000 },
    }]
    const first = await receipt.communityDailyBudget('tuaran', now, 0.2)
    const second = await receipt.communityDailyBudget('tuaran', now, 0.9)
    assert.equal(first.uncertain, false)
    assert.equal(first.reached, false)
    assert.equal(first.count, 9)
    assert.equal(second.cap, first.cap)
    assert.ok(first.cap >= 10 && first.cap <= 20)
    store.xrcDailyReports[0].counts.communityShares = first.cap
    const full = await receipt.communityDailyBudget('tuaran', now, 0)
    assert.equal(full.reached, true)
    assert.equal(full.cap, first.cap)
    assert.equal(full.count, first.cap)
    const tomorrow = await receipt.communityDailyBudget('tuaran', Date.parse('2026-11-17T00:10:00+08:00'), 0)
    assert.equal(tomorrow.reached, false)
    assert.equal(tomorrow.count, 0)
    assert.equal(tomorrow.cap, 10)
    const missing = await receipt.communityDailyBudget('', now, 0)
    assert.equal(missing.reached, false)
    assert.equal(missing.uncertain, true)
    const resumeAt = Date.parse('2026-11-17T00:00:00+08:00')
    const reason = `今日社群已到 ${first.cap}/${first.cap}，明天继续`
    const plan = {
      enabled: true,
      items: {
        'community-share': { manualRequestedAt: now, resumeAt, reason },
        notifications: { resumeAt: 0, reason: '' },
        'likes-posts': { resumeAt: 0, reason: '' },
      },
      rules: {
        'community-share': { enabled: true, window: 'all' },
        notifications: { enabled: true, window: 'all' },
        'likes-posts': { enabled: true, window: 'all' },
      },
    }
    const due = background.dueTaskModes(plan, now)
    assert.equal(due.includes('community-share'), false)
    assert.equal(due.includes('notifications'), true)
    assert.equal(due.includes('likes-posts'), true)
    const share = await readFile(new URL('communityShare.js', extensionDir), 'utf8')
    const clickAt = share.indexOf('send.click();')
    const gateAt = share.lastIndexOf('readCommunityDailyBudget()', clickAt)
    assert.ok(gateAt > 0 && gateAt < clickAt)
    assert.ok(share.indexOf('selected.size >= shareRoom') > 0)
    assert.ok(share.indexOf('selected.size >= shareRoom') < clickAt)
  } finally {
    globalThis.chrome = previousChrome
  }
})

test('old 30-minute follow batch rest is pulled in to the current pace gap', async () => {
  const previousChrome = globalThis.chrome
  const previousDateNow = Date.now
  const now = Date.parse('2026-11-02T15:00:00+08:00')
  Date.now = () => now
  const stored = { xrcTaskSchedule: {
    priorityOrderVersion: background.PRIORITY_ORDER_VERSION,
    priorityScoreVersion: background.PRIORITY_SCORE_VERSION,
    followBackNightVersion: 1, followBackAllDayVersion: 1, sharedFollowCadenceVersion: 1,
    followPriorityVersion: 1, notificationsPriorityVersion: 1,
    likeDetectionVersion: 2, replyRiskVersion: 2,
    rules: { 'mutual-targetFollow': { pace: 'medium', minGapMs: 30 * 60000, priority: 7, window: 'all', enabled: true } },
    items: { 'mutual-targetFollow': { resumeAt: now + 30 * 60000, reason: '每确认 15 个后休息 30 分钟' } },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.followSessionVersion, 1)
    assert.equal(plan.rules['mutual-targetFollow'].minGapMs, 5 * 60000)
    assert.equal(plan.items['mutual-targetFollow'].resumeAt, now + 5 * 60000)
  } finally {
    globalThis.chrome = previousChrome
    Date.now = previousDateNow
  }
})

test('crash-risk guards: no tab migration, window cap, deduped tab removal, staggered reload', async () => {
  const source = await readFile(new URL('background.js', extensionDir), 'utf8')
  assert.doesNotMatch(source, /chrome\.windows\.create\(\{\s*tabId/)
  assert.match(source, /const MAX_TASK_WINDOWS = 3/)
  assert.match(source, /taskWindowCount\(tabs\) >= MAX_TASK_WINDOWS/)
  assert.match(source, /abandonInFlight\.has\(id\)/)
  assert.doesNotMatch(source, /\.map\(\(tab\) => chrome\.tabs\.reload\(tab\.id\)\)/)
})

test('X task titles collapse nested unread counts and labels without stripping ordinary handles', () => {
  const strip = vm.runInNewContext([
    contentSnippet(/  const ACCOUNT_TITLE_RE = .+;/, 'ACCOUNT_TITLE_RE'),
    contentSnippet(/  const TASK_TITLE_RE = .+;/, 'TASK_TITLE_RE'),
    contentSnippet(/  function stripManagedTaskTitle\(title\) \{[\s\S]*?\n  \}/, 'stripManagedTaskTitle'),
    'stripManagedTaskTitle',
  ].join('\n'))
  const prefix = '@tuaran003 · 评论首页 · '
  assert.equal(strip(('(12) ' + prefix).repeat(1250) + '(10) Home / X'), '(12) Home / X')
  assert.equal(strip(prefix + '(12) Home / X'), '(12) Home / X')
  assert.equal(strip('@tuaranx · 评论回复 · 评论回复'), '')
  assert.equal(strip('(2) @someone · Original / X'), '(2) @someone · Original / X')
  assert.equal(strip('评论首页 · Home / X'), 'Home / X')
})

test('smart scheduler prioritizes own-tweet replies and ages waiting tasks', () => {
  const now = Date.parse('2026-10-28T13:00:00+08:00')
  const base = {
    enabledAt: now - 6 * 60 * 60000,
    rules: {
      notifications: { enabled: true, priority: 10, minGapMs: 0 },
      timeline: { enabled: true, priority: 8, minGapMs: 0 },
      kol: { enabled: true, priority: 8, minGapMs: 0 },
      'likes-posts': { enabled: true, priority: 4, minGapMs: 0 },
    },
    items: {},
  }
  assert.equal(background.dueTaskModes({ ...base, queue: ['likes-posts', 'kol', 'timeline', 'notifications'] }, now)[0], 'notifications')
  const aged = {
    ...base,
    items: {
      notifications: { resumeAt: now + 60000 },
      timeline: { lastRunAt: now - 5 * 60000 },
      'likes-posts': { lastRunAt: now - 4 * 60 * 60000 },
    },
  }
  const due = background.dueTaskModes(aged, now)
  assert.equal(due.includes('notifications'), false)
  assert.ok(due.indexOf('likes-posts') < due.indexOf('timeline'))
})

test('poster-mutual is enabled by default for every X account and limited to six daily slots', async () => {
  const previousChrome = globalThis.chrome
  const previousDateNow = Date.now
  assert.equal(background.defaultTaskRules()['poster-mutual'].enabled, true)
  assert.equal(background.normalizedTaskRules({})['poster-mutual'].enabled, true)

  const migrated = { xrcTaskSchedule: {
    enabled: true, current: '', items: {},
    rules: { 'poster-mutual': { enabled: false } },
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: migrated[key] } },
    async set(value) { Object.assign(migrated, value) },
  } }, alarms: { async create() {}, async clear() {} } }
  try {
    const plan = await background.readTaskSchedule()
    assert.equal(plan.rules['poster-mutual'].enabled, true)
    assert.equal(plan.posterMutualDefaultVersion, 1)
    assert.equal(migrated.xrcTaskSchedule.rules['poster-mutual'].enabled, true)
  } finally {
    globalThis.chrome = previousChrome
  }

  const at = (time) => Date.parse(`2026-10-28T${time}:00+08:00`)
  const rules = background.normalizedTaskRules({})
  const base = { enabledAt: at('07:00'), rules, items: {} }
  assert.equal(background.dueTaskModes(base, at('07:59')).includes('poster-mutual'), false)
  assert.equal(background.dueTaskModes(base, at('08:00')).includes('poster-mutual'), true)
  assert.equal(background.dueTaskModes(base, at('09:30')).includes('poster-mutual'), true)
  assert.equal(background.dueTaskModes(base, at('22:00')).includes('poster-mutual'), false)

  const stored = { xrcTaskSchedule: {
    enabled: false, current: 'poster-mutual', items: {},
    rules: background.defaultTaskRules(), posterMutualDefaultVersion: 1,
  } }
  globalThis.chrome = { storage: { local: {
    async get(key) { return { [key]: stored[key] } },
    async set(value) { Object.assign(stored, value) },
  } }, alarms: { async create() {}, async clear() {} } }
  try {
    const slots = ['09:00', '10:05', '12:05', '14:05', '16:05', '18:35']
    for (const time of slots) {
      const now = at(time)
      Date.now = () => now
      await background.noteScheduledAction({ task: 'tweet-post', result: 'success' })
      const plan = await background.readTaskSchedule()
      if (time === '09:00') {
        assert.equal(plan.items['poster-mutual'].mutualDaily.count, 1)
        assert.equal(plan.items['poster-mutual'].mutualNextAt, at('10:00'))
        assert.equal(background.dueTaskModes(plan, at('09:30')).includes('poster-mutual'), false)
        assert.equal(background.dueTaskModes(plan, at('10:00')).includes('poster-mutual'), true)
      }
    }
    const plan = await background.readTaskSchedule()
    assert.equal(plan.items['poster-mutual'].mutualDaily.count, 6)
    assert.equal(plan.items['poster-mutual'].mutualNextAt, Date.parse('2026-10-29T08:00:00+08:00'))
    assert.match(plan.items['poster-mutual'].reason, /6\/6/)
    Date.now = () => at('20:00')
    assert.equal(background.dueTaskModes(plan, at('20:00')).includes('poster-mutual'), false)
    assert.equal(background.dueTaskModes(plan, Date.parse('2026-10-29T08:00:00+08:00')).includes('poster-mutual'), true)
  } finally {
    globalThis.chrome = previousChrome
    Date.now = previousDateNow
  }
})
