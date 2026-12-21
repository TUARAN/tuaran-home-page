import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const store = {};
globalThis.XrcInteractionAgentPool = require('../../tools/x-reply-clipboard-extension/interactionAgentPool.js');
globalThis.chrome = {
  runtime: { onMessage: { addListener() {} }, onInstalled: { addListener() {} }, onStartup: { addListener() {} } },
  alarms: { onAlarm: { addListener() {} }, create() {}, clear() {} },
  storage: { local: { async get(key) { return typeof key === 'string' ? { [key]: store[key] } : { ...store }; }, async set(v) { Object.assign(store, v); } }, onChanged: { addListener() {} } },
  tabs: { onRemoved: { addListener() {} }, onUpdated: { addListener() {} } },
};
const bg = require('../../tools/x-reply-clipboard-extension/background.js');

test('人格行：空人格不加，中英文各自成句', () => {
  assert.equal(bg.personaWritingLine({}), '');
  const zh = bg.personaWritingLine({ role: 'AI 工具作者', tone: '先给结论' });
  assert.match(zh, /定位：AI 工具作者/);
  assert.match(zh, /说话方式：先给结论/);
  assert.match(bg.personaWritingLine({ tone: 'brief' }, true), /Voice: brief/);
});

test('withPersona 只追加到写作提示词，不碰其他字段', () => {
  const out = bg.withPersona({ replyCommentPrompt: 'A', plannerSystemPrompt: 'P', postXPrompt: '' }, 'LINE');
  assert.equal(out.replyCommentPrompt, 'A\n\nLINE');
  assert.equal(out.plannerSystemPrompt, 'P');
  assert.equal(out.postXPrompt, '');
});

test('readAiSettings 按当前账号带上人格', async () => {
  store.xrcAccountHandle = '@Tuaran';
  store.xrcAgentProfilesV1 = { accounts: { tuaran: { persona: { role: '独立开发者', tone: '口语' } } } };
  const settings = await bg.readAiSettings('zh');
  assert.match(settings.replyCommentPrompt, /定位：独立开发者/);
  assert.match(settings.replyTimelinePrompt, /说话方式：口语/);
});

test('本地未保存人格时使用账号池内置人格写入，且不写入主号姓名或域名', async () => {
  store.xrcAccountHandle = '@tarsixseveneig1';
  delete store.xrcAgentProfilesV1;
  const settings = await bg.readAiSettings('zh');
  assert.match(settings.replyCommentPrompt, /主号。技术作家\/个人站长/);
  assert.doesNotMatch(settings.replyCommentPrompt, /涂智岩|2aran\.com/);
});
