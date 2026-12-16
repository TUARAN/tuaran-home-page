import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
globalThis.chrome = {
  runtime: { onMessage: { addListener() {} }, onInstalled: { addListener() {} }, onStartup: { addListener() {} } },
  alarms: { onAlarm: { addListener() {} }, create() {}, clear() {} },
  storage: { local: { async get() { return {}; }, async set() {} }, onChanged: { addListener() {} } },
  tabs: { onRemoved: { addListener() {} }, onUpdated: { addListener() {} } },
};
const bg = require('../../tools/x-reply-clipboard-extension/background.js');
const light = require('../../tools/x-reply-clipboard-extension/statusLight.js');
const extensionDir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url);

const at = (iso) => Date.parse(iso);

test('每日计划：缺省为 0 目标、全天，旧数据照常可读', () => {
  assert.deepEqual(bg.normalizeDailyPlan(undefined), { target: 0, startHour: 0, endHour: 24 });
  assert.deepEqual(bg.normalizeDailyPlan({ target: 9999, startHour: -3, endHour: 30 }), { target: 500, startHour: 0, endHour: 24 });
  assert.equal(bg.paceForDailyTarget(0), '');
  assert.equal(bg.paceForDailyTarget(60), 'slow');
  assert.equal(bg.paceForDailyTarget(150), 'medium');
  assert.equal(bg.paceForDailyTarget(151), 'fast');
});

test('每日计划：活跃时段按上海时间判断，支持跨零点', () => {
  const plan = { target: 0, startHour: 9, endHour: 18 };
  assert.equal(bg.dailyPlanHoursOpen(plan, at('2026-12-04T10:00:00+08:00')), true);
  assert.equal(bg.dailyPlanHoursOpen(plan, at('2026-12-04T19:00:00+08:00')), false);
  const night = { target: 0, startHour: 22, endHour: 2 };
  assert.equal(bg.dailyPlanHoursOpen(night, at('2026-12-04T23:30:00+08:00')), true);
  assert.equal(bg.dailyPlanHoursOpen(night, at('2026-12-04T12:00:00+08:00')), false);
});

test('每日计划：达标或不在时段才挡自动排班', () => {
  const now = at('2026-12-04T10:00:00+08:00');
  assert.equal(bg.dailyPlanGate({}, now), '');
  assert.match(bg.dailyPlanGate({ dailyPlan: { target: 0, startHour: 12, endHour: 18 } }, now), /不在活跃时段/);
  const reached = { dailyPlan: { target: 50 }, dailyDone: { date: '2026-12-04', count: 50 } };
  assert.match(bg.dailyPlanGate(reached, now), /今日目标 50 条已完成/);
  const yesterday = { dailyPlan: { target: 50 }, dailyDone: { date: '2026-12-03', count: 80 } };
  assert.equal(bg.dailyPlanGate(yesterday, now), '');
});

test('每日计划：目标为 0 时不改原有节奏', () => {
  const rules = { timeline: { enabled: true, pace: 'turbo' } };
  assert.equal(bg.applyDailyPlanPace(rules, { target: 0 }), rules);
  const paced = bg.applyDailyPlanPace(rules, { target: 40 });
  assert.equal(paced.timeline.pace, 'slow');
});

test('状态灯：无事为正常，预警为注意，风控冷却为暂停', () => {
  const now = at('2026-12-04T10:00:00+08:00');
  assert.deepEqual(light.compute({ now, scheduleEnabled: true }), { level: 'ok', label: '正常', reason: '排班运行中', reasons: [] });
  const warn = light.compute({ now, idleAlerts: [{ label: '评论回复', windowLabel: '上午' }], errors: 2 });
  assert.equal(warn.level, 'warn');
  assert.equal(warn.label, '注意');
  assert.equal(warn.reasons.length, 2);
  const pause = light.compute({ now, riskCooldowns: [now + 5 * 60000, 0], spectatorText: '另一个页签在跑' });
  assert.equal(pause.level, 'pause');
  assert.match(pause.reason, /约 5 分钟后恢复/);
  assert.equal(light.compute({ now, riskCooldowns: [now - 1000] }).level, 'ok');
  assert.equal(light.compute({ now, dailyGate: '今日目标 50 条已完成，排班暂停' }).level, 'ok');
});

test('首屏只留对话和状态灯；低频工具折叠在设置中心并留后台入口', async () => {
  const content = await readFile(new URL('content.js', extensionDir), 'utf8');
  const css = await readFile(new URL('agentChat.css', extensionDir), 'utf8');
  assert.ok(content.indexOf('data-xrc-status data-level') < content.indexOf('data-xrc-agent-home aria-label'));
  // v5.15.1：状态灯排到对话之后作底部状态栏，详情向上展开。
  assert.match(css, /> \.xrc-status\[data-xrc-status\] \{\n  order: 90;/);
  assert.match(css, /\.xrc-status-detail \{\n  top: auto;\n  bottom: calc\(100% \+ 4px\);/);
  assert.match(content, /data-xrc-admin-tools>后台工具/);
  assert.match(content, /x\.2aran\.com\/x-workbench\/ops#plugin-console/);
  assert.match(content, /<details class="xrc-low-tools" data-xrc-low-tools>[\s\S]*data-xrc-toolbox-open[\s\S]*data-xrc-experiments[\s\S]*<\/details>/);
  assert.match(css, /data-view="collapsed"\]\) > \.xrc-tab-role \{ display: none !important; \}/);
});
