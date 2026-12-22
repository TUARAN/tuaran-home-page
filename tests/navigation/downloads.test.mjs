import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  BROWSER_EXTENSION_WORK_ITEMS,
  DESKTOP_APP_WORK_ITEMS,
  DOWNLOAD_ITEMS,
  getDownloadItemsByDate,
  getDownloadItemsByType,
} from '../../lib/site/downloadItems.js'
import { getLegacyPathRedirect } from '../../lib/site/indexingPolicy.js'
import { STATIC_PAGE_REGISTRY } from '../../lib/site/staticPageRegistry.mjs'
import { getToolDeliveryGroup, TOOL_ITEMS, TOOL_TYPE_META } from '../../lib/site/toolItems.js'

const root = new URL('../../', import.meta.url)

test('tools is the single public directory for online and downloadable tools', async () => {
  const [nav, downloadsPage] = await Promise.all([
    readFile(new URL('lib/site/siteNav.js', root), 'utf8'),
    readFile(new URL('app/(site)/downloads/page.jsx', root), 'utf8'),
  ])
  assert.match(nav, /href: '\/tools'[^}\n]*label: '工具与下载'/)
  assert.match(nav, /TOOL_RESOURCE_PATHS[\s\S]*'\/resources\/codex-model-switcher'/)
  assert.doesNotMatch(nav, /href: '\/downloads'[^}\n]*label: '下载中心'/)
  assert.doesNotMatch(nav, /href: '\/browser-extensions'/)
  assert.doesNotMatch(nav, /href: '\/desktop-apps'[^}\n]*label: '桌面应用'/)
  assert.match(downloadsPage, /permanentRedirect\('\/tools#downloads'\)/)
  assert.ok(STATIC_PAGE_REGISTRY.some((entry) => entry.path === '/tools' && entry.sitemap && entry.indexable))
  assert.ok(!STATIC_PAGE_REGISTRY.some((entry) => entry.path === '/downloads' && entry.sitemap))
  assert.ok(!STATIC_PAGE_REGISTRY.some((entry) => entry.path === '/browser-extensions' && entry.sitemap))
  assert.ok(!STATIC_PAGE_REGISTRY.some((entry) => entry.path === '/desktop-apps' && entry.sitemap))
})

test('download compatibility exports are derived from the unified tools catalog', () => {
  const hrefs = DOWNLOAD_ITEMS.map((item) => item.href)
  const toolDownloadHrefs = TOOL_ITEMS.filter((item) => item.downloadType).map((item) => item.href)
  assert.deepEqual([...hrefs].sort(), [...toolDownloadHrefs].sort())
  assert.equal(getDownloadItemsByType('extension').length, TOOL_ITEMS.filter((item) => item.downloadType === 'extension').length)
  assert.equal(getDownloadItemsByType('desktop').length, TOOL_ITEMS.filter((item) => item.downloadType === 'desktop').length)
  assert.ok(TOOL_ITEMS.some((item) => item.id === 'aran-distributor'))
  assert.ok(DESKTOP_APP_WORK_ITEMS.some((item) => item.id === 'codex-model-switcher'))
  assert.ok(DOWNLOAD_ITEMS.every((item) => item.downloadType && item.downloadStatus))
})

test('downloadable tools default to newest-first order', () => {
  assert.ok(DOWNLOAD_ITEMS.every((item) => /^\d{4}-\d{2}-\d{2}$/.test(item.updatedAt)))
  const dates = getDownloadItemsByDate().map((item) => item.updatedAt)
  assert.deepEqual(dates, [...dates].sort((a, b) => b.localeCompare(a)))
})

test('usage filters distinguish browser extensions and desktop apps', () => {
  const browserExtensions = TOOL_ITEMS.filter((item) => getToolDeliveryGroup(item) === 'browser-extension')
  const desktopApps = TOOL_ITEMS.filter((item) => getToolDeliveryGroup(item) === 'desktop-app')
  assert.ok(browserExtensions.length > 0)
  assert.ok(desktopApps.length > 0)
  assert.ok(browserExtensions.every((item) => item.downloadType === 'extension'))
  assert.ok(desktopApps.every((item) => item.downloadType === 'desktop'))
})

