const { test } = require('node:test');
const assert = require('node:assert/strict');
const receipt = require('./receipt.js');

test('enabled paused schedule records today through monitoring without actions', async () => {
  const previousChrome = globalThis.chrome;
  const previousFetch = globalThis.fetch;
  const stored = {
    xrcCommunityReport: { secret: 'test-secret', deviceId: 'device-12345678', accountHandle: 'alpha', queue: [] },
    xrcTaskSchedule: { enabled: true, accountHandle: 'alpha' },
    xrcPluginRuntime: { flow: { phase: 'paused' } },
  };
  globalThis.chrome = { runtime: { getManifest: () => ({ version: '1' }) }, storage: { local: {
    async get(keys) { return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map(key => [key, stored[key]])); },
    async set(value) { Object.assign(stored, value); },
  } } };
  const uploads = [];
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.dailyReport) uploads.push(body.dailyReport);
    return { ok: true, async json() { return { commands: [], dailyReportSaved: true }; } };
  };
  const drain = () => new Promise(resolve => setImmediate(resolve));
  try {
    await receipt.heartbeatFromBackground('', { force: true });
    assert.equal(stored.xrcDailyReports.length, 1);
    assert.equal(stored.xrcDailyReports[0].date, receipt.shanghaiDate());
    assert.equal(stored.xrcDailyReports[0].zeroAction, true);
    assert.equal(stored.xrcDailyReports[0].counts.followBacks, 0);
    await receipt.heartbeatFromBackground('', { force: true });
    assert.equal(stored.xrcDailyReports.length, 1);
    await drain();
    assert.ok(uploads.some(row => row.date === receipt.shanghaiDate()));
    assert.ok(stored.xrcDailyReports[0].uploadedAt > 0);
    await receipt.recordDailySuccess({ id: 'like-1', task: 'post-like', result: 'success', occurredAt: Date.now(), targetId: 'post-1' }, 'alpha');
    await drain();
    assert.equal(uploads.at(-1).counts.likes, 1);
    const uploadedCount = uploads.length;
    await receipt.ensureObservedDailyReport('alpha');
    await drain();
    assert.equal(uploads.length, uploadedCount);
    const now = Date.parse('2026-12-09T00:30:00Z');
    await receipt.ensureObservedDailyReport('alpha', now);
    assert.ok(stored.xrcDailyReports.some(row => row.date === '2026-12-09'));
    await drain();
  } finally {
    globalThis.chrome = previousChrome;
    globalThis.fetch = previousFetch;
  }
});

test('execution alerts ride the heartbeat and are acked only when the site saved them', async () => {
  const previousChrome = globalThis.chrome;
  const previousFetch = globalThis.fetch;
  const now = Date.now();
  const stored = {
    xrcCommunityReport: { secret: 'test-secret', deviceId: 'device-12345678', accountHandle: 'alpha', queue: [] },
    xrcExecutionAlertsV1: [
      { id: `${now}-aaaaaa`, occurredAt: now, task: 'timeline', kind: 'retry-exhausted', message: '执行页停在 /compose/post', attempts: 3, count: 4, accountHandle: 'Alpha' },
      { id: `${now - 1000}-bbbbbb`, occurredAt: now - 1000, task: 'kol', kind: 'unconfirmed', message: '执行未确认', attempts: 1, count: 1 },
    ],
  };
  globalThis.chrome = { runtime: { getManifest: () => ({ version: '1' }) }, storage: { local: {
    async get(keys) { return Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map(key => [key, stored[key]])); },
    async set(value) { Object.assign(stored, value); },
  } } };
  let saved = false;
  const sent = [];
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    sent.push(body.alerts || []);
    return { ok: true, async json() { return { commands: [], ...(saved ? { alertsSaved: true } : {}) }; } };
  };
  try {
    await receipt.postMonitorOnly();
    assert.deepEqual(sent.at(-1).map(alert => alert.id), [`${now - 1000}-bbbbbb`, `${now}-aaaaaa`]);
    assert.equal(stored.xrcExecutionAlertsAckV1, undefined, 'old site without alertsSaved leaves alerts pending');
    saved = true;
    await receipt.postMonitorOnly();
    assert.equal(stored.xrcExecutionAlertsAckV1[`${now}-aaaaaa`], 4);
    await receipt.postMonitorOnly();
    assert.deepEqual(sent.at(-1), []);
    stored.xrcExecutionAlertsV1[0].count = 5;
    await receipt.postMonitorOnly();
    assert.deepEqual(sent.at(-1).map(alert => [alert.id, alert.count]), [[`${now}-aaaaaa`, 5]]);
  } finally {
    globalThis.chrome = previousChrome;
    globalThis.fetch = previousFetch;
  }
});
