import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFile } from 'node:fs/promises'
const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/content.js', import.meta.url), 'utf8')

test('plugin confirmation waits for a choice, rejects concurrent requests, and restores focus', async () => {
  const definition = source.match(/  function pluginConfirm\(message, title = "确认操作", okLabel = "确认"\) \{[\s\S]*?\n  \}/)[0]
  let overlay, restored = 0
  const previous = { focus: () => restored++ }
  const document = {
    activeElement: previous,
    getElementById: () => ({ append: node => { overlay = node } }),
    createElement: () => {
      const nodes = Object.fromEntries(['strong', 'p', '[data-cancel]', '[data-ok]'].map(key => [key, { focus() { document.activeElement = this } }]))
      return { querySelector: key => nodes[key], addEventListener(key, callback) { this[key] = callback }, remove() { this.removed = true } }
    },
  }
  const context = vm.createContext({ document, PANEL_ID: 'panel' })
  vm.runInContext(`let pluginConfirmPending = false; ${definition}; globalThis.confirm = pluginConfirm`, context)
  const pending = context.confirm('Details', 'Title')
  assert.equal(overlay.querySelector('p').textContent, 'Details')
  assert.equal(overlay.querySelector('strong').textContent, 'Title')
  assert.equal(await context.confirm('Duplicate'), false)
  overlay.querySelector('[data-cancel]').onclick()
  assert.equal(await pending, false)
  assert.equal(restored, 1)
  const next = context.confirm('Again')
  overlay.querySelector('[data-ok]').onclick()
  assert.equal(await next, true)
  const escape = context.confirm('Escape')
  overlay.keydown({ key: 'Escape', preventDefault() {}, stopPropagation() {} })
  assert.equal(await escape, false)
})

test('X 排班只保存任务参数，移除旧开关，保留时间窗、频率与优先级', () => {
  const defaults = source.match(/  function ensureScheduleRuleDefaults[\s\S]*?\n  \}/)[0]
  const ctx = vm.createContext({ defaultSchedulePriority: () => 5, state: { cardDailyQuota: 3 }, postApi: null })
  vm.runInContext(defaults, ctx)
  const previous = { enabled: false, window: 'night', pace: 'slow', priority: 8 }
  assert.deepEqual({ ...ctx.ensureScheduleRuleDefaults('timeline', previous) }, { window: 'night', pace: 'slow', priority: 8 })
  assert.equal(previous.enabled, false)
  assert.equal(ctx.ensureScheduleRuleDefaults('poster-premium').window, 'all')
})

test('X 手动暂停后可恢复为候选，不立即执行、不清除冷却和风险限制', async () => {
  const definition = source.match(/  async function resumeTaskInSchedule[\s\S]*?\n  \}/)[0]
  const calls = []
  const task = { manualStopped: true, blocked: true, resumeAt: 12345, reason: '已手动停止' }
  const feedback = {}
  let busy = false
  const ctx = vm.createContext({
    taskSchedule: { items: { timeline: task } }, TASK_MODE_LABELS: { timeline: '评论首页' }, state: {},
    isTaskActionBusy: () => busy, setTaskActionBusy: (_, value) => { busy = value },
    isScheduleWaitReason: reason => reason === '等待中',
    document: { getElementById: () => ({ querySelector: () => feedback }) }, PANEL_ID: 'panel',
    renderPanel() {}, refreshScheduleView() { calls.push('refresh') },
    async sendExtensionMessage(message) { calls.push({ ...message }); return { ok: true } }
  })
  vm.runInContext(definition, ctx)
  await Promise.all([ctx.resumeTaskInSchedule('timeline'), ctx.resumeTaskInSchedule('timeline')])
  assert.deepEqual(calls, [{ type: 'xrc-task-manual-resume', mode: 'timeline' }, 'refresh'])
  assert.match(feedback.textContent, /已恢复为候选任务/)
  assert.equal(task.resumeAt, 12345)
  assert.equal(task.blocked, true)
  assert.equal(busy, false)
  task.reason = '等待中'
  await ctx.resumeTaskInSchedule('timeline')
  assert.equal(calls.length, 2)
})

test('draft tools appear only on draft tasks and clear when switching to premium or text posts', () => {
  const definition = source.match(/  function syncDebugDraftTools\(panel, mode\) \{[\s\S]*?\n  \}/)[0]
  const tools = { hidden: true }
  const context = vm.createContext({ panel: { querySelector: () => tools } })
  vm.runInContext(`${definition}; globalThis.sync = syncDebugDraftTools`, context)
  for (const mode of ['poster-x', 'poster-premium', 'poster-xhs', 'poster', 'article']) {
    context.sync(context.panel, mode)
    assert.equal(tools.hidden, !['poster-x', 'poster-xhs'].includes(mode), mode)
  }
})

test('X 单一候选列表保留拖拽排序、总启停和私信提示，取消参与勾选', () => {
  assert.doesNotMatch(source, /data-xrc-library-|xrc-schedule-card-enable|data-xrc-schedule-enabled|setParticipation|未排班|启动已选任务/)
  assert.match(source, /aria-label="全部任务"><h3>全部任务/)
  assert.match(source, /data-xrc-schedule-toggle/)
  assert.match(source, /type: "xrc-schedule-queue-move"/)
  assert.match(source, /row\.draggable = phase !== "now"/)
  assert.match(source, /每个会话最近最多 8 条文字会交给已配置的模型/)
})
