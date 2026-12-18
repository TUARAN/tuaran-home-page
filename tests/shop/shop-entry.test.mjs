import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { SHOP_ITEMS, SHOP_PATH, findShopItem, listShopItems } from '../../lib/shop/shopCatalog.js'
import { getDomainRecord } from '../../lib/site/domainRegistry.js'
import { SECONDARY_SITES } from '../../lib/site/secondarySites.js'
import { STATIC_PAGE_REGISTRY, getStaticPage } from '../../lib/site/staticPageRegistry.mjs'

const repoRoot = new URL('../..', import.meta.url)
const siteHeaderSource = await readFile(new URL('app/(site)/components/SiteHeader.jsx', repoRoot), 'utf8')
const globalsCss = await readFile(new URL('app/globals.css', repoRoot), 'utf8')
const shopPageSource = await readFile(new URL('app/(site)/shop/page.jsx', repoRoot), 'utf8')

test('shop catalog: ChatGPT recharge first, Claude recharge via Wokey second', () => {
  assert.equal(SHOP_PATH, '/shop')
  assert.equal(listShopItems().length, SHOP_ITEMS.length)

  const gptplus = findShopItem('gptplus')
  assert.equal(SHOP_ITEMS[0], gptplus)
  assert.equal(gptplus.status, 'available')
  assert.equal(gptplus.href, 'https://xiaoyaoshijie.com/r/E14D31')
  assert.equal(gptplus.title, '东尼智充社 · ChatGPT 直充')
  assert.equal(gptplus.sponsored, true)
  assert.equal(gptplus.actionLabel, '查看套餐和价格')
  assert.match(gptplus.desc, /ChatGPT 账号直充/)
  assert.doesNotMatch(gptplus.desc, /[¥￥]|企业采购|售后支持/)

  const claude = findShopItem('claude-recharge')
  assert.ok(claude, '缺少 Claude 代充商品')
  assert.equal(SHOP_ITEMS[1].id, 'claude-recharge')
  assert.equal(claude.status, 'available')
  assert.equal(claude.href, 'https://wokey.ai/r/6D1SSKHS')
  assert.equal(claude.wechat, true)
  const highlights = claude.highlights.map((highlight) => highlight.label)
  assert.ok(highlights.includes('离线可验证'))
  assert.ok(highlights.some((label) => label.includes('1:6.9')))
  assert.ok(highlights.some((label) => label.includes('微信')))
  assert.equal(findShopItem('claude-relay'), undefined, 'Claude 中转占位应已被代充商品替换')
})

test('shop identifies sponsored links and keeps a separate recharge landing page', () => {
  assert.match(shopPageSource, /item\.sponsored \? '推广'/)
  assert.match(shopPageSource, /sponsored noopener noreferrer/)
  assert.match(shopPageSource, /item\.actionLabel/)
  assert.doesNotMatch(shopPageSource, /能对交付负责|ChatGPT Plus \/ Pro 代充/)

  const site = SECONDARY_SITES.find(({ id }) => id === 'gptplus')
  assert.equal(site.label, '东尼智充社')
  assert.equal(site.labelEn, 'Tony Recharge')
  assert.equal(site.href, 'https://gptplus.2aran.com/')
  assert.match(site.detail, /逍遥世界/)
  const domain = getDomainRecord(new URL(site.href).hostname)
  assert.equal(domain.project, 'tuaran-gptplus')
  assert.match(domain.role, /东尼智充社/)
})

test('the standalone recharge page sends visitors to the same offer without collecting data or quoting prices', async () => {
  const html = await readFile(new URL('sites/gptplus/index.html', repoRoot), 'utf8')
  const site = SECONDARY_SITES.find((item) => item.id === 'gptplus')
  const links = [...html.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)]
  const referral = links.filter((link) => link[1] !== 'https://2aran.com/')
  assert.deepEqual(referral.map((link) => link[1]), [findShopItem(site.id).href])
  assert.match(referral[0][0], /rel="sponsored noopener noreferrer"/)
  assert.ok(html.includes(`<h1>${site.label}</h1>`))
  assert.ok(html.includes(`rel="canonical" href="${site.href}"`))
  assert.match(html, /推广/)
  assert.match(html, /逍遥世界/)
  assert.doesNotMatch(html, /<(?:script|input|form|iframe|dialog)\b|http-equiv="refresh"|[¥￥]|\d+\s*元|立减|质保|去支付|data-price|qrcodewechat/i)
})

test('every available shop item has a valid href; coming items stay placeholder', () => {
  for (const item of SHOP_ITEMS) {
    assert.ok(item.title && item.desc && item.tags?.length, `${item.id} 缺少文案`)
    if (item.status === 'available') {
      assert.match(item.href, /^https?:\/\//, `${item.id} 是开放商品，href 必须是绝对链接`)
    } else {
      assert.equal(item.href, null, `${item.id} 非开放商品不应带链接`)
    }
  }
})

test('site header picks include 甄选小店 with shop icon badge next to 大互动智能体', () => {
  assert.match(siteHeaderSource, /label: '甄选小店'/)
  assert.match(siteHeaderSource, /href: '\/shop'/)
  assert.match(siteHeaderSource, /tone: 'shop'/)
  assert.match(siteHeaderSource, /icon: 'shop'/)
  assert.match(siteHeaderSource, /site-header-pick-badge/)
  assert.match(siteHeaderSource, /site-header-pick-icon/)
  // 类名必须逐字出现在源码里，避免动态拼接导致样式丢失。
  assert.match(siteHeaderSource, /'site-header-pick-shop'/)
  const pickBlock = siteHeaderSource.match(/const HEADER_RECOMMENDATIONS = \[[\s\S]*?\]/)?.[0] ?? ''
  const xIndex = pickBlock.indexOf('大互动智能体')
  const shopIndex = pickBlock.indexOf('甄选小店')
  assert.ok(xIndex >= 0 && shopIndex > xIndex, '甄选小店应排在 大互动智能体 旁边之后')
})

test('globals.css styles the shop pick tone in light and dark themes', () => {
  assert.match(globalsCss, /\.site-header-pick-shop,/)
  assert.match(globalsCss, /\.dark \.site-header-pick-shop,/)
  assert.match(globalsCss, /\.site-header-pick-icon::before/)
  assert.match(globalsCss, /\.site-header-pick-badge/)
  assert.match(globalsCss, /--pick-dot: #d9772f;/)
  assert.match(globalsCss, /--pick-badge-bg: #f7dcc4;/)
  assert.match(globalsCss, /--pick-dot: #f29a55;/)
  assert.match(globalsCss, /--pick-badge-bg: #4a2e18;/)
})

test('/shop is registered as an indexable static page', () => {
  const entry = getStaticPage('/shop')
  assert.ok(entry, 'staticPageRegistry 缺少 /shop')
  assert.equal(entry.indexable, true)
  assert.equal(entry.sitemap, true)
  assert.ok(STATIC_PAGE_REGISTRY.some((page) => page.path === '/shop' && page.sitemap))
})

test('shop page renders catalog from shopCatalog and marks placeholders', () => {
  assert.match(shopPageSource, /from ['"].*lib\/shop\/shopCatalog/)
  assert.match(shopPageSource, /canonical: SHOP_PATH/)
  assert.match(shopPageSource, /购买入口准备中/)
})

test('shop cards with a WeChat action do not nest buttons inside the card link', () => {
  assert.match(shopPageSource, /ContactDialogButton/)
  assert.match(shopPageSource, /splitActions/)
  assert.match(shopPageSource, /加微信/)
  assert.match(shopPageSource, /item\.highlights/)
})
