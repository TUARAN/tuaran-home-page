import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

import { getResourceDelivery, requiresPrivateStorage } from '../../lib/content/resourceCatalog.js'
import { BROWSER_EXTENSION_ARCHIVED } from '../../lib/content/managedExtensions.mjs'

const root = new URL('../../', import.meta.url)

test('paid desktop installers are served from private storage, never the public bucket redirect', async () => {
  const route = await readFile(new URL('app/api/resources/deliver/route.js', root), 'utf8')
  assert.match(route, /requiresPrivateStorage/)
  assert.match(route, /getPrivateDocumentsR2\(\)\.get/)
  assert.match(route, /POST_REQUIRED/)
  assert.match(route, /privateObjectResponse/)
  assert.match(route, /isSameOriginRequest/)
})

test('desktop download links submit POST forms instead of GET anchors', async () => {
  const chooser = await readFile(
    new URL('app/(site)/resources/2aran-desktop/DesktopDownloadChooser.jsx', root),
    'utf8',
  )
  assert.doesNotMatch(chooser, /\sdownload\b/)
  assert.doesNotMatch(chooser, /href=\{recommended\.href\}/)
  assert.doesNotMatch(chooser, /href=\{item\.href\}/)
  assert.match(chooser, /<form method="POST" action=\{recommended\.href\}>/)
  assert.match(chooser, /<form key=\{item\.file\} method="POST" action=\{item\.href\}>/)
})

test('paid delivery requires same-origin POST and streams private bytes without public redirect', async () => {
  const source = (await readFile(new URL('app/api/resources/deliver/route.js', root), 'utf8'))
    .replace(/^import .*\n/gm, '')
    .replace(/^export (const|async function)/gm, '$1')
  let unlockCalls = 0
  let privateGets = 0
  let publicReads = 0
  const object = {
    body: 'private-dmg-bytes',
    size: 17,
    httpMetadata: { contentType: 'application/x-apple-diskimage' },
    httpEtag: '"obj-etag"',
  }
  const context = vm.createContext({
    Request, Response, URL, Headers, Uint8Array, crypto,
    getD1: () => ({}),
    getUserFromRequest: async () => ({ id: 'test-user' }),
    getUserRole: async () => 'user',
    GUEST_USER_PREFIX: 'guest:',
    getOrIssueGuest: async () => null,
    awardGuestSeed: async () => {},
    isUnlocked: async () => false,
    unlockResource: async () => { unlockCalls += 1; return { ok: true } },
    getResourceDelivery, requiresPrivateStorage,
    BROWSER_EXTENSION_ARCHIVED,
    isManagedExtensionResource: () => false,
    privateExtensionReleaseForKey: () => null,
    readPrivateExtensionPackage: async () => null,
    injectZipStoredFile: () => new Uint8Array(),
    communitySecretLocalJson: () => '',
    getR2: () => { publicReads += 1; return { get: async () => object } },
    getPrivateDocumentsR2: () => ({
      get: async () => { privateGets += 1; return object },
    }),
    recordResourceEvent: async () => {},
    publicUrlFor: () => 'https://pub-test.r2.dev/downloads/paid.dmg',
    authorizeDownloadInvite: async () => ({ ok: false, status: 403, error: 'INVALID_PASSWORD' }),
    markPersonInviteDownloaded: async () => {},
  })
  vm.runInContext(`${source}\nglobalThis.routeGET=GET;globalThis.routePOST=POST`, context)
  const endpoint = 'https://2aran.com/api/resources/deliver?resourceKey=resource:2aran-desktop&file=macos-arm64'

  const getResponse = await context.routeGET(new Request(endpoint))
  assert.equal(getResponse.status, 405)
  assert.equal((await getResponse.json()).error, 'POST_REQUIRED')
  assert.equal(unlockCalls, 0)
  assert.equal(privateGets, 0)

  const crossSite = await context.routePOST(new Request(endpoint, {
    method: 'POST',
    headers: { origin: 'https://evil.example' },
  }))
  assert.equal(crossSite.status, 403)
  assert.equal((await crossSite.json()).error, 'INVALID_ORIGIN')
  assert.equal(unlockCalls, 0)

  const posted = await context.routePOST(new Request(endpoint, {
    method: 'POST',
    headers: { origin: 'https://2aran.com' },
  }))
  assert.equal(posted.status, 200)
  assert.equal(posted.headers.get('location'), null)
  assert.match(posted.headers.get('content-disposition') || '', /^attachment;/)
  assert.match(posted.headers.get('content-type') || '', /application\/x-apple-diskimage/)
  assert.equal(await posted.text(), 'private-dmg-bytes')
  assert.equal(unlockCalls, 1)
  assert.equal(privateGets, 1)
  assert.equal(publicReads, 0)
})
