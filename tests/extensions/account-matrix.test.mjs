import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { accountIdentity, ACCOUNT_MATRIX, ACCOUNT_PROJECTS } from '../../lib/interaction/accountMatrix.js'
import { profileMatchesEnglishMarket } from '../../lib/interaction/marketProfile.js'
import { showcaseAccounts } from '../../lib/x/workbench/showcase.js'
import { WORKBENCH_PLATFORMS } from '../../lib/x/workbench/platforms.mjs'

const source = file => readFileSync(new URL('../../tools/x-reply-clipboard-extension/' + file, import.meta.url), 'utf8')

test('站长公开名录和矩阵逐个匹配，保留指定的六个昵称，简介和产品入口各有对应', () => {
  const preserved = ACCOUNT_MATRIX.filter(row => row.keepName).map(row => [row.platform, row.handle, row.name])
  assert.deepEqual(preserved, [
    ['x', 'tarsixseveneig1', '矿工阿三'],
    ['juejin', '1521379823340792', '掘金安东尼'],
    ['juejin', '1549656962134619', '代码AI弗森'],
    ['xhs', '68b313f9000000001901d07e', '掘金安东尼'],
    ['csdn', 'aifs2025', '代码AI弗森'],
    ['csdn', 'anthony1453', '掘金安东尼'],
  ])
  const key = (platform, handle) => platform + ':' + handle.toLowerCase()
  assert.deepEqual(ACCOUNT_MATRIX.map(row => key(row.platform, row.handle)).sort(),
    WORKBENCH_PLATFORMS.flatMap(p => showcaseAccounts(p.id).map(handle => key(p.id, handle))).sort())
  assert.equal(new Set(ACCOUNT_MATRIX.map(row => row.bio)).size, ACCOUNT_MATRIX.length)
  for (const row of ACCOUNT_MATRIX) {
    assert.ok(row.focus && row.bio.length <= 160 && row.name)
    assert.equal(accountIdentity(row.platform, '@' + row.handle.toUpperCase()), row)
    const project = ACCOUNT_PROJECTS[row.project]
    assert.match(project.href, /^https:\/\//)
    if (row.market === 'en') {
      assert.ok(profileMatchesEnglishMarket(row.name, row.bio))
      assert.match(row.bio, /Blogger Alliance/)
    } else assert.ok(row.bio.includes(project.label), row.handle)
  }
})

function mockNode() {
  return {
    dataset: {}, children: [],
    replaceChildren(...nodes) { this.children = nodes },
    append(...nodes) { this.children.push(...nodes) },
    setAttribute(name, value) { this[name] = value },
  }
}

test('每个平台加载同一套账号资料，切号或退出后无法复制上一个账号的文案', async () => {
  const copied = []
  const ctx = vm.createContext({
    document: { createElement: mockNode },
    navigator: { clipboard: { writeText: async text => copied.push(text) } },
  })
  for (const file of ['interactionAgentPool.js', 'panelShell.js']) vm.runInContext(source(file), ctx)
  const manifest = JSON.parse(source('manifest.json'))
  const panels = manifest.content_scripts.filter(item => item.js.includes('panelShell.js'))
  assert.ok(panels.length >= WORKBENCH_PLATFORMS.length)
  for (const { js } of panels) {
    assert.equal(js.filter(file => file === 'interactionAgentPool.js').length, 1)
    const consumer = js.find(file => ['platformProfile.js', 'agentChat.js', 'github/content.js'].includes(file))
    assert.ok(js.indexOf('interactionAgentPool.js') < js.indexOf(consumer))
  }
  const panel = mockNode()
  const paint = ctx.XrcPanelShell.paintAccountCopy
  for (const row of ACCOUNT_MATRIX) {
    paint(panel, row.platform, '@' + row.handle.toUpperCase())
    assert.equal(panel.hidden, false)
    const [name, bio, buttons] = panel.children
    assert.equal(name.textContent, row.name)
    assert.equal(bio.textContent, row.bio)
    for (const button of buttons.children) await button.onclick()
    assert.deepEqual(copied.splice(0), [row.name, row.bio])
    paint(panel, row.platform, '')
    assert.equal(panel.hidden, true)
    assert.equal(panel.children.length, 0)
    await buttons.children[1].onclick()
    assert.equal(copied.length, 0)
  }
  for (const [platform, handle] of [['x', 'TUARAN'], ['csdn', '掘金安东尼'], ['github', 'TuaranX'], ['x', 'unknown']]) {
    paint(panel, platform, handle)
    assert.equal(panel.hidden, true)
  }
  let active = 'aifs2025'
  paint(panel, 'csdn', () => active)
  active = 'anthony1453'
  await panel.children[2].children[0].onclick()
  assert.deepEqual(copied, [])
  assert.equal(panel.children[0].textContent, '掘金安东尼')
  active = ''
  await panel.children[2].children[1].onclick()
  assert.equal(panel.hidden, true)
  assert.deepEqual(copied, [])

  let confirmed = false
  paint(panel, 'juejin', () => '1549656962134619', ctx.document, async () => confirmed)
  await panel.children[2].children[0].onclick()
  assert.deepEqual(copied, [])
  confirmed = true
  await panel.children[2].children[0].onclick()
  assert.deepEqual(copied.splice(0), ['代码AI弗森'])

  paint(panel, 'csdn', 'aifs2025')
  ctx.navigator.clipboard = null
  await panel.children[2].children[0].onclick()
  assert.match(panel.children[3].textContent, /手动复制/)
})

test('掘金与 CSDN 按登录 ID 取默认角色，即使平台昵称过期也不串人设', () => {
  const ctx = vm.createContext({})
  vm.runInContext(source('platformProfile.js'), ctx)
  const { defaultProfileFor } = ctx.XrcPlatformProfile
  assert.match(defaultProfileFor('csdn', 'AIFS2025', '安东尼与AI').persona.role, /Vibe Coding/)
  assert.match(defaultProfileFor('juejin', '1549656962134619', '掘金安东尼').persona.role, /学生/)
  assert.match(defaultProfileFor('csdn', 'Anthony1453', '代码AI弗森').persona.role, /Agent 工程师/)
})
