import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const modulePath = '../../tools/x-reply-clipboard-extension/modelAccess.js'

function fakeStorage(initial = {}) {
  const data = structuredClone(initial)
  return {
    data,
    async get(keys) {
      const list = Array.isArray(keys) ? keys : [keys]
      return Object.fromEntries(list.filter((key) => key in data).map((key) => [key, structuredClone(data[key])]))
    },
    async set(patch) {
      Object.assign(data, structuredClone(patch))
    }
  }
}

function load(initial) {
  const storage = fakeStorage(initial)
  globalThis.chrome = { storage: { local: storage } }
  delete require.cache[require.resolve(modulePath)]
  return { access: require(modulePath), storage }
}

test('default model without an invite code is not ready on any platform', async () => {
  const { access } = load({})
  for (const platform of ['x', 'juejin', 'xhs', 'csdn', 'github']) {
    const status = await access.status(platform)
    assert.equal(status.ready, false)
    assert.match(status.reason, /邀请码/)
    assert.equal(status.source, 'shared')
  }
})

test('an invite code saved on one platform is shared by all platforms', async () => {
  const { access, storage } = load({})
  await access.saveSecret('juejin', 'invite-123')
  assert.equal(storage.data.xrcCommunityReport.secret, 'invite-123')
  for (const platform of ['x', 'juejin', 'xhs', 'csdn', 'github']) {
    assert.equal((await access.resolve(platform)).ready, true)
    assert.equal(await access.readSecret(platform), 'invite-123')
  }
})

test('an old per-platform copy is moved to the shared slot', async () => {
  const { access, storage } = load({ jjiaCommunityReport: { secret: 'legacy-jj', deviceId: 'device-abcdefgh' } })
  assert.equal(await access.readSecret('xhs'), 'legacy-jj')
  assert.equal(storage.data.xrcCommunityReport.secret, 'legacy-jj')
})

test('saving the shared code clears stale per-platform copies', async () => {
  const { access, storage } = load({
    xrcCommunityReport: { secret: 'old' },
    xhsiaCommunityReport: { secret: 'old', deviceId: 'device-abcdefgh' }
  })
  await access.saveSecret('x', 'new')
  assert.equal(storage.data.xrcCommunityReport.secret, 'new')
  assert.equal(storage.data.xhsiaCommunityReport.secret, '')
  assert.equal(storage.data.xhsiaCommunityReport.deviceId, 'device-abcdefgh')
})

test('a platform override uses its own code and leaves the others on the shared one', async () => {
  const { access, storage } = load({ xrcCommunityReport: { secret: 'shared' } })
  await access.saveOverride('juejin', { enabled: true })
  await access.saveSecret('juejin', 'juejin-only')
  assert.equal(storage.data.xrcCommunityReport.secret, 'shared')
  assert.equal(await access.readSecret('juejin'), 'juejin-only')
  assert.equal(await access.readSecret('xhs'), 'shared')
  assert.equal((await access.status('juejin')).source, 'platform')
  assert.equal((await access.status('xhs')).source, 'shared')
})

test('an override with a blank code still falls back to the shared code', async () => {
  const { access } = load({ xrcCommunityReport: { secret: 'shared' } })
  await access.saveOverride('csdn', { enabled: true, secret: '' })
  assert.equal(await access.readSecret('csdn'), 'shared')
})

test('an override custom model inherits blank fields from the shared settings', async () => {
  const { access } = load({
    xrcCommunityReport: { secret: 'shared' },
    xrcAiSettings: { modelMode: 'custom', customBaseUrl: 'https://api.example.com/v1/', customModel: 'shared-model', customApiKey: 'sk-shared' }
  })
  await access.saveOverride('xhs', { enabled: true, modelMode: 'custom', customModel: 'xhs-model' })
  const xhs = await access.resolve('xhs')
  assert.equal(xhs.mode, 'custom')
  assert.equal(xhs.baseUrl, 'https://api.example.com/v1')
  assert.equal(xhs.model, 'xhs-model')
  assert.equal(xhs.apiKey, 'sk-shared')
  const juejin = await access.resolve('juejin')
  assert.equal(juejin.model, 'shared-model')
})

