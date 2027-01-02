import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const cssUrls = [
  '../../app/(x)/x-workbench/frame.module.css',
  '../../app/(x)/x-workbench/board.module.css',
  '../../app/(x)/x-workbench/platformDataBoard.module.css',
  '../../app/(x)/x-workbench/ui.module.css',
].map((path) => new URL(path, import.meta.url))
const homeUrl = new URL('../../app/(x)/x-workbench/WorkbenchClient.jsx', import.meta.url)
const operatorUrl = new URL('../../app/(x)/x-workbench/OperatorClient.jsx', import.meta.url)
const agentTabUrl = new URL('../../app/(x)/x-workbench/AgentTab.jsx', import.meta.url)

const read = async () => {
  const [css, home, operator, agentTab] = await Promise.all([
    Promise.all(cssUrls.map((url) => readFile(url, 'utf8').catch(() => ''))).then((parts) => parts.join('\n')),
    readFile(homeUrl, 'utf8'),
    readFile(operatorUrl, 'utf8'),
    readFile(agentTabUrl, 'utf8'),
  ])
  return [css, home, operator, agentTab]
}

test('H5 有统一盒模型、三层断点与刘海屏安全区', async () => {
  const [css] = await read()
  assert.match(css, /\.app, \.app \*, \.app \*::before, \.app \*::after \{ box-sizing: border-box; \}/)
  for (const width of [960, 640, 380]) assert.match(css, new RegExp(`@media \\(max-width: ${width}px\\)`))
  assert.match(css, /env\(safe-area-inset-top/)
  assert.match(css, /env\(safe-area-inset-bottom/)
})

test('H5 平台总览与详情页签按手机标准堆叠', async () => {
  const [css] = await read()
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*\.platformRow \{/)
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*\.agentGrid \{ grid-template-columns: 1fr;/)
  assert.match(css, /\.detailTabs \{/)
  assert.match(css, /\.agentPickerCard \{/)
  assert.match(css, /\.scope summary \{/)
})

test('首页账号卡是机器人头像 + 身份行 + 无底色数据行，数据行四列排布', async () => {
  const [css, home] = await read()
  assert.match(css, /\.agentRobot \{ flex: none; width: 42px;/)
  assert.match(css, /\.metricRow \{ display: flex;/)
  assert.doesNotMatch(css, /agentMain|heroValue|heroMissing|heroSkeleton|metricList|grid-template-areas: "head head"/)
  assert.match(home, /<AgentRobotAvatar handle=\{agent\.handle\} src=\{agent\.profile\?\.avatarUrl\}/)
  assert.match(home, /s\.metricRow/)
  assert.doesNotMatch(home, /s\.metricHero/)
})

test('首页加载态用骨架条，状态由卡片 chip 统一表达', async () => {
  const [, home] = await read()
  assert.match(home, /u\.skeleton/)
  assert.match(home, /s\.statusChip/)
  assert.match(home, /未采集/)
  assert.match(home, /判断.*账号策略跨平台排班/)
  assert.match(home, /推广自己.*获客.*创作者收益/)
  assert.match(home, /站长的互动记录.*不会自动公开/)
  assert.doesNotMatch(home, /从读者的提问里|写成下一篇内容/)
  assert.doesNotMatch(home, /选择想排班的任务|勾选任务/)
  assert.match(home, /href="#platform-overview">看站长实测/)
  assert.match(home, /<CreatorJoin platform=\{platformMeta.label\}/)
  assert.doesNotMatch(home, /s\.actionRow/)
})

test('后台账号切换只留账号胶囊，绑定与配对表单保留', async () => {
  const [, , operator, agentTab] = await read()
  assert.doesNotMatch(operator, /s\.accountSelect|<select/)
  assert.match(operator, /<AgentTab accounts=\{accounts\} active=\{handle\} onSelect=\{setHandle\}/)
  assert.match(agentTab, /s\.accountChips/)
  assert.match(agentTab, /s\.bindForm/)
  assert.match(agentTab, /s\.pairRow/)
  assert.doesNotMatch(`${operator}\n${agentTab}`, /ScheduleTab|PosterTab/)
})

test('后台只做账号绑定与插件配对，不设额度和人格', async () => {
  const [, , operator, agentTab] = await read()
  assert.doesNotMatch(agentTab, /本月额度|PERSONA_FIELDS|'\/profile|addMemory/)
  assert.doesNotMatch(operator, /\/usage|usage=/)
  assert.match(operator, /插件会同步站点人格/)
})

test('首页插件现场不显示站长操作', async () => {
  const monitor = await readFile(new URL('../../app/(x)/x-workbench/MonitorSection.jsx', import.meta.url), 'utf8')
  assert.doesNotMatch(monitor, /站长操作|sendCommand|flow-start|ext-update/)
})
