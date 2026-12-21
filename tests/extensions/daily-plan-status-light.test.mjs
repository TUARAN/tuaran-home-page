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

test('状态灯：运行中的任务 10 分钟无进度、到期 5 分钟未开始、启动耗尽都算卡住', () => {
  const now = at('2026-12-04T10:00:00+08:00');
  const fresh = light.compute({ now, scheduleEnabled: true, running: { label: '评论回复', lastProgressAt: now - 9 * 60000 } });
  assert.equal(fresh.level, 'ok');
  const stale = light.compute({ now, scheduleEnabled: true, running: { label: '评论回复', lastProgressAt: now - 11 * 60000 } });
  assert.equal(stale.level, 'stuck');
  assert.match(stale.reason, /「评论回复」已 11 分钟没有进度/);
  const due = light.compute({ now, scheduleEnabled: true, due: { label: '沸点', since: now - 6 * 60000 } });
  assert.equal(due.level, 'stuck');
  assert.match(due.reason, /到期 6 分钟仍未开始/);
  assert.equal(light.compute({ now, scheduleEnabled: true, due: { label: '沸点', since: now - 4 * 60000 } }).level, 'ok');
  assert.equal(light.compute({ now, scheduleEnabled: true, startFailed: '重启 3 次仍未确认' }).level, 'stuck');
  assert.equal(light.compute({ now, stalled: '停止超时' }).level, 'stuck');
  // 排班关着时不判卡住。
  assert.equal(light.compute({ now, running: { label: 'x', lastProgressAt: now - 60 * 60000 } }).level, 'ok');
});

test('整框状态：红 > 黄 > 绿 > 灰，风控暂停也归红', () => {
  const now = at('2026-12-04T10:00:00+08:00');
  assert.equal(light.frameOf(light.compute({ now, scheduleEnabled: true }), true), 'running');
  assert.equal(light.frameOf(light.compute({ now }), false), 'idle');
  assert.equal(light.frameOf(light.compute({ now, scheduleEnabled: true, errors: 1 }), true), 'warn');
  assert.equal(light.frameOf(light.compute({ now, riskPaused: true }), true), 'stuck');
  const mixed = light.compute({ now, scheduleEnabled: true, errors: 2, due: { label: '签到', since: now - 10 * 60000 } });
  assert.equal(mixed.level, 'stuck');
  assert.equal(light.frameOf(mixed, true), 'stuck');
});

test('整框状态：掘金 / 小红书 / CSDN 后台排班快照共用一套判断', () => {
  const now = at('2026-12-04T10:00:00+08:00');
  const labels = { pin: '沸点' };
  assert.equal(light.siteFrame({}, { now, scheduleEnabled: false }).frame, 'idle');
  assert.equal(light.siteFrame({}, { now, scheduleEnabled: true }).frame, 'running');
  assert.equal(light.siteFrame({ activeTask: 'pin', running: true, activeAt: now - 60000 }, { now, scheduleEnabled: true, labels }).frame, 'running');
  const stuck = light.siteFrame({ activeTask: 'pin', dispatchedAt: now - 8 * 60000 }, { now, scheduleEnabled: true, labels });
  assert.equal(stuck.frame, 'stuck');
  assert.match(stuck.model.reason, /「沸点」到期 8 分钟仍未开始/);
  assert.equal(light.siteFrame({ waiting: '未打开掘金页面，打开后自动运行' }, { now, scheduleEnabled: true }).frame, 'warn');
});

test('整框状态：paintFrame 写根节点属性，四个面板共用一份 CSS 并尊重减少动态效果', async () => {
  const attrs = {};
  const panel = { getAttribute: (k) => attrs[k] ?? null, setAttribute: (k, v) => { attrs[k] = v; } };
  light.paintFrame(panel, 'running', '排班运行中');
  assert.equal(attrs['data-frame'], 'running');
  assert.equal(attrs['data-frame-reason'], '自动运行中：排班运行中');
  light.paintFrame(panel, 'bogus');
  assert.equal(attrs['data-frame'], 'idle');
  const css = await readFile(new URL('panelFrame.css', extensionDir), 'utf8');
  assert.ok(css.includes('border: 1px solid var(--iaf-ring)'));
  const chat = await readFile(new URL('agentChat.css', extensionDir), 'utf8');
  const dock = chat.split('/* Edge dock:')[1].split('}')[0];
  assert.ok(dock.includes('[data-xrc-dock="float"]'));
  assert.doesNotMatch(dock, /border-width:|box-shadow:/);
  for (const id of ['#x-reply-clipboard-panel', '#jjia-panel', '#xhs-interaction-panel', '#csdnia-panel']) assert.ok(css.includes(id));
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*animation: none !important/);
  const manifest = JSON.parse(await readFile(new URL('manifest.json', extensionDir), 'utf8'));
  const panels = manifest.content_scripts.filter((entry) => (entry.css || []).length);
  assert.ok(panels.length >= 5);
  for (const entry of panels) {
    assert.equal(entry.css.at(-1), 'panelFrame.css');
    assert.ok(entry.js.includes('statusLight.js'));
  }
});

