import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../../tools/x-reply-clipboard-extension/content.js', import.meta.url), 'utf8')
const loopApi = createRequire(import.meta.url)('../../tools/x-reply-clipboard-extension/loop.js')
function definition(name) {
  const start = source.indexOf('  function ' + name + '(')
  assert.notEqual(start, -1)
  return source.slice(start, source.indexOf('\n  }', start) + 4)
}
const script = new vm.Script([
  source.slice(source.indexOf('  function isPromoted('), source.indexOf('  function kolLeaderboardMarket(')),
  ...['textOf', 'onExtensionRuntimeMessage', 'automationWarningNodes', 'dailyPostLimitNodes',
    'dailyPostLimitVisible', 'duplicateReplyWarningVisible'].map(definition),
  ...['AUTOMATION_WARNING_RE', 'DAILY_POST_LIMIT_RE', 'DUPLICATE_REPLY_RE'].map((name) =>
    source.split('\n').find((line) => line.startsWith('  const ' + name + ' ='))),
].join('\n'))

const submittedAt = Date.parse('2027-01-02T03:45:00Z')
const snowflake = (offset) => String((BigInt(submittedAt + offset - 1288834974657) << 22n) + 12345n)
const draft = '第一段正文。\n\n第二段，保留  空格。'
const sender = { id: 'test', url: 'chrome-extension://test/background.js' }
const message = { type: 'xrc-post-readback', accountHandle: '@Author', submittedAt, text: draft }

function node(selectors, attrs = {}, textContent = '', ...children) {
  const item = {
    textContent, innerText: textContent,
    getAttribute: (name) => attrs[name] ?? null,
    matches: (selector) => selector.split(', ').some((key) => selectors.includes(key)),
    closest(selector) { return this.matches(selector) ? this : this.parentElement?.closest(selector) || null },
    contains(other) { return this === other || children.some((child) => child.contains(other)) },
    querySelectorAll(selector) {
      return children.flatMap((child) => [...(child.matches(selector) ? [child] : []), ...child.querySelectorAll(selector)])
    },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null },
  }
  for (const child of children) child.parentElement = item
  return item
}

function post({ handle = 'Author', id = snowflake(1000), links, body = draft, header = '', extra, inBody = false } = {}) {
  const href = '/' + handle + '/status/' + id
  const anchors = (links ?? [href]).map((path) => node(['a[href*="/status/"]'], { href: path }))
  const text = node(['div[lang][dir="auto"]'], {}, body, ...(inBody ? anchors : []))
  const article = node(['article', 'article[role="none"]'], { role: 'none' }, '',
    ...(inBody ? [] : anchors), text, ...(extra ? [extra] : []))
  return node(['[role="article"][data-href]'], { 'data-href': href }, header + body, article)
}

function read(posts, options = {}) {
  const profile = options.account ?? 'author'
  const main = node(['main'], {}, '', ...posts)
  const document = node([], {}, '', ...(options.noMain ? posts : [main]),
    ...(profile ? [node(['nav a[aria-label="Profile"]'], { href: '/' + profile })] : []),
    ...(options.switcher ? [node(['[data-testid="SideNav_AccountSwitcher_Button"]'], {}, options.switcher)] : []),
    ...(options.warning ? [node(['[role="alert"]'], {}, options.warning)] : []))
  const context = vm.createContext({
    document, loopApi, PANEL_ID: 'panel', lastKnownAccountHandle: 'author',
    window: { location: { origin: 'https://x.com', pathname: options.path || '/AUTHOR' } },
    chrome: { runtime: { id: 'test', getURL: (path) => 'chrome-extension://test/' + path } },
    state: options.state || {}, postApi: null, riskRoundPending: () => false,
    ensureExtensionContext: () => true,
  })
  script.runInContext(context)
  let result
  const asyncReply = context.onExtensionRuntimeMessage({ ...message, ...options.message }, options.sender || sender,
    (value) => { result = { ...value } })
  assert.equal(asyncReply, false)
  return result
}

test('readback matches the exact original text and full precision ID on profile and home without a time node', () => {
  const expected = { ok: true, accountHandle: 'author', statusId: snowflake(1000) }
  assert.deepEqual(read([post()]), expected)
  assert.deepEqual(read([post({ id: snowflake(-120001) }), post()], { path: '/home' }), expected)
  const href = '/Author/status/' + snowflake(1000)
  assert.deepEqual(read([post({ links: [href, href + '/analytics'] })]), expected)
})

test('readback rejects missing, ambiguous, wrong-author and stale evidence without disclosing text', () => {
  const href = '/Author/status/' + snowflake(1000)
  for (const posts of [
    [], [post(), post({ id: snowflake(1100) })], [post({ id: snowflake(-120001) })],
    [post({ id: snowflake(120001) })], [post({ id: '12345' })], [post({ handle: 'someone' })],
    [post({ links: [] })], [post({ links: [href, href] })], [post({ links: [href + '/analytics'] })],
    [post({ links: [href.replace('Author', 'Other')] })], [post({ links: [href, '/someone/status/333'] })],
    [post({ inBody: true })], [post({ body: draft.split('\n')[0] })], [post({ body: draft + '更多' })],
    [post({ body: draft.replace('\n\n', '\n') })], [post({ body: draft.replace('  ', ' ') })],
    [post({ extra: node(['div[lang][dir="auto"]'], {}, draft) })], [post({ extra: post() })],
    [post({ header: 'You reposted\n' })], [post({ header: 'Replying to @reader\n' })],
    [post({ extra: node(['[data-testid="socialContext"]'], {}, '已转帖') })],
    [post({ extra: node(['[aria-label="Ad"]']) })], [node(['[role="dialog"]'], {}, '', post())],
  ]) assert.deepEqual(read(posts), { ok: false })
})

test('readback requires a same-extension background message, active matching account and a risk-free profile or home', () => {
  for (const options of [
    { sender: { id: 'other' } }, { sender: { id: 'test', tab: { id: 10 } } },
    { sender: { id: 'test', url: 'https://x.com' } }, { account: '' }, { account: 'different' },
    { account: 'different', switcher: '@author' }, { warning: 'Your account has been locked' },
    { path: '/someone' }, { path: '/Author/with_replies' }, { path: '/compose/post' }, { noMain: true },
    { state: { riskPaused: true } }, { state: { poster: { riskCooldownUntil: Date.now() + 60000 } } },
    { warning: 'This request looks like it might be automated' }, { warning: 'daily post limit' },
    { message: { submittedAt: undefined } }, { message: { text: '' } }, { message: { accountHandle: 'other' } },
  ]) assert.deepEqual(read([post()], options), { ok: false })
})
