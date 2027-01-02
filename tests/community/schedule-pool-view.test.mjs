import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { readOwnerTaskPool } from '../../lib/community/schedulePool.js'

const source = new URL('../../app/(x)/x-workbench/ops/SchedulePool.jsx', import.meta.url)
const require = createRequire(source)
const { code } = await require('next/dist/build/swc').transform(await readFile(source, 'utf8'), {
  filename: source.pathname,
  jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } }, target: 'es2022' },
  module: { type: 'commonjs' },
})

// 从真实的站长投影生成同名账号，保留平台特有的任务名、人设和状态。
const at = Date.parse('2027-01-01T11:02:00+08:00')
const results = [
  ['x', '对话优先', 'running', 4, 9, ['timeline', 'likes-posts', 'site-forward', 'reply-dm']],
  ['juejin', '减少对话', 'cooling', -4, -1, ['articleComment', 'pinComment', 'pin', 'checkin']],
  ['xhs', '均衡轮换', 'ready', 0, 5, ['comment', 'private', 'poster']],
  ['csdn', '连接优先', 'paused', 0, 3, ['article-comment', 'follow']],
  ['zhihu', '表态优先', 'ready', 4, 8, ['like']],
  ['toutiao', '连接优先', 'waiting', 4, 6, ['follow']],
].map(([platform, strategy, state, weight, score, ids]) => ({
  platform, account_handle: 'alice',
  tasks_json: JSON.stringify({ poolPlatform: platform, pool: {
    at, strategy, tasks: ids.map(id => ({ id, state, weight, score })),
  } }),
}))
const accounts = await readOwnerTaskPool({ prepare: () => ({ bind: () => ({ all: () => ({ results }) }) }) }, at)

// 仅替代浏览器中的心跳和网络，实际执行筛选控件的事件，再渲染 JSX。
function mount(t) {
  let cursor, effect, refresh, response = { ok: true, data: { accounts } }
  const state = []
  const exports = {}
  vm.runInNewContext(code, {
    exports, AbortController,
    document: { addEventListener() {}, removeEventListener() {} },
    setInterval(fn, ms) { assert.equal(ms, 60000); refresh = fn },
    clearInterval() {},
    require(name) {
      if (name === 'react') return {
        useEffect(fn) { effect = fn },
        useState(initial) {
          const key = cursor++
          if (!(key in state)) state[key] = initial
          return [state[key], value => { state[key] = value }]
        },
      }
      if (name === '../api') return { call(path, options) {
        assert.equal(path, '/pool')
        assert.deepEqual(Object.keys(options), ['signal'])
        return response
      } }
      if (name.endsWith('.css')) return {}
      return require(name)
    },
  })
  function tree() { cursor = 0; return exports.default() }
  function html() { return renderToStaticMarkup(tree()) }
  function find(node, type, match) {
    if (Array.isArray(node)) return node.map(child => find(child, type, match)).find(Boolean)
    if (node?.type === type && match(node.props)) return node.props
    if (node?.props) return find(node.props.children, type, match)
  }
  assert.match(html(), /读取排班中/)
  t.after(effect())
  return {
    html,
    click(label) {
      find(tree(), 'button', props => [props.children].flat()[0] === label).onClick()
    },
    select(label, value) {
      find(tree(), 'select', props => props['aria-label'] === label).onChange({ target: { value } })
    },
    async update(next) { response = next; refresh(); await Promise.resolve() },
  }
}

const text = html => html.replace(/<[^>]*>/g, '')
const tasks = html => [...html.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map(match => text(match[1]))

test('按七类动作排列，合并跨平台任务标题并保留每条回执，感知和账号维护不混计', async t => {
  const view = mount(t)
  await Promise.resolve()
  const html = view.html()
  assert.deepEqual([...html.matchAll(/<h3[^>]*>(.*?)<\/h3>/g)].map(match => match[1]),
    ['感知', '表态', '对话', '传播', '连接', '创作', '收束', '维护'])
  assert.match(html, /14 项互动候选 · 1 项账号维护/)
  assert.match(html, /读帖、查看主页、选择目标.*不单独计数/)
  assert.doesNotMatch(text(html), /感知\d/)
  assert.equal(tasks(html).length, 15)
  assert.equal(html.match(/<h4>评论<\/h4>/g)?.length, 1)
  assert.equal(html.match(/href="\/theory#agent-comments"/g)?.length, 1)
  assert.match(html, /href="\/theory#juejin-checkin"/)
  const comments = tasks(html.split('<h4>评论</h4>')[1].split('</ul>')[0])
  assert.equal(comments.length, 5)
  assert.match(comments[0], /X · @alice评论首页.*对话优先人设 \+4 · 9 分执行中11:02 上报/)
  assert.match(comments[1], /掘金 · @alice首页文章评论.*减少对话人设 -4 · -1 分冷却或时段等待/)
  assert.match(comments[2], /掘金 · @alice首页沸点评论/)
  assert.match(comments[3], /小红书 · @alice评论推荐页.*均衡轮换5 分可调度/)
  assert.match(comments[4], /CSDN · @alice评论文章.*连接优先3 分已暂停/)
})

test('筛选只改变展示，换平台保留动作，过期账号不会回退到同名账号', async t => {
  const view = mount(t)
  await Promise.resolve()
  view.select('按平台筛选', 'zhihu')
  assert.match(tasks(view.html())[0], /知乎 · @alice点赞内容.*可调度/)
  view.select('按平台筛选', 'toutiao')
  assert.match(tasks(view.html())[0], /今日头条 · @alice关注作者.*等待中/)
  view.select('按平台筛选', '')
  view.click('对话')
  assert.equal(tasks(view.html()).length, 6)
  view.select('按账号筛选', 'xhs:alice')
  assert.equal(tasks(view.html()).length, 1)
  assert.match(tasks(view.html())[0], /小红书 · @alice评论推荐页/)
  view.select('按平台筛选', 'juejin')
  assert.equal(tasks(view.html()).length, 2)
  view.click('连接')
  assert.match(view.html(), /当前筛选下没有候选任务/)
  view.click('只看账号维护')
  assert.equal(tasks(view.html()).length, 1)
  assert.match(tasks(view.html())[0], /签到补签/)
  view.click('感知')
  assert.equal(tasks(view.html()).length, 0)
  view.click('全部动作')
  view.select('按平台筛选', '')
  view.select('按账号筛选', 'xhs:alice')
  await view.update({ ok: true, data: { accounts: accounts.filter(row => row.platform !== 'xhs') } })
  assert.match(view.html(), /所选账号暂无回执/)
  assert.equal(tasks(view.html()).length, 0)
})

test('读取失败、无近期回执和恢复更新分开显示，不留下过期的任务行', async t => {
  const view = mount(t)
  await Promise.resolve()
  await view.update({ ok: false, data: null })
  assert.match(view.html(), /role="alert".*稍后自动重试/)
  assert.doesNotMatch(view.html(), /任务池回执|互动候选|@alice/)
  await view.update({ ok: true, data: { accounts: [] } })
  assert.match(view.html(), /近 5 分钟没有任务池回执/)
  assert.doesNotMatch(view.html(), /role="alert"|互动候选|@alice/)
  await view.update({ ok: true, data: { accounts } })
  assert.equal(tasks(view.html()).length, 15)
})
