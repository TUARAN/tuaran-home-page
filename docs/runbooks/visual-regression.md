# 公开页截图回归

关联 Issue：#1170。配置在 `playwright.config.mjs`，用例在 `tests/visual/public-pages.spec.mjs`，CI 在 `.github/workflows/visual-regression.yml`。

## 覆盖范围

- 10 个公开页的首屏：首页、文章目录、关于、资源、工具、圈子、能力、赞助、联系、更新日志。
- 每页截两种尺寸：桌面 1280×800，手机 Pixel 7。
- 只选 `next start` 下不依赖 D1 和 Cloudflare 运行时也能完整渲染的页面。调研正文页需要 Cloudflare 运行时，暂不覆盖。
- `time`、`canvas`、`video`、`iframe`、`[aria-live]` 和带 `data-visual-volatile` 的元素截图时会被遮住。页面里有随时间或数据变化的区域，给它加 `data-visual-volatile`。
- 容差 2% 像素。
- 首页用例会 `emulateMedia({ reducedMotion: 'reduce' })` 固定轮播与联盟文案，并等待 `data-masonry-ready` 后再截图；其他页面不改媒体偏好。

## 生成或更新基准

基准截图必须在 CI 的 Linux 环境生成，本机 macOS 的字体渲染不同，不要提交本机截图。

1. 打开 GitHub Actions → Visual regression → Run workflow。
2. 选择要更新基准的分支（一般是改了版式的 PR 分支），勾选 `update_baseline`。
3. 运行结束后，workflow 会把 `tests/visual/__screenshots__/` 以 `[CF-Pages-Skip] chore(visual): 更新公开页基准截图` 提交回该分支。
4. 在 PR 的 Files changed 里逐张看新截图，确认改动符合预期再合并。

## 日常运行

- 每个指向 `main` 的 PR 自动运行。只改调研、文档、`public/data` 和 Markdown 的 PR 跳过。
- 当前是非阻断任务：失败不会挡住合并，但会在 PR 检查里显示。在 Artifacts 下载 `visual-regression-report`，里面有对比图。
- 连续两周没有误报后，在仓库分支保护里把 `Public page screenshots` 设为必过，并删掉 workflow 里的 `continue-on-error: true`。

## 本机试跑

主仓装好依赖后：

```bash
npm run build
npx playwright install chromium
npm run test:visual:update   # 生成本机基准，只用于试跑，不提交
npm run test:visual
```