test('tool purpose categories do not reuse delivery types', () => {
  const purposeIds = new Set(TOOL_TYPE_META.map((item) => item.id))
  assert.ok(TOOL_ITEMS.every((item) => purposeIds.has(item.type)))
  assert.ok(!purposeIds.has('online'))
  assert.ok(!purposeIds.has('extension'))
  assert.ok(!purposeIds.has('desktop'))
})

test('legacy download routes redirect into the unified tools directory', async () => {
  const [extensionsPage, desktopPage, nextConfig] = await Promise.all([
    readFile(new URL('app/(site)/browser-extensions/page.jsx', root), 'utf8'),
    readFile(new URL('app/(site)/desktop-apps/page.jsx', root), 'utf8'),
    readFile(new URL('next.config.js', root), 'utf8'),
  ])
  assert.match(extensionsPage, /permanentRedirect\('\/tools#browser-extensions'\)/)
  assert.match(desktopPage, /permanentRedirect\('\/tools#desktop-apps'\)/)
  assert.match(nextConfig, /source: '\/downloads'[\s\S]*destination: '\/tools#downloads'/)
  assert.match(nextConfig, /source: '\/browser-extensions'[\s\S]*destination: '\/tools#browser-extensions'/)
  assert.match(nextConfig, /source: '\/desktop-apps'[\s\S]*destination: '\/tools#desktop-apps'/)
  assert.deepEqual(getLegacyPathRedirect('/downloads'), { pathname: '/tools', hash: '#downloads' })
  assert.deepEqual(getLegacyPathRedirect('/browser-extensions'), { pathname: '/tools', hash: '#browser-extensions' })
  assert.deepEqual(getLegacyPathRedirect('/desktop-apps'), { pathname: '/tools', hash: '#desktop-apps' })
})

test('tools catalog separates purpose categories from delivery filters and syncs legacy hashes', async () => {
  const [page, directory] = await Promise.all([
    readFile(new URL('app/(site)/tools/page.jsx', root), 'utf8'),
    readFile(new URL('app/(site)/components/ShowcaseDirectory.jsx', root), 'utf8'),
  ])
  assert.match(page, /title: '工具与下载'/)
  assert.match(page, /field: 'deliveryGroup'/)
  assert.match(page, /expanded: true/)
  assert.match(page, /categoryTabsLabel: '用途'/)
  assert.match(page, /label: '使用方式'/)
  assert.match(page, /label: '网页'/)
  assert.match(page, /label: '浏览器扩展'/)
  assert.match(page, /label: '桌面应用'/)
  assert.match(page, /label: '外部网站'/)
  assert.doesNotMatch(page, /title: '在线工具'|title: '插件下载'/)
  assert.doesNotMatch(directory, /\[\{ value: 'all', label: '全部' \}/)
  assert.doesNotMatch(page, /value: 'download'|label: '下载安装'/)
  assert.match(directory, /role="tablist"/)
  assert.match(directory, /role="tab"/)
  assert.match(directory, /aria-selected=\{active\}/)
  assert.match(directory, /aria-pressed=\{active\}/)
  assert.doesNotMatch(page, /<select/)
  assert.match(directory, /window\.addEventListener\('hashchange', syncHashFilter\)/)
})

test('DDDD links to a public skill guide without claiming a desktop download', async () => {
  const item = TOOL_ITEMS.find((tool) => tool.id === 'dddd')
  assert.equal(item.href, '/tools/dddd')
  assert.equal(getToolDeliveryGroup(item), 'skill')
  assert.ok(!DOWNLOAD_ITEMS.some((download) => download.id === item.id))
  const page = await readFile(new URL('app/(site)/tools/dddd/page.jsx', root), 'utf8')
  assert.match(page, /@DDDD /)
  assert.ok(page.includes('npx skills add TUARAN/t3-smart-router'))
})
