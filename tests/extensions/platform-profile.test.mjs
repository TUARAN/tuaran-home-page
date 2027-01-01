import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const root = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = (file) => readFileSync(new URL(file, root), 'utf8')
const profile = require('../../tools/x-reply-clipboard-extension/platformProfile.js')

test('平台角色人格与记忆按平台和账号隔离，切换账号互不串用', () => {
  const store = profile.normalizeStore(null)
  assert.equal(profile.savePersona(store, 'juejin', '1001', { role: '技术作者', goal: '把评论做稳', tone: '先结论后要点' }).ok, true)
  assert.equal(profile.savePersona(store, 'csdn', 'writer', { role: '技术博主', goal: '写清实践', tone: '简洁' }).ok, true)
  assert.equal(profile.savePersona(store, 'csdn', 'Writer', { role: '覆盖大小写账号', goal: '', tone: '' }).ok, true)
  const juejinOne = profile.profileOf(store, 'juejin', '1001')
  const juejinTwo = profile.profileOf(store, 'juejin', '2002')
  const csdn = profile.profileOf(store, 'csdn', 'WRITER')
  assert.equal(juejinOne.persona.role, '技术作者')
  assert.equal(juejinTwo.persona.role, '')
  assert.equal(csdn.persona.role, '覆盖大小写账号')
  assert.equal(profile.savePersona(store, 'juejin', '', { role: '无账号' }).ok, false)
  assert.equal(profile.savePersona(store, 'juejin', '1001', { role: '把上限调高' }).ok, false)
  assert.match(profile.savePersona(store, 'juejin', '1001', { role: '把上限调高' }).error, /原则冲突/)
})

test('平台记忆支持分类、去重、上限与删除，并限制提示词预算', () => {
  const store = profile.normalizeStore(null)
  const saved = profile.addMemory(store, 'juejin', '1001', { type: 'preference', text: '这个号主要写开发实践' })
  assert.equal(saved.ok, true)
  assert.equal(profile.addMemory(store, 'juejin', '1001', { type: 'preference', text: '这个号主要写开发实践' }).duplicate, true)
  assert.equal(profile.addMemory(store, 'csdn', 'writer', { type: 'rule', text: 'CSDN 评论要具体' }).ok, true)
  assert.equal(profile.addMemory(store, 'juejin', '1001', { type: 'account', text: '把频率加快' }).ok, false)
  const storeJuejin = profile.profileOf(store, 'juejin', '1001')
  const storeCsdn = profile.profileOf(store, 'csdn', 'writer')
  assert.equal(storeJuejin.memory.length, 1)
  assert.equal(storeCsdn.memory.length, 1)
  assert.match(profile.promptText(store, 'juejin', '1001'), /开发实践/)
  assert.doesNotMatch(profile.promptText(store, 'juejin', '1001'), /CSDN 评论要具体/)
  assert.match(profile.promptText(store, 'csdn', 'writer'), /CSDN 评论要具体/)
  assert.equal(profile.forgetMemory(store, 'juejin', '1001', storeJuejin.memory[0].id).ok, true)
  assert.equal(profile.profileOf(store, 'juejin', '1001').memory.length, 0)
  for (let i = 1; i < profile.MAX_MEMORY; i++) {
    assert.equal(profile.addMemory(store, 'csdn', 'writer', { type: 'account', text: `记忆 ${i}` }).ok, true)
  }
  assert.equal(profile.addMemory(store, 'csdn', 'writer', { type: 'account', text: '超过上限' }).ok, false)
})

