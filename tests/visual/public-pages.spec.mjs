import { expect, test } from '@playwright/test'

// 只选 next start 下不依赖 D1 / Cloudflare 运行时也能完整渲染的公开页。
// 调研正文页需要 Cloudflare 运行时，暂不在此列。
export const VISUAL_PAGES = [
  { name: 'home', path: '/' },
  { name: 'articles', path: '/articles' },
  { name: 'about', path: '/about' },
  { name: 'resources', path: '/resources' },
  { name: 'tools', path: '/tools' },
  { name: 'circles', path: '/circles' },
  { name: 'capabilities', path: '/capabilities' },
  { name: 'donate', path: '/donate' },
  { name: 'contact', path: '/contact' },
  { name: 'changelog', path: '/changelog' },
]

// 时间、计数、动图等每次都会变的区域在截图时遮住，只比较版式。首页基准须在 GHA Linux 上生成或校验。
const VOLATILE = [
  'time',
  'canvas',
  'video',
  'iframe',
  '[data-visual-volatile]',
  '[aria-live]',
]

async function waitForStableHomeLayout(page) {
  await page.locator('.home-main-grid[data-masonry-ready="true"]').waitFor({ timeout: 15000 })
  await page.waitForFunction(() => {
    const alliance = document.querySelector('.home-alliance-h5-card[aria-hidden="false"]')
    if (alliance && !/博主联盟/.test(alliance.textContent || '')) return false
    return true
  }).catch(() => {})
}

for (const pageSpec of VISUAL_PAGES) {
  test(`${pageSpec.name} 首屏版式`, async ({ page }) => {
    if (pageSpec.name === 'home') {
      await page.emulateMedia({ reducedMotion: 'reduce' })
    }
    const response = await page.goto(pageSpec.path, { waitUntil: 'domcontentloaded' })
    expect(response?.status(), `${pageSpec.path} 状态码`).toBeLessThan(400)
    await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
    await page.evaluate(() => document.fonts?.ready)
    if (pageSpec.name === 'home') await waitForStableHomeLayout(page)
    await expect(page).toHaveScreenshot(`${pageSpec.name}.png`, {
      fullPage: false,
      mask: VOLATILE.map((selector) => page.locator(selector)),
    })
  })
}