test('an override can switch one platform back to the default model', async () => {
  const { access } = load({
    xrcCommunityReport: { secret: 'shared' },
    xrcAiSettings: { modelMode: 'custom', customBaseUrl: '', customModel: '' }
  })
  assert.equal((await access.status('x')).ready, false)
  assert.match((await access.status('x')).reason, /接口地址和模型名/)
  await access.saveOverride('juejin', { enabled: true, modelMode: 'default' })
  const juejin = await access.status('juejin')
  assert.equal(juejin.mode, 'default')
  assert.equal(juejin.ready, true)
})

test('status never returns secrets', async () => {
  const { access } = load({ xrcCommunityReport: { secret: 'shared-secret' } })
  await access.saveOverride('xhs', { enabled: true, secret: 'xhs-secret', modelMode: 'custom', customBaseUrl: 'https://a.example.com', customModel: 'm', customApiKey: 'sk-xhs' })
  const text = JSON.stringify(await access.status('xhs'))
  assert.doesNotMatch(text, /shared-secret|xhs-secret|sk-xhs/)
})

test('X cannot be overridden because it holds the shared settings', async () => {
  const { access } = load({})
  await assert.rejects(access.saveOverride('x', { enabled: true }), /统一设置/)
})

test('the bundled code only fills an empty shared slot', async () => {
  const { access, storage } = load({ xrcCommunityReport: { secret: 'mine' } })
  assert.equal(await access.adoptBundledSecret('bundled'), 'mine')
  assert.equal(storage.data.xrcCommunityReport.secret, 'mine')
  const empty = load({ xrcCommunityReport: { queue: [] } })
  assert.equal(await empty.access.adoptBundledSecret('bundled'), 'bundled')
  assert.deepEqual(empty.storage.data.xrcCommunityReport, { queue: [], secret: 'bundled' })
})

test('first status waits for the bundled code and only exposes its masked suffix', async () => {
  const { access } = load({})
  let release
  const pending = new Promise(resolve => { release = resolve })
  globalThis.XrcCommunityReceipt = { bundledReady: () => pending }
  try {
    const statuses = ['juejin', 'xhs', 'csdn'].map(platform => access.status(platform))
    await new Promise(resolve => setImmediate(resolve))
    await access.adoptBundledSecret('example-invite-3261')
    release()
    for (const status of await Promise.all(statuses)) {
      assert.equal(status.ready, true)
      assert.equal(status.maskedKey, '••••3261')
      assert.doesNotMatch(JSON.stringify(status), /example-invite/)
    }
    await access.saveOverride('xhs', { enabled: true, modelMode: 'custom', customBaseUrl: 'https://example.org', customModel: 'm', customApiKey: 'short' })
    assert.equal((await access.status('xhs')).maskedKey, '••••')
  } finally {
    delete globalThis.XrcCommunityReceipt
  }
})

test('editing a custom key preserves the invite and respects platform overrides', async () => {
  const { access, storage } = load({
    xrcCommunityReport: { secret: 'invite-code-1357' },
    xrcAiSettings: { modelMode: 'custom', customBaseUrl: 'https://example.org', customModel: 'shared', customApiKey: 'shared-key-1234' }
  })
  const shared = await access.status('csdn')
  await assert.rejects(access.saveModelKey('csdn', shared.maskedKey, shared))
  await access.saveModelKey('csdn', 'changed-key-2345', shared)
  assert.equal((await access.status('juejin')).maskedKey, '••••2345')
  await access.saveOverride('csdn', { enabled: true, modelMode: 'custom', customModel: 'own' })
  await assert.rejects(access.saveModelKey('csdn', 'stale-change', shared))
  const own = await access.status('csdn')
  await access.saveModelKey('csdn', 'csdn-only-3456', own)
  assert.equal((await access.status('csdn')).maskedKey, '••••3456')
  assert.equal(storage.data.xrcAiSettings.customApiKey, 'changed-key-2345')
  assert.equal(storage.data.xrcCommunityReport.secret, 'invite-code-1357')
})
