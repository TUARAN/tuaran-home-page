import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'
import test from 'node:test'

import {
  isTuaranAdminPagesPreviewHost,
  isTuaranOfficialPreviewHost,
  isTuaranPublicPagesPreviewHost,
} from '../../lib/site/tuaranPreviewHosts.js'

const [previewHostsSource, edgeSessionSource] = await Promise.all([
  readFile(new URL('../../lib/site/tuaranPreviewHosts.js', import.meta.url), 'utf8'),
  readFile(new URL('../../lib/auth/edgeSession.js', import.meta.url), 'utf8'),
])

const edgeAuthCookie = vm.runInNewContext(
  `${previewHostsSource.replace(/^export /gm, '')}
  ${edgeSessionSource.replace(/^import .*$/gm, '').replace(/^export /gm, '')}
  ;({ cookieScopeForHost, serializeCookie })`,
  {
    crypto,
    TextEncoder,
    TextDecoder,
    btoa,
    atob,
    URL,
    getOptionalRequestContext: () => null,
    process: { env: { NEXTAUTH_URL: 'https://2aran.com' } },
  }
)
const { cookieScopeForHost, serializeCookie } = edgeAuthCookie

test('official tuaran Pages preview host detection', () => {
  assert.equal(isTuaranPublicPagesPreviewHost('abc123.tuaran.pages.dev'), true)
  assert.equal(isTuaranPublicPagesPreviewHost('tuaran.pages.dev'), true)
  assert.equal(isTuaranPublicPagesPreviewHost('2aran.com'), false)
  assert.equal(isTuaranAdminPagesPreviewHost('branch.tuaran-admin-git.pages.dev'), true)
  assert.equal(isTuaranOfficialPreviewHost('preview.tuaran.pages.dev'), true)
  assert.equal(isTuaranOfficialPreviewHost('admin.2aran.com'), false)
})

test('preview hosts use host-only session cookies; production keeps .2aran.com', () => {
  assert.equal(cookieScopeForHost('8a5cd318.tuaran.pages.dev').domain, undefined)
  assert.equal(cookieScopeForHost('branch.tuaran-admin-git.pages.dev').domain, undefined)
  assert.equal(cookieScopeForHost('2aran.com').domain, '.2aran.com')
  assert.equal(cookieScopeForHost(undefined).domain, '.2aran.com')

  const previewCookie = serializeCookie('tuaran_session', 'token', {
    requestHost: 'abc.tuaran.pages.dev',
    secure: true,
  })
  assert.match(previewCookie, /^tuaran_session=token/)
  assert.doesNotMatch(previewCookie, /Domain=/)

  const prodCookie = serializeCookie('tuaran_session', 'token', {
    requestHost: '2aran.com',
    secure: true,
  })
  assert.match(prodCookie, /Domain=\.2aran\.com/)
})

test('middleware redirects unauthenticated preview admin visits to same-host login', async () => {
  const middlewareSource = await readFile(new URL('../../middleware.js', import.meta.url), 'utf8')
  assert.match(middlewareSource, /isTuaranOfficialPreviewHost\(host\)/)
  assert.match(
    middlewareSource,
    /if \(isTuaranOfficialPreviewHost\(host\)\) \{[\s\S]*new URL\('\/login', request\.url\)/
  )
  assert.match(middlewareSource, /request\.url\)[\s\S]*returnTo/)
})