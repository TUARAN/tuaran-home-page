import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { bundle } from '../package-assets.mjs'

test('public and private evaluation sections have different disclosure levels', t => {
  const dir = mkdtempSync(join(tmpdir(), 'oas-eval-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const home = join(dir, 'index.html')
  execFileSync(process.execPath, [fileURLToPath(new URL('../render-overview.mjs',import.meta.url)),home])
  const html = readFileSync(home,'utf8')
  assert.match(html,/id="eval-samples"/)
  assert.match(html, /id="production-review" hidden/)
  assert.match(html, /id="openclaw-demo"/)
  assert.match(html, /回复已受理 · 终端待确认/)
  assert.equal((html.match(/class="demo-stage"/g) || []).length, 3)
  assert.doesNotMatch(html, /XM725|DeepSeek-V4|订阅号 ID|cmcc-newmsg|APP_ACCESS_TOKEN/)
  assert.doesNotMatch(html, /未订购|企业 ID|模型 Key|retest-1225/)
  assert.ok(html.includes(readFileSync(new URL("../lib/iterations.html", import.meta.url), "utf8")))
  assert.match(html, /href="#iterations"/)
  assert.equal((html.match(/class="eval-line"/g)||[]).length,12)
  assert.doesNotMatch(html,/验证方法|判定指标|TLS|1\.0\.10|\/api\/history|执行回执|12 轮实测依据/)
  assert.doesNotMatch(html, /mango-reuse|OpenClaw 能力复用对照表/)
  const details = new Map(bundle()).get('/details')[1]
  assert.doesNotMatch(html, /mango-capacity|混合负载估算/)
  assert.match(details, /href="#mango-capacity"/)
  const capacity = details.split('id="mango-capacity"')[1].split('</section>')[0]
  assert.match(capacity, /正式问答并发<\/dt><dd>1 条/)
  assert.match(capacity, /全局准入上限[\s\S]*实测到达峰值[\s\S]*混合负载估算/)
  assert.match(capacity, /未做持续压测/)
  assert.match(capacity, /跨版本样本/)
  const table = details.match(/<table id="mango-reuse">([\s\S]*?)<\/table>/)[1]
  assert.equal((table.match(/scope="row"/g) || []).length, 19)
  assert.match(table, /Agent Loop 执行循环.*模型请求会进入/)
  assert.match(table, /联网搜索.*自研中间件/)
  assert.match(table, /首轮限时 15 秒.*自动补查/)
  assert.match(details, /order1506.*随 reference1519 上线/)
  assert.match(details, /漏写引用时用已有资料重新整理/)
  assert.doesNotMatch(html, /order1506/)
  assert.match(details, /continue1497.*正式入口已切换/)
  assert.match(details, /首轮上限 15 秒.*至少 7.5 秒/)
  assert.match(table, /正式短信入口.*复用情况与验证依据.*状态/)
  assert.match(table, /智能程度.*响应速度.*回答质量.*模型成本/s)
  assert.equal((table.match(/class="reuse-light /g) || []).length, 19)
  assert.match(table, /响应速度<.*11.63 秒和 9.64 秒.*reuse-light red">未达标/)
  assert.match(table, /reuse-light yellow">待复核/)
  assert.match(table, /reuse-light green">通过/)
  assert.match(table, /summary1527.*access1524.*dialog1534.*待上线/)
  assert.match(table, /卡片目录.*飞书玩法库与业务问答库/)
  assert.match(table, /芒果卡人设与推荐.*核验素材/)
  assert.match(table, /工具调用.*只开放公开检索.*最多 2 次/)
  assert.equal(details.match(/href="#mango-reuse"/g).length, 2)
  assert.doesNotMatch(html, /mango-architecture|mango-path|postback\.data|mango-harness|plan1413|warm1404|Harness 现状/)
  assert.match(details, /href="#demo-title">消息演示<\/a>\s*<a href="#mango-architecture">架构现状<\/a>\s*<a href="#mango-harness">Harness 现状/)
  const architecture = details.match(/id="mango-architecture"([\s\S]*?)<\/section>/)?.[1]
  assert.match(architecture, /按钮回传解析与事件分流 · 真机待验证[\s\S]*规则快查[\s\S]*模型规划[\s\S]*回复编排/)
  assert.deepEqual([...architecture.matchAll(/name="mango-path" value="(\w+)"/g)].map(m => m[1]), ['direct', 'semantic', 'slow', 'menu', 'action', 'dialog'])
  assert.match(architecture, /id="mango-dialog-check".*正式短信 · summary1527.*隔离回放 · dialog1534.*你能干嘛.*我想比套餐.*我是广东号码.*啥啊.*真机待验证/s)
  assert.doesNotMatch(html, /mango-dialog-check|套餐连续追问/)
  assert.match(architecture, /id="mango-response-timing"[\s\S]*12 秒 · 提醒[\s\S]*10 条等待语[\s\S]*45 秒 · 降级[\s\S]*60 秒 · 截止/)
  assert.match(details, /href="#mango-response-timing"/)
  assert.doesNotMatch(html, /mango-response-timing/)
  assert.ok(details.indexOf('id="mango-architecture"') < details.indexOf('id="mango-harness"'))
  const harness = details.match(/id="mango-harness"([\s\S]*?)<\/section>/)?.[1]
  const iterations = details.match(/id="mango-iterations"([\s\S]*?)<\/section>/)?.[1]
  assert.match(iterations, /region1522.*号码归属地追问.*已上线/)
  assert.match(iterations, /reference1519.*人物指代与话题切换.*已上线/)
  assert.match(iterations, /summary1527.*跨轮会话摘要.*已上线/)
  assert.match(iterations, /dialog1534.*套餐比较与业务追问.*待上线/)
  assert.match(harness, /业务追问.*待上线/)
  assert.match(harness, /会话摘要.*已上线/)
  assert.doesNotMatch(html, /region1522|reference1519|summary1527|dialog1534/)
  assert.doesNotMatch(harness, /迭代记录|short1426/)
  assert.match(iterations, /迭代记录[\s\S]*short1426[\s\S]*近 3 轮[\s\S]*5 轮[\s\S]*latency1228[\s\S]*reason1228[\s\S]*related1228[\s\S]*tariff1228[\s\S]*plan1413/)
  assert.match(harness, /OpenClaw 入站插件/)
  assert.match(harness, /混合架构 · 规则快查与模型规划/)
  assert.match(harness, /根据请求选择一条路径[\s\S]*规则快查[\s\S]*模型规划[\s\S]*按任务核验/)
  assert.match(harness, /DeepSeek 判断意图/)
  assert.match(harness, /分段回执/)
  assert.match(harness, /模型规划上限<\/dt><dd>12 秒[\s\S]*路由共享预算<\/dt><dd>25 秒/)
  assert.match(harness, /核对目标城市和每个日期/)
  assert.match(harness, /不能推算整体提速/)
  assert.match(harness, /href="\/message-audit"/)
  for (const page of [html, details]) {
    const snapshot = page.match(/id="mango-services"([\s\S]*?)<\/section>/)?.[1]
    assert.match(snapshot, /2026 年 12 月 28 日 09:23/)
    assert.match(snapshot, /运行、就绪、回调验签均通过/)
    assert.match(snapshot, /两项检查均未通过证书校验/)
    assert.doesNotMatch(snapshot, /https?:|1[3-9]\d{9}/)
    const table = page.match(/<table class="demo-access" id="message-access">([\s\S]*?)<\/table>/)?.[1]
    assert.ok(table)
    assert.match(page, /href="#message-access"/)
    assert.match(table, /Channel 插件方式[\s\S]*当前 API 直连方式/)
    assert.match(table, /未绑定[\s\S]*已接入/)
    assert.deepEqual([...table.matchAll(/<th scope="row">([^<]+)</g)].map(m => m[1]),
      ['验证进度', '鉴权', '消息接收', '消息回复', '主动发送', 'OpenClaw 镜像', '适配逻辑'])
    assert.doesNotMatch(table, /https?:|1[3-9]\d{9}|(?:ak_|app_)[a-zA-Z0-9]+|[a-f0-9]{24,}/)
  }
  assert.equal((details.match(/<b>验证方法/g)||[]).length,12)
  assert.equal((details.match(/<b>判定指标/g)||[]).length,12)
  assert.match(details,/12 轮实测依据/)
})

test('both pages link to the same dated dashboard updates, separate from image versions', () => {
  const details = new Map(bundle()).get('/details')[1]
  const log = readFileSync(new URL('../lib/iterations.html', import.meta.url), 'utf8')
  assert.equal((log.match(/datetime="2026-12-23T/g) || []).length, 5)
  assert.doesNotMatch(log, /https?:|\/api\/|密钥|密码|请求 ID/)
  assert.ok(details.includes(log))
  assert.ok(details.indexOf(log) > details.indexOf('id="chapters"'))
  assert.ok(details.indexOf(log) < details.indexOf('<footer'))
  assert.match(details, /href="#iterations"/)
})

test('OpenClaw demo distinguishes model replies from business verification and keeps details private', () => {
  const details = new Map(bundle()).get('/details')[1]
  assert.match(details, /id="openclaw-demo"/)
  assert.match(details, /DeepSeek-V4\.1-Flash-1017/)
  assert.match(details, /XM725/)
  assert.match(details, /订阅号通过 HTTP 回调/)
  assert.doesNotMatch(details, /尚未配置通道凭证|通道凭证预留/)
  assert.match(details, /未授权对话返回 401/)
})

test('Mango inventory separates the public summary from the private chapters and Markdown', async () => {
  const { renderDashboard } = await import('../lib/render-dashboard.mjs')
  const home = renderDashboard(readFileSync(new URL('../site/index.html', import.meta.url), 'utf8'), false)
  const assets = new Map(bundle())
  const details = assets.get('/details')[1]
  const [type, markdown] = assets.get('/mango-inventory.md')
  assert.equal(type, 'text/markdown')
  assert.match(home, /href="\/details#mango-inventory"/)
  const summary = home.match(/<p class="inventory-summary">([^<]+)<\/p>/)[1]
  assert.match(summary, /35 条业务问答和 18 个玩法/)
  assert.match(summary, /8 项业务和 17 个玩法支持先发文字引导，再发卡片/)
  assert.match(details, /套餐与叠加包/)
  assert.match(markdown, /新增 5 条，修订 4 条/)
  assert.doesNotMatch(home, /2025年10月1日|会员发放分界|原始2G套餐/)
  assert.equal(summary.split('。').filter(Boolean).length, 2)
  assert.doesNotMatch(home, /feishu\.|195\/195|问问详情|超级芒盒/)
  assert.match(details, /<details open>\s*<summary>三、语料接入与验证记录<\/summary>/)
  assert.doesNotMatch(home, /mango-inventory\.md|rcs\.10086|InboundMessageNotification|keywords\.json|workbuddy取消授权/)
  assert.match(details, /href="\/mango-inventory.md" download=/)
  const archive = details.match(/<details id="mango-versions">([\s\S]*?)<\/details>/)[1]
  assert.match(archive, /芒果卡智能体 · 镜像档案[\s\S]*OpenClaw-新消息[\s\S]*OpenClaw-Custom-1\.0\.0[\s\S]*openclaw-1\.0\.0/)
  assert.doesNotMatch(archive, /Chatbot|1\.0\.10|AgentScope/)
  assert.match(details, /Chatbot 智能体 · 镜像档案/)
  assert.doesNotMatch(home, /mango-versions|openclaw-1\.0\.0|project-menu/)
  const titles = [...markdown.matchAll(/^## (.+)$/gm)]
  assert.equal(titles.length, 6)
  for (const [, title] of titles) assert.ok(details.includes('<summary>' + title + '</summary>'))
  for (const entry of ['keywords.json', 'workbuddy取消授权', 'InboundMessageNotification', '单个号码发送状态报告', '升级资格查询']) {
    assert.ok(details.includes(entry) && markdown.includes(entry))
  }
  assert.doesNotMatch(markdown, /\/home\/|\/Users\/|\/api\/mango\/|1[3-9]\d{9}|[a-f0-9]{24,}/)
})

test('deployment notes are only in the authenticated assets', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'oas-private-report-'))
  t.after(() => rmSync(dir, {recursive: true, force: true}))
  const file = join(dir, 'notes.md')
  const marker = 'private-report-test-only'
  writeFileSync(file, '### ' + marker)
  const env = {...process.env, OAS_CORPUS_REPORT: file}
  const home = join(dir, 'index.html')
  const output = join(dir, 'bundle.mjs')
  for (const [script, target] of [['render-overview.mjs', home], ['package-assets.mjs', output]]) {
    execFileSync(process.execPath, [fileURLToPath(new URL('../' + script, import.meta.url)), target], {env})
  }
  const {privateAssets} = await import(output)
  assert.ok(!readFileSync(home, 'utf8').includes(marker))
  assert.ok(privateAssets.get('/details')[1].includes(marker))
  assert.ok(privateAssets.get('/mango-inventory.md')[1].includes(marker))
})
