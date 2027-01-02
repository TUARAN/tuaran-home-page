import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { xPageNeighbors } from '../../app/(x)/x-workbench/tabs.js'

const page = (rel) => readFile(new URL(`../../app/${rel}`, import.meta.url), 'utf8')

test('上一页 / 下一页按导航顺序串起智能体与读本入口，圆桌归入产品分组', () => {
  assert.equal(xPageNeighbors('/x-workbench').group.label, '产品')
  assert.equal(xPageNeighbors('/x-workbench').next.href, '/theory')
  assert.equal(xPageNeighbors('/docs').group.label, '读本')
  assert.equal(xPageNeighbors('/docs').next, null)
  assert.equal(xPageNeighbors('/theory').group.label, '读本')
  assert.equal(xPageNeighbors('/theory').prev.href, '/x-workbench')
  assert.equal(xPageNeighbors('/theory').next, null)
  assert.equal(xPageNeighbors('/calendar').group.label, '产品')
  assert.equal(xPageNeighbors('/calendar').next.href, '/theory')
  assert.equal(xPageNeighbors('/roundtable').group.label, '产品')
  assert.deepEqual(xPageNeighbors('/grokbot'), { group: null, prev: null, next: null })
  assert.deepEqual(xPageNeighbors('/nope'), { group: null, prev: null, next: null })
})

test('五个入口页都用共用外壳，顶栏高亮指向自己，标题统一后缀', async () => {
  const pages = [
    ['(x)/x-workbench/WorkbenchClient.jsx', '/x-workbench', null],
    ['(site)/resources/big-interaction-whitepaper/page.jsx', '/theory', 'bookTitle'],
    ['(site)/resources/big-interaction-whitepaper/roundtable/page.jsx', '/roundtable', 'title'],
  ]
  for (const [rel, active, titleVar] of pages) {
    const source = await page(rel)
    assert.match(source, new RegExp(`<XPage[\\s\\S]*?active="${active}"`), rel)
    assert.match(source, /intro=/, rel)
    assert.doesNotMatch(source, /<XSiteFrame|<ManualPaper|BookIdentity/, rel)
    if (titleVar) assert.ok(source.includes(`title: { absolute: \`\${${titleVar}}｜大互动\` }`), rel)
  }
})

test('插件页用共用外壳，标题统一后缀', async () => {
  const source = await page('(site)/resources/x-reply-clipboard-extension/page.jsx')
  assert.match(source, /<XPage[\s\S]*?active="\/extension"/)
  assert.match(source, /intro=/)
  assert.doesNotMatch(source, /<XSiteFrame|<PageContainer|font-mono text-\[10px\]/)
  assert.match(source, /title: \{ absolute: '大互动智能体插件｜大互动' \}/)
})

test('后台入口收进账号菜单，站长叫站长后台，普通用户叫账号与插件', async () => {
  const [frame, menu] = await Promise.all([page('(x)/x-workbench/XSiteFrame.jsx'), page('(x)/x-workbench/AccountMenu.jsx')])
  // 账号动作不再并排堆在顶栏：头像按钮 + role="menu" 弹层收纳账号、后台、退出
  assert.match(frame, /<AccountMenu returnTo=\{returnTo\} \/>/)
  assert.match(menu, /className=\{s\.avatarBtn\}[^>]*aria-haspopup="menu"/)
  assert.match(menu, /role="menu"/)
  assert.match(menu, /href="\/x-workbench\/ops">\{isOwner \? '站长后台' : '账号与插件'\}/)
  assert.match(menu, /href=\{logoutHref\}>退出登录</)
  assert.doesNotMatch(`${frame}\n${menu}`, /开发中|className=\{s\.accountBar\}|className=\{s\.cta\}/)
})

test('站长后台有独立外框：回大互动、标题与分区，排班和动作明细只给站长', async () => {
  const [opsFrame, operator] = await Promise.all([page('(x)/x-workbench/ops/OpsFrame.jsx'), page('(x)/x-workbench/OperatorClient.jsx')])
  assert.match(opsFrame, /href="\/x-workbench"/)
  assert.match(opsFrame, /role="tablist"/)
  assert.doesNotMatch(opsFrame, /WORKBENCH_MENU_GROUPS|XSiteFrame/)
  assert.match(operator, /<OpsFrame /)
  assert.doesNotMatch(operator, /XSiteFrame|只对站长开放/)
  assert.match(operator, /\{ id: 'schedule', label: '排班', owner: true \}/)
  assert.match(operator, /\{ id: 'events', label: '动作明细', owner: true \}/)
  assert.match(operator, /isOwner \? '站长后台' : \(platform === 'x' \? '账号与插件' : '插件状态'\)/)
})

test('首页账号卡按账号使用真实头像，加载失败恢复对应机器人', async () => {
  const avatar = await page('(x)/x-workbench/AgentRobotAvatar.jsx')
  const client = await page('(x)/x-workbench/WorkbenchClient.jsx')
  assert.match(client, /<AgentRobotAvatar handle=\{agent\.handle\}/)
  assert.ok(avatar.includes('/images/x-agents/${key}.jpg'))
  assert.match(avatar, /onError=\{\(\) => setFailed\(key\)\}/)
  assert.match(client, /<Audience data=\{selected\.audience\}/)
  assert.match(client, /正在关注.*粉丝/)
  for (const [constName, palette] of [
    ['BLUE_MINER', '#2563eb'],
    ['AMBER_CAPTAIN', '#d97706'],
    ['GREEN_THIRTEEN', '#15803d'],
    ['VIOLET_SCANNER', '#7c3aed'],
    ['NIGHT_DIGGER', '#1e293b'],
  ]) {
    assert.match(avatar, new RegExp(`const ${constName} = \\([\\s\\S]*?fill="${palette}"`), constName)
  }
  for (const [handle, constName] of [
    ['tarsixseveneig1', 'BLUE_MINER'],
    ['tuaranx', 'AMBER_CAPTAIN'],
    ['tuaran003', 'GREEN_THIRTEEN'],
    ['drbenjamin81269', 'NIGHT_DIGGER'],
    ['drbenjamin5102', 'VIOLET_SCANNER'],
  ]) {
    assert.match(avatar, new RegExp(`${handle}: ${constName}`), handle)
  }
  assert.match(avatar, /mhcncheboklldif: ROSE_LANTERN/)
  assert.match(avatar, /GENERIC/)
  assert.match(avatar, /viewBox="0 0 48 48"/)
})

test('实践篇默认展示 v6 Harness，保留旧链接并区分对话协议', async () => {
  const source = await page('(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx')
  const flow = source.slice(source.indexOf('<Section id="flow"'), source.indexOf('<Section id="states"'))
  assert.match(flow, /id="system-architecture-v5"/)
  assert.match(flow, /id="system-architecture-v6"[^>]*>系统结构图 · v6 智能体 Harness/)
  assert.match(flow, /xrc-harness\/v3/)
  assert.match(flow, /<details[\s\S]+system-architecture-v5-harness\.png[\s\S]+system-architecture-v4\.png/)
  assert.doesNotMatch(flow, /src="[^"]*system-architecture-v[45]/)
  assert.match(source, /id="agent-rules"[\s\S]+href="#system-architecture-v6"/)
})
