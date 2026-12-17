import { existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import test from 'node:test'
import { SYNCBLOG_EXTENSION_PACKAGE as release } from '../../lib/generated/syncblogExtensionPackage.js'
import { BROWSER_EXTENSION_ARCHIVED, MANAGED_EXTENSIONS, isManagedExtensionResource } from '../../lib/content/managedExtensions.mjs'
import { getResourceDelivery, requiresPrivateStorage } from '../../lib/content/resourceCatalog.js'
import { readPrivateExtensionPackage } from '../../lib/content/privateExtensionPackage.mjs'
import { injectZipStoredFile, communitySecretLocalJson } from '../../lib/content/zipStoredAppend.mjs'

test('both managed plugins use the same private delivery and credential path', () => {
  for (const plugin of Object.values(MANAGED_EXTENSIONS)) {
    assert.equal(isManagedExtensionResource(plugin.resourceKey), true)
    assert.equal(getResourceDelivery(plugin.resourceKey, 'extension-zip').objectKey, plugin.release.objectKey)
  }
  assert.equal(isManagedExtensionResource('resource:unrelated'), false)
})

test('packaged AI release passes integrity verification and has manifest at root with no credential', { skip: !existsSync(new URL(`../../output/${release.fileName}`, import.meta.url)) }, async () => {
  const bytes = new Uint8Array(await readFile(new URL(`../../output/${release.fileName}`, import.meta.url)))
  const bucket = { get: async () => ({ arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }) }
  assert.equal((await readPrivateExtensionPackage(bucket, release.objectKey, release)).size, bytes.length)
  const inspection = JSON.parse(execFileSync('python3', ['-c', `import json,sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 print(json.dumps({'manifest':json.loads(z.read('manifest.json')), 'secret': 'community-secret.local' in z.namelist(), 'valid':z.testzip() is None}))`, `output/${release.fileName}`], { encoding: 'utf8' }))
  assert.equal(inspection.manifest.version, release.version)
  assert.equal(inspection.secret, false); assert.equal(inspection.valid, true)
  const personalized = injectZipStoredFile(bytes, 'community-secret.local', communitySecretLocalJson('test-person-code-only'))
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises'); const os = await import('node:os'); const path = await import('node:path')
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ai-delivery-test-'))
  try {
    const file = path.join(dir, 'personalized.zip'); await writeFile(file, personalized)
    const decoded = JSON.parse(execFileSync('python3', ['-c', `import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 assert z.testzip() is None
 print(z.read('community-secret.local').decode())`, file], { encoding: 'utf8' }))
    assert.deepEqual(decoded, { secret: 'test-person-code-only' })
  } finally { await rm(dir, { recursive: true, force: true }) }
})

test('admin plugin console no longer exposes package download or invite management', async () => {
  const client = await readFile(new URL('../../app/(admin)/admin/community-actions/CommunityActionsClient.jsx', import.meta.url), 'utf8')
  assert.match(client, /浏览器插件（已归档）/)
  assert.match(client, /人员码、站长总密钥与安装包下载已关停/)
  assert.doesNotMatch(client, /<PersonInvitesPanel/)
  assert.doesNotMatch(client, /title="站长总密钥"/)
  assert.doesNotMatch(client, /<ExtensionPackagePanel/)
  assert.doesNotMatch(client, /安装包与下载密码|<SyncblogDownloadPanel/)
})

test('managed extension ZIP delivery returns archived', { skip: !existsSync(new URL(`../../output/${release.fileName}`, import.meta.url)) }, async () => {
  const vm = await import('node:vm')
  const { privateExtensionReleaseForKey } = await import('../../lib/content/managedExtensions.mjs')
  const source = (await readFile(new URL('../../app/api/resources/deliver/route.js', import.meta.url), 'utf8')).replace(/^import .*\n/gm, '').replace(/^export (const|async function)/gm, '$1')
  const bytes = new Uint8Array(await readFile(new URL(`../../output/${release.fileName}`, import.meta.url)))
  let reads = 0
  const context = vm.createContext({ Request, Response, URL, Headers, Uint8Array, crypto,
    getD1: () => ({}), getUserFromRequest: async () => ({ id: 'test-user' }), getUserRole: async () => 'owner',
    GUEST_USER_PREFIX: 'guest:', getOrIssueGuest: async () => null, awardGuestSeed: async () => {}, isUnlocked: async () => true, unlockResource: async () => ({ ok: true }),
    getResourceDelivery, requiresPrivateStorage, BROWSER_EXTENSION_ARCHIVED, isManagedExtensionResource, privateExtensionReleaseForKey, readPrivateExtensionPackage, injectZipStoredFile, communitySecretLocalJson,
    getR2: () => { throw new Error('Managed release must never read public R2') },
    getPrivateDocumentsR2: () => ({ get: async () => { reads++; return { arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) } } }),
    recordResourceEvent: async () => {}, publicUrlFor: () => '',
    authorizeDownloadInvite: async (_db, value) => value === 'test-valid-person-code' ? { ok: true, kind: 'person', invite: { id: 'invite-12345678' } } : { ok: false, status: 403, error: 'INVALID_PASSWORD' },
    markPersonInviteDownloaded: async () => {},
  })
  vm.runInContext(source, context)
  const endpoint = 'https://2aran.com/api/resources/deliver?resourceKey=resource:syncblog-publisher&file=extension-zip'
  const delivered = await context.POST(new Request(endpoint, {
    method: 'POST',
    headers: { origin: 'https://2aran.com' },
    body: JSON.stringify({ password: 'test-valid-person-code' }),
  }))
  assert.equal(delivered.status, 410)
  const body = await delivered.json()
  assert.equal(body.error, BROWSER_EXTENSION_ARCHIVED.error)
  assert.equal(reads, 0)
})

test('standalone admin extension download is retired', async () => {
  const vm = await import('node:vm')
  const source = (await readFile(new URL('../../app/api/admin/community-actions/extension-package/route.js', import.meta.url), 'utf8'))
    .replace(/^import .*\n/gm, '')
    .replace(/^export (const|async function)/gm, '$1')
  const context = vm.createContext({
    Request, Response, URL,
    getOwnerOrReject: async () => ({ ok: true }),
    BROWSER_EXTENSION_ARCHIVED,
  })
  vm.runInContext(`${source}\nglobalThis.handle=GET`, context)
  const request = new Request('https://admin.2aran.com/api/admin/community-actions/extension-package?plugin=ai-distributor&download=1')
  const response = await context.handle(request)
  assert.equal(response.status, 410)
  const body = await response.json()
  assert.equal(body.error, BROWSER_EXTENSION_ARCHIVED.error)
})