// 公开关键页截图回归（#1170）。基准截图只在 CI 的 Linux 环境生成，见 docs/runbooks/visual-regression.md。
import { defineConfig, devices } from '@playwright/test'

const PORT = Number(process.env.VISUAL_PORT || 3311)
const BASE_URL = process.env.VISUAL_BASE_URL || `http://127.0.0.1:${PORT}`

export default defineConfig({
  testDir: './tests/visual',
  testMatch: /.*\.spec\.mjs$/,
  outputDir: './tmp/visual-results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { outputFolder: 'tmp/visual-report', open: 'never' }]] : 'list',
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.02, animations: 'disabled', caret: 'hide', scale: 'css' },
  },
  use: {
    baseURL: BASE_URL,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai',
    colorScheme: 'light',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.VISUAL_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: BASE_URL,
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
      },
})
