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
