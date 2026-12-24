import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const extension = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)
const read = (file) => readFileSync(new URL(file, extension), 'utf8')
const docs = readFileSync(new URL('../../app/(site)/resources/x-reply-clipboard-extension/docs/ManualChapters.jsx', import.meta.url), 'utf8')
const csdnCore = require('../../tools/x-reply-clipboard-extension/csdn/core.js')

test('群发文案与说明集中在大互动理论，我的只保留群发对象和引用跳转', () => {
  assert.ok(docs.includes(csdnCore.DEFAULT_CONTENT), '文档应包含 CSDN 默认群发文案')
  assert.match(docs, /id="csdn-broadcast"/)
  assert.match(docs, /id="model-invite"/)
  assert.match(docs, /id="platform-profile"/)
  assert.doesNotMatch(docs, /文案可在「我的」修改|文案和群发对象在「我的」/)

  const csdn = read('csdn/content.js')
  assert.doesNotMatch(csdn, /ui\.contentInput|"群发文案"|官方粉丝群发支持|读取文章并预览|csdnia-mine-note/)
  assert.doesNotMatch(csdn, /发送前请确认群发对象与文案/)
  assert.match(csdn, /https:\/\/x\.2aran\.com\/theory#csdn-broadcast/)
  assert.match(csdn, /群发规则与默认文案 ↗/)
})

test('各平台我的共用卡片只留操作与文档链接，不再内嵌说明', () => {
  const shell = read('panelShell.js')
  assert.match(shell, /docsLink\("agent-persona-memory"/)
  assert.match(shell, /docsLink\("model-invite"/)
  assert.doesNotMatch(shell, /按当前登录账号保存：角色定位/)
  assert.doesNotMatch(shell, /例如：技术作者|例如：这周先把技术文章评论做稳/)

  const agentChat = read('agentChat.js')
  assert.match(agentChat, /"agent-persona-memory"/)
  assert.match(agentChat, /"model-invite"/)
  assert.doesNotMatch(agentChat, /只作用于当前账号|对话里让它记住的事|默认开箱即用，可换成自己的接口/)
  assert.doesNotMatch(agentChat, /智能体以谁的身份说话|用哪个模型、长什么样/)
  assert.doesNotMatch(agentChat, /例如：中文 AI 工具圈|例如：这周先把评论回复做稳|例如：先给结论/)

  for (const file of ['juejin/content.js', 'csdn/content.js', 'xhs/studio.js', 'github/content.js']) {
    assert.match(read(file), /(?:modelCard|profileCard)/, file)
  }
})