test('面板外壳：四个平台同一套头部图标，关闭只隐藏，工具栏消息可重新打开', async () => {
  const shellSource = await readFile(new URL('panelShell.js', extensionDir), 'utf8');
  const listeners = [];
  const sandbox = { chrome: { runtime: { onMessage: { addListener: (fn) => listeners.push(fn) } } } };
  sandbox.globalThis = sandbox;
  new Function('globalThis', 'module', shellSource)(sandbox, undefined);
  const shell = sandbox.XrcPanelShell;
  for (const name of ['settings', 'collapse', 'expand', 'close']) assert.match(shell.ICONS[name], /^<svg [^>]*aria-hidden="true"/);
  const panel = { dataset: {} };
  shell.dismiss(panel);
  assert.equal(panel.dataset.dismissed, 'true');
  assert.equal(shell.isDismissed(panel), true);
  assert.equal(shell.restore(panel), true);
  assert.equal(shell.isDismissed(panel), false);
  let reopened = 0;
  assert.equal(shell.onReopen(() => { reopened += 1; return { ok: true, shown: true }; }), true);
  assert.equal(listeners[0]({ type: 'other' }, {}, () => {}), undefined);
  const reply = await new Promise((resolve) => { assert.equal(listeners[0]({ type: shell.REOPEN_TYPE }, {}, resolve), true); });
  assert.deepEqual(reply, { ok: true, shown: true });
  assert.equal(reopened, 1);
  const failed = await new Promise((resolve) => {
    shell.onReopen(() => { throw new Error('boom'); });
    listeners[1]({ type: shell.REOPEN_TYPE }, {}, resolve);
  });
  assert.deepEqual(failed, { ok: false, error: 'boom' });

  const css = await readFile(new URL('panelFrame.css', extensionDir), 'utf8');
  assert.ok(css.includes('border: 1px solid var(--iaf-ring)'));
  const chat = await readFile(new URL('agentChat.css', extensionDir), 'utf8');
  const dock = chat.split('/* Edge dock:')[1].split('}')[0];
  assert.ok(dock.includes('[data-xrc-dock="float"]'));
  assert.doesNotMatch(dock, /border-width:|box-shadow:/);
  assert.match(css, /\[data-dismissed="true"\] \{ display: none !important; \}/);
  for (const file of ['juejin/content.js', 'csdn/content.js', 'xhs/content.js', 'xhs/creator.js']) {
    const source = await readFile(new URL(file, extensionDir), 'utf8');
    assert.match(source, /XrcPanelShell\?\.onReopen\(/, file);
    assert.match(source, /XrcPanelShell\.dismiss\(panel\)|shell\.dismiss\(panel\)/, file);
  }
  for (const file of ['juejin/content.js', 'csdn/content.js']) {
    const source = await readFile(new URL(file, extensionDir), 'utf8');
    assert.match(source, /headerButton\("close", "关闭（点工具栏图标重新打开）"/, file);
  }
  const manifest = JSON.parse(await readFile(new URL('manifest.json', extensionDir), 'utf8'));
  for (const entry of manifest.content_scripts.filter((item) => (item.js || []).includes('statusLight.js'))) {
    if (entry.matches.some((url) => url.includes('x.com'))) continue;
    assert.equal(entry.js[1], 'panelShell.js');
  }
  const agentChat = await readFile(new URL('agentChat.js', extensionDir), 'utf8');
  assert.match(agentChat, /xrc-agent-head-mark/);
  assert.match(agentChat, /`v\$\{version\} · X`/);
});

test('模型卡在后台不响应时读取本机 Key，修改后保存并恢复只读脱敏', async () => {
  const data = { xrcCommunityReport: { secret: 'sample-invite-1357', queue: [1] } };
  const sandbox = {
    document: { createElement: tag => ({
      tag, children: [], setAttribute() {}, focus() {},
      append(...nodes) { this.children.push(...nodes); }
    }) },
    chrome: { runtime: { sendMessage() {} }, storage: { local: {
      async get() { return structuredClone(data); },
      async set(patch) { Object.assign(data, patch); }
    } } }
  };
  for (const file of ['panelShell.js', 'modelAccess.js']) {
    new Function('globalThis', 'module', await readFile(new URL(file, extensionDir), 'utf8'))(sandbox, undefined);
  }
  for (const platform of ['x', 'juejin', 'xhs', 'csdn']) {
    const card = sandbox.XrcPanelShell.modelCard(platform);
    await card.refresh();
    const [label, row] = card.element.children;
    const [input, button] = row.children;
    assert.match(label.textContent, /（平台共用）/);
    assert.equal(input.value, '••••1357');
    assert.equal(input.readOnly, true);
    assert.equal(button.textContent, '修改');
    await button.onclick();
    assert.equal(input.value, '');
    assert.equal(input.type, 'password');
    assert.equal(input.readOnly, false);
    assert.equal(button.textContent, '保存');
    if (platform === 'csdn') input.value = 'new-invite-4321';
    await card.refresh();
    await button.onclick();
    assert.equal(input.readOnly, true);
    assert.equal(input.value, platform === 'csdn' ? '••••4321' : '••••1357');
    assert.equal(button.textContent, '修改');
  }
  assert.deepEqual(data.xrcCommunityReport, { secret: 'new-invite-4321', queue: [1] });
});
