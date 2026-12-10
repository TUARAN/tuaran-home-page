import Link from 'next/link'

import { TONY_SCRAPE_TASKS } from '../../../../lib/admin/tonyScrapeTasks'

function formatTime(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export default function TonyScrapeDesk() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-6">
      <p className="mb-1 font-mono text-[11px] tracking-wide text-[#8b8d82]">内容生产 · 抓取</p>
      <h1 className="font-serif text-[1.7rem] font-semibold tracking-[-0.02em] text-[#15140f] dark:text-gray-100">东尼抓取任务台</h1>
      <p className="mt-2 max-w-2xl text-[13px] leading-6 text-[#5f6158] dark:text-gray-400">
        这里只记本机插件导出过什么。JSON 和 Markdown 留在当次任务自己的去处，金额不进仓库。
      </p>
      <ul className="mt-6 space-y-4">
        {TONY_SCRAPE_TASKS.map((task) => (
          <li key={task.id} className="rounded-xl border border-[#e6e7df] px-4 py-4 dark:border-[#1b2430]">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="m-0 font-serif text-[1.15rem] text-[#15140f] dark:text-gray-100">{task.title}</h2>
              <span className="font-mono text-[12px] text-[#8b8d82]">{task.id}</span>
            </div>
            <p className="mb-0 mt-2 text-[13px] leading-6 text-[#5f6158] dark:text-gray-400">{task.note}</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px] sm:grid-cols-3">
              <div>
                <dt className="text-[#8b8d82]">工具</dt>
                <dd className="m-0 text-[#15140f] dark:text-gray-100">{task.tool} {task.version}</dd>
              </div>
              <div>
                <dt className="text-[#8b8d82]">方式</dt>
                <dd className="m-0 text-[#15140f] dark:text-gray-100">{task.method} · {task.ocrBlocks} 块 · {task.captures} 次</dd>
              </div>
              <div>
                <dt className="text-[#8b8d82]">页面</dt>
                <dd className="m-0 text-[#15140f] dark:text-gray-100">{task.page}</dd>
              </div>
              <div>
                <dt className="text-[#8b8d82]">覆盖</dt>
                <dd className="m-0 text-[#15140f] dark:text-gray-100">{task.span}</dd>
              </div>
              <div>
                <dt className="text-[#8b8d82]">开始</dt>
                <dd className="m-0 text-[#15140f] dark:text-gray-100">{formatTime(task.firstCapturedAt)}</dd>
              </div>
              <div>
                <dt className="text-[#8b8d82]">最后一次</dt>
                <dd className="m-0 text-[#15140f] dark:text-gray-100">{formatTime(task.capturedAt)}</dd>
              </div>
            </dl>
            {task.boardHref ? (
              <Link href={task.boardHref} className="mt-4 inline-flex text-[13px] text-[#376552] underline-offset-4 hover:underline dark:text-[#9dceb8]">
                {task.boardLabel}
              </Link>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
