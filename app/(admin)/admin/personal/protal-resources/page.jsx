import AdminPageGate from '../../../components/AdminPageGate'
import { AdminButton, AdminPage, Section, StatusPill } from '../../../components/ui'
import { resolveAdminTrail } from '../../../../../lib/admin/adminRoutes'
import { PROTAL_TASK } from '../../../../../lib/admin/tonyScrapeTasks'
import { PROTAL_CATALOG_URL, PROTAL_GUIDES, protalSections } from '../../../../../lib/admin/protalResources'
import { readMaintenanceMatcher } from '../../../../../lib/content/maintenanceRuntime'
import ProtalDirectory from './ProtalDirectory'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'
const directoryTitle = resolveAdminTrail(PROTAL_TASK.boardHref).at(-1).label

export const metadata = {
  title: directoryTitle,
  robots: { index: false, follow: false },
}

// 后台与主站独立部署。按主站当前可见目录取标题，不转发登录信息或搜索词。
async function readPublicCatalog() {
  try {
    const response = await fetch(PROTAL_CATALOG_URL, {
      cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return null
    const { items } = await response.json()
    return Array.isArray(items) ? items : null
  } catch {
    return null
  }
}

export default async function ProtalResourcesPage() {
  const [items, maintenance] = await Promise.all([readPublicCatalog(), readMaintenanceMatcher()])
  const sections = protalSections(items, maintenance.isHref)
  return (
    <AdminPageGate label={directoryTitle} returnTo={PROTAL_TASK.boardHref} description="资料目录仅站长本人可见。">
      <AdminPage
        title={directoryTitle}
        description="在 NAS 查中国移动办公门户的流程、手册和制度原件。在站内查公司、人物、产品和业务背景。"
        actions={<AdminButton href="/admin/tony-scrape">东尼抓取任务台</AdminButton>}
      >
        <Section
          title="门户资料归档"
          description="挂载或下载整个目录后，用浏览器打开「00-从这里开始.html」。查原件时，选择「检索 879 条业务记录」，多个关键词用空格隔开。"
          actions={<StatusPill tone="info" icon={false}>{PROTAL_TASK.capturedAt.slice(0, 10)} · {PROTAL_TASK.span}</StatusPill>}
        >
          <p className="mb-4 select-all break-all rounded-lg bg-[#f3f5f0] px-3 py-2 text-sm leading-6 dark:bg-gray-800">
            NAS → 个人文件夹 → {PROTAL_TASK.title} → {PROTAL_TASK.archive} → 业务资料检索.html
          </p>
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {PROTAL_GUIDES.map(([label, file, guide]) => (
              <div key={file}>
                <dt className="text-sm font-medium">{label}</dt>
                <dd className="m-0 mt-1 text-[13px] leading-6 text-[#596056] dark:text-gray-300">
                  <span className="block font-mono text-xs text-[#617152] dark:text-[#b9cdb1]">{file}</span>
                  {guide}
                </dd>
              </div>
            ))}
            <div>
              <dt className="text-sm font-medium">核验原件</dt>
              <dd className="m-0 mt-1 text-[13px] leading-6 text-[#596056] dark:text-gray-300">
                <span className="block font-mono text-xs text-[#617152] dark:text-[#b9cdb1]">SHA256SUMS.txt</span>
                归档目录的 203 个文件已逐项核对。校验表自身的摘要见上层「抓取记录.json」。软件仅保存，未运行或安装。
              </dd>
            </div>
          </dl>
        </Section>
        {items === null && (
          <p role="status" className="mt-5 text-sm text-amber-800 dark:text-amber-300">
            主站目录暂时不可用。可查 NAS 中的「站内资料索引.json」或稍后刷新。
          </p>
        )}
        <ProtalDirectory sections={sections} />
      </AdminPage>
    </AdminPageGate>
  )
}
