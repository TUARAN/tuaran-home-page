import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'

import { ADMIN_CONSOLE_ITEMS, isActiveAdminPath, resolveAdminTrail } from '../lib/admin/adminRoutes.js'
import {
  DOMAIN_ASSET_SYNCED_AT,
  DEFAULT_DOMAIN_ASSETS,
  changeDomainRegistry,
  createDomainRegistry,
  daysUntilExpiry,
  dnsProviderOf,
  expiryState,
  normalizeDomainAsset,
  parseDomainTime,
} from '../lib/site/domainAssetRegistry.js'
import {
  DOMAIN_REGISTRY_KEY,
  handleDomainManagement,
  readDomainRegistry,
  writeDomainRegistry,
} from '../lib/site/domainAssetManagement.js'

const origin = 'https://admin.2aran.com'
const now = Date.parse('2026-12-17T00:00:00+08:00')

function request(body, source = origin, extra = {}) {
  return new Request(`${origin}/api/admin/domains`, body === undefined ? {} : {
    method: 'POST',
    headers: { Origin: source, 'Content-Type': 'application/json', ...extra },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

const newDomain = () => ({
  domain: 'example.com',
  role: '测试域名',
  status: 'active',
  holderType: 'personal',
  holderMasked: '**燃',
  registeredAt: '2026-12-17 10:00:00',
  expiresAt: '2027-12-17 10:00:00',
  autoRenew: false,
  group: '实验',
  nameservers: 'jason.ns.cloudflare.com | piper.ns.cloudflare.com',
  providerStatus: '正常',
  publicVisible: false,
  notes: '',
})

const saveAction = (domain, create = false) => ({ type: 'save-domain', create, domain })

async function fixture(t) {
  const sqlite = new DatabaseSync(':memory:')
  t.after(() => sqlite.close())
  sqlite.exec(await readFile(new URL('../migrations/0040_site_settings.sql', import.meta.url), 'utf8'))
  const db = {
    prepare(sql) {
      const statement = sqlite.prepare(sql)
      return {
        bind(...args) {
          return {
            async first() { return statement.get(...args) || null },
            async run() { return { meta: { changes: Number(statement.run(...args).changes) } } },
          }
        },
      }
    },
  }
  const services = { getD1: () => db, getOwnerOrReject: async () => ({ ok: true, user: { login: 'test-owner' } }) }
  return { sqlite, db, services, invoke: (req) => handleDomainManagement(req, services) }
}

test('default registry imports all 22 Aliyun domains with verified renewal metadata', () => {
  const registry = createDomainRegistry()
  assert.equal(registry.version, 1)
  assert.equal(registry.revision, 0)
  assert.equal(registry.source, '阿里云域名控制台')
  assert.equal(registry.syncedAt, DOMAIN_ASSET_SYNCED_AT)
  assert.equal(registry.domains.length, 22)
  assert.equal(DEFAULT_DOMAIN_ASSETS.length, 22)
  assert.equal(new Set(registry.domains.map((item) => item.domain)).size, 22)

  const weekly = registry.domains.find((item) => item.domain === 'frontendweekly.cn')
  assert.equal(weekly.expiresAt, '2026-12-29 14:55:55')
  assert.equal(weekly.providerStatus, '急需续费')
  assert.equal(expiryState(weekly, now), 'expiring')
  assert.equal(daysUntilExpiry(weekly, now), 12)

  assert.equal(registry.domains.find((item) => item.domain === '2aran.com').publicVisible, true)
  assert.equal(registry.domains.find((item) => item.domain === 'tuaran.cc').publicVisible, false)
  assert.equal(registry.domains.filter((item) => item.publicVisible).length, 10)

  const companyDomains = registry.domains.filter((item) => item.holderType === 'company')
  assert.deepEqual(companyDomains.map((item) => item.domain).sort(), ['yxas.net', 'yxdl.net', 'yxgf.net', 'yxnl.net', 'yxsv.net', 'yxtp.net'])
  assert.ok(companyDomains.every((item) => item.holderMasked === '****司' && item.expiresAt.startsWith('2029-09-19')))

  assert.equal(dnsProviderOf(registry.domains.find((item) => item.domain === '2aran.com')), 'Cloudflare')
  assert.equal(dnsProviderOf(registry.domains.find((item) => item.domain === 'easysass.work')), '阿里云 DNS')
  assert.equal(dnsProviderOf(registry.domains.find((item) => item.domain === 'yxdl.net')), 'Cmedns')
  assert.equal(dnsProviderOf({ nameservers: [] }), '未填写')
})

test('expiry helpers classify healthy, soon, expiring, expired and archived assets', () => {
  const base = { status: 'active' }
  assert.equal(expiryState({ ...base, expiresAt: '2027-12-17 00:00:00' }, now), 'healthy')
  assert.equal(expiryState({ ...base, expiresAt: '2027-02-01 00:00:00' }, now), 'soon')
  assert.equal(expiryState({ ...base, expiresAt: '2026-12-29 14:55:55' }, now), 'expiring')
  assert.equal(expiryState({ ...base, expiresAt: '2026-12-01 00:00:00' }, now), 'expired')
  assert.equal(expiryState({ ...base, expiresAt: '' }, now), 'unknown')
  assert.equal(expiryState({ status: 'archived', expiresAt: '2026-12-01 00:00:00' }, now), 'archived')
  assert.equal(daysUntilExpiry({ expiresAt: 'not-a-date' }, now), null)
  assert.ok(Number.isFinite(parseDomainTime('2026-12-17')))
  assert.ok(Number.isNaN(parseDomainTime('')))
})

test('saving a domain normalizes fields and never mutates the previous registry', () => {
  const registry = createDomainRegistry()
  const before = JSON.stringify(registry)
  const saved = changeDomainRegistry(registry, saveAction({
    ...registry.domains.find((item) => item.domain === 'syncblog.cn'),
    role: '  历史分发入口  ',
    autoRenew: true,
    nameservers: 'Jason.ns.cloudflare.com | piper.ns.cloudflare.com\njason.ns.cloudflare.com',
    notes: ' 2027 续费前复核 ',
  }))
  assert.equal(saved.revision, 1)
  const updated = saved.domains.find((item) => item.domain === 'syncblog.cn')
  assert.equal(updated.role, '历史分发入口')
  assert.equal(updated.autoRenew, true)
  assert.deepEqual(updated.nameservers, ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'])
  assert.equal(updated.notes, '2027 续费前复核')
  assert.equal(JSON.stringify(registry), before)
  assert.equal(registry.domains.find((item) => item.domain === 'syncblog.cn').role, '东尼分发 Skill · 历史主域名')

  const created = changeDomainRegistry(saved, saveAction(newDomain(), true))
  assert.equal(created.revision, 2)
  assert.equal(created.domains.length, 23)
  assert.deepEqual(created.domains.find((item) => item.domain === 'example.com').nameservers, ['jason.ns.cloudflare.com', 'piper.ns.cloudflare.com'])

  const removed = changeDomainRegistry(created, { type: 'delete-domain', domain: 'example.com' })
  assert.equal(removed.domains.length, 22)
  assert.ok(!removed.domains.some((item) => item.domain === 'example.com'))
})

test('domain normalization rejects malformed domains, holders, dates and nameservers', () => {
  assert.throws(() => normalizeDomainAsset({ ...newDomain(), domain: 'https://example.com' }), /域名格式无效/)
  assert.throws(() => normalizeDomainAsset({ ...newDomain(), expiresAt: '2027/12/17' }), /到期时间格式/)
  assert.throws(() => normalizeDomainAsset({ ...newDomain(), expiresAt: '' }), /到期时间不能为空/)
  assert.throws(() => normalizeDomainAsset({ ...newDomain(), holderType: 'other' }), /无效的持有人归属/)
  assert.throws(() => normalizeDomainAsset({ ...newDomain(), nameservers: 'not a host' }), /DNS 服务器/)
  assert.throws(() => normalizeDomainAsset({ ...newDomain(), notes: 'x'.repeat(1001) }), /备注不能超过 1000 字/)

  const registry = createDomainRegistry()
  assert.throws(() => changeDomainRegistry(registry, saveAction(newDomain())), /域名资产不存在/)
  assert.throws(() => changeDomainRegistry(registry, saveAction(registry.domains[0], true)), /已在台账中/)
  assert.throws(() => changeDomainRegistry(registry, { type: 'delete-domain', domain: 'missing.com' }), /域名资产不存在/)
  assert.throws(() => changeDomainRegistry(registry, { type: 'rename-domain' }), /不支持的管理动作/)
})

test('API persists domains with revisions and leaves other settings untouched', async (t) => {
  const { invoke, sqlite } = await fixture(t)
  const initial = await invoke(request())
  assert.equal(initial.headers.get('Cache-Control'), 'private, no-store')
  const initialBody = await initial.json()
  assert.equal(initialBody.registry.revision, 0)
  assert.equal(initialBody.registry.domains.length, 22)
  assert.equal(initialBody.readOnly, false)

  let response = await invoke(request({ revision: 0, action: saveAction(newDomain(), true) }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).updatedBy, 'test-owner')
  response = await invoke(request({ revision: 1, action: saveAction({ ...newDomain(), notes: '已跟进' }) }))
  assert.equal(response.status, 200)

  const persisted = (await (await invoke(request())).json()).registry
  assert.equal(persisted.revision, 2)
  assert.equal(persisted.domains.find((item) => item.domain === 'example.com').notes, '已跟进')
  assert.equal(sqlite.prepare("SELECT value FROM site_settings WHERE key = 'ads.enabled'").get().value, 'true')

  response = await invoke(request({ revision: 0, action: { type: 'delete-domain', domain: 'example.com' } }))
  assert.equal(response.status, 409)
  assert.equal((await (await invoke(request())).json()).registry.revision, 2)
})

test('compare-and-swap detects first-save and later concurrent edits', async (t) => {
  const { db } = await fixture(t)
  for (let index = 0; index < 2; index += 1) {
    const a = await readDomainRegistry(db)
    const b = await readDomainRegistry(db)
    const next = changeDomainRegistry(a.registry, saveAction({ ...a.registry.domains[0], notes: `race-${index}` }))
    await writeDomainRegistry(db, a, next, { id: 'a' })
    await assert.rejects(writeDomainRegistry(db, b, next, { id: 'b' }), (error) => error.status === 409)
  }
})

test('same-origin JSON is required and invalid payloads never change the registry', async (t) => {
  const { invoke, db } = await fixture(t)
  for (const source of ['https://weekly.2aran.com', 'https://evil.test', 'null', '']) {
    assert.equal((await invoke(request({}, source))).status, 403)
  }
  assert.equal((await invoke(request({}, origin, { 'Content-Type': 'text/plain' }))).status, 415)
  assert.equal((await invoke(request('{broken'))).status, 400)
  assert.equal((await invoke(request(' '.repeat(32001)))).status, 413)
  assert.equal((await invoke(request({ revision: 0, action: { type: 'bad' } }))).status, 400)
  assert.equal((await readDomainRegistry(db)).raw, null)
})

test('all reads and writes require owner auth before accessing the database', async () => {
  for (const status of [401, 403]) {
    for (const req of [request(), request({})]) {
      const response = await handleDomainManagement(req, {
        getOwnerOrReject: async () => ({ ok: false, response: Response.json({ error: 'DENIED' }, { status }) }),
        getD1: () => { throw new Error('Must not access database') },
      })
      assert.equal(response.status, status)
      assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
    }
  }
})

test('missing bindings produce read-only defaults; DB failures and corrupted data cannot become saves', async (t) => {
  const { services, invoke, sqlite } = await fixture(t)
  const unbound = { ...services, getD1: () => { throw new Error('Missing binding') } }
  assert.equal((await (await handleDomainManagement(request(), unbound)).json()).readOnly, true)
  assert.equal((await handleDomainManagement(request({}), unbound)).status, 503)
  sqlite.prepare('INSERT INTO site_settings (key, value, updated_at) VALUES (?, ?, ?)').run(DOMAIN_REGISTRY_KEY, '{broken', 0)
  assert.equal((await invoke(request())).status, 503)
  assert.equal((await invoke(request({ revision: 0, action: saveAction(newDomain(), true) }))).status, 503)
  sqlite.exec('DROP TABLE site_settings')
  assert.equal((await invoke(request())).status, 503)
})

test('domain management sits under personal private assets and is independently guarded', async () => {
  const personal = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/personal')
  const section = personal.sections.find((entry) => entry.id === 'private-assets')
  assert.equal(section?.label, '私有资产')
  assert.deepEqual(section.items.map((item) => [item.href, item.label, item.icon]), [
    ['/admin/nsfw', '私密媒体', 'nsfw'],
    ['/admin/bookmark-nav', '书签导航', 'bookmark'],
    ['/admin/domains', '域名管理', 'domain'],
    ['/admin/ai-subscriptions', '模型订阅', 'aiSubscriptions'],
    ['/admin/wallpapers', '壁纸资源', 'wallpaper'],
  ])
  assert.deepEqual(resolveAdminTrail('/admin/ai-subscriptions').map((item) => item.label), ['个人空间', '模型订阅'])
  assert.equal(isActiveAdminPath('/admin/domains', '/admin/personal', personal.activePaths), true)
  assert.deepEqual(resolveAdminTrail('/admin/domains').map((item) => item.label), ['个人空间', '域名管理'])

  const [page, manager, route, icons] = await Promise.all([
    readFile(new URL('../app/(admin)/admin/domains/page.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/(admin)/admin/domains/DomainAssetManager.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../app/api/admin/domains/route.js', import.meta.url), 'utf8'),
    readFile(new URL('../lib/admin/adminIcons.jsx', import.meta.url), 'utf8'),
  ])
  assert.match(page, /<AdminPageGate/)
  assert.match(page, /index: false/)
  assert.match(manager, /fetch\('\/api\/admin\/domains'/)
  assert.match(manager, /method: 'POST'/)
  assert.match(manager, /domain-ledger-tip/)
  assert.doesNotMatch(manager, /localStorage/)
  assert.match(route, /runtime = 'edge'/)
  assert.equal((route.match(/handleDomainManagement\(request, \{ getOwnerOrReject, getD1 \}\)/g) || []).length, 2)
  assert.match(icons, /domain: IconWorld/)
})