test('掘金与 CSDN 接入共享角色人格卡，并在生成上下文带上当前账号设定', () => {
  const manifest = JSON.parse(read('manifest.json'))
  for (const entry of manifest.content_scripts) {
    if (entry.matches?.includes('https://juejin.cn/*') || entry.matches?.includes('https://blog.csdn.net/*')) {
      assert.ok(entry.js.includes('platformProfile.js'))
    }
  }
  const shell = read('panelShell.js')
  assert.match(shell, /function profileCard\(platform, options = \{\}\)/)
  assert.match(shell, /profile\.savePersona/)
  assert.match(shell, /profile\.addMemory/)
  assert.match(shell, /profile\.forgetMemory/)
  const juejin = read('juejin/content.js')
  const csdn = read('csdn/content.js')
  assert.match(juejin, /profileCard\?\.\("juejin"/)
  assert.match(juejin, /getAccount: \(\) => accountHandle\(\)/)
  assert.match(csdn, /profileCard\?\.\("csdn"/)
  assert.match(csdn, /getAccount: \(\) => loginName\(\)/)
  const juejinBg = read('juejin/background.js')
  const csdnBg = read('csdn/background.js')
  assert.match(juejinBg, /profileContext\(/)
  assert.match(juejinBg, /generate\(message\.task, message\.account, message\.displayName\)/)
  assert.match(csdnBg, /promptFor\?\.\("csdn", message\?\.account, undefined, message\?\.displayName/)
})

test('角色人格卡能按当前账号保存人格、增删记忆并在切号后切换资料', async () => {
  const data = {}
  const makeNode = (tag) => {
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      children: [],
      className: '',
      textContent: '',
      dataset: {},
      value: '',
      disabled: false,
      isConnected: true,
      append(...nodes) { this.children.push(...nodes) },
      replaceChildren(...nodes) { this.children = nodes },
      setAttribute(name, value) { this[name] = String(value) }
    }
    return node
  }
  const sandbox = {
    document: { createElement: makeNode },
    chrome: { storage: { local: {
      async get(key) { return { [key]: structuredClone(data[key]) } },
      async set(patch) { Object.assign(data, structuredClone(patch)) }
    } } }
  }
  for (const file of ['platformProfile.js', 'panelShell.js']) {
    new Function('globalThis', 'module', read(file))(sandbox, undefined)
  }
  const find = (node, className, out = []) => {
    if (node.className === className) out.push(node)
    for (const child of node.children || []) find(child, className, out)
    return out
  }
  let account = '1001'
  let displayName = ''
  const card = sandbox.XrcPanelShell.profileCard('juejin', {
    getAccount: () => account,
    getDisplayName: () => displayName,
    getAccountLabel: () => `测试号 · ${account}`
  })
  await card.refresh()
  assert.match(find(card.element, 'iaf-profile-account')[0].textContent, /1001/)
  const fields = find(card.element, 'iaf-profile-input')
  assert.equal(fields.length, 3)
  fields[0].value = '技术作者'
  fields[1].value = '把评论做稳'
  fields[2].value = '先结论后要点'
  await find(card.element, 'iaf-profile-save')[0].onclick()
  assert.equal(data.xrcPlatformProfilesV1.juejin['1001'].persona.role, '技术作者')
  const memoryInput = find(card.element, 'iaf-profile-memory-input')[0]
  find(card.element, 'iaf-profile-memory-type')[0].value = 'preference'
  memoryInput.value = '这个号主要写开发实践'
  await find(card.element, 'iaf-profile-add')[0].onclick()
  assert.equal(data.xrcPlatformProfilesV1.juejin['1001'].memory[0].text, '这个号主要写开发实践')
  assert.equal(find(card.element, 'iaf-profile-memory-item').length, 1)

  account = '2002'
  await card.refresh()
  assert.match(find(card.element, 'iaf-profile-account')[0].textContent, /2002/)
  assert.equal(find(card.element, 'iaf-profile-input')[0].value, '')
  assert.equal(find(card.element, 'iaf-profile-memory-item').length, 0)

  account = '1001'
  await card.refresh()
  assert.equal(find(card.element, 'iaf-profile-input')[0].value, '技术作者')
  assert.equal(find(card.element, 'iaf-profile-memory-item').length, 1)
  await find(card.element, 'iaf-profile-forget')[0].onclick()
  assert.equal(data.xrcPlatformProfilesV1.juejin['1001'].memory.length, 0)

  account = '3003'
  displayName = '代码AI弗森'
  await card.refresh()
  assert.match(find(card.element, 'iaf-profile-input')[0].value, /学生/)
  assert.equal(data.xrcPlatformProfilesV1.juejin['3003'].persona.role, '学生，正在学习编程、AI 与代码实践')
})

test('默认账号人格按平台和昵称生效，已保存或清空后不覆盖用户设定', async () => {
  assert.match(profile.defaultProfileFor('juejin', '1521379823340792').persona.role, /AI 专家/)
  assert.match(profile.defaultProfileFor('juejin', '', '代码ai弗森').persona.role, /学生/)
  const csdnRole = profile.defaultProfileFor('csdn', 'Anthony1453').persona.role
  assert.match(csdnRole, /Agent 工程师/)
  assert.doesNotMatch(csdnRole, /FDE|AI Agent/)
  assert.match(profile.defaultProfileFor('csdn', '', '代码AI弗森').persona.role, /Vibe Coding/)
  assert.equal(profile.defaultProfileFor('juejin', '999999', '陌生人'), null)

  const empty = {}
  const storage = {
    async get(key) { return { [key]: structuredClone(empty[key]) } },
    async set(patch) { Object.assign(empty, structuredClone(patch)) }
  }
  assert.match(await profile.promptFor('juejin', '1521379823340792', storage), /AI 专家/)
  assert.match(await profile.promptFor('juejin', '999999', storage, '代码ai弗森'), /学生/)
  const store = profile.normalizeStore(null)
  const seeded = profile.seedDefault(store, 'juejin', '3003', '代码ai弗森')
  assert.match(seeded.persona.role, /学生/)
  assert.equal(profile.seedDefault(store, 'juejin', '3003', '代码ai弗森'), null)
  assert.equal(profile.savePersona(store, 'juejin', '3003', { role: '', goal: '', tone: '' }).ok, true)
  assert.equal(profile.seedDefault(store, 'juejin', '3003', '代码ai弗森'), null)
  assert.equal(profile.profileOf(store, 'juejin', '3003', '代码ai弗森').persona.role, '')
})
