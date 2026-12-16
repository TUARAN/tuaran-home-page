/** 东尼抓取任务目录。只记任务，不记金额、原文和云桌面地址。 */
export const TONY_SCRAPE_TASKS = [
  {
    id: '2026-12-10-ihr-payroll',
    title: 'iHR 我的工资单',
    tool: '东尼抓取',
    version: '0.3.0',
    method: 'OCR',
    captures: 47,
    ocrBlocks: 5,
    capturedAt: '2026-12-10T09:29:20.531Z',
    firstCapturedAt: '2026-12-10T09:03:52.698Z',
    page: 'iHR · 我的工资单',
    span: '2020-10 至 2026-11',
    note: '表头滚出画面。逐笔从 2020-12 起。2020-10 和 2020-11 只在画面汇总里，两笔月薪没有拆开。金额不进仓库。',
    boardHref: '/admin/contract-renewal/payroll',
    boardLabel: '薪资走势',
  },
]
