/** 东尼抓取任务目录。只记任务，不记金额、原文和云桌面地址。 */
export const PROTAL_TASK = {
  id: '2026-12-22-protal-resources',
  title: 'Protal资源抓取',
  tool: '东尼抓取',
  version: '0.3.0',
  method: 'OCR 与下载',
  resultLabel: '879 条索引',
  firstCapturedAt: '2026-12-22T14:46:27+08:00',
  capturedAt: '2026-12-22T16:32:51+08:00',
  page: '中国移动办公门户',
  span: '11 张清单',
  note: '按本地归档起止时间记录。31 份手册原件、54 个制度附件包和 14 个软件包已校验。原件保存在 NAS 个人文件夹。',
  boardHref: '/admin/personal/protal-resources',
  boardLabel: '查资料',
  archive: '业务资料整理-20261222-1446',
}

export const TONY_SCRAPE_TASKS = [
  PROTAL_TASK,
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
