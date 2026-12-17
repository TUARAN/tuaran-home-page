import Link from 'next/link'

import AdminPageGate from '../../components/AdminPageGate'
import OperationsDirectory from '../../components/OperationsDirectory'
import { AdminPage, Section, StatCard, StatusPill } from '../../components/ui'
import {
  SECURITY_STANDARDS,
  SECURITY_STANDARDS_UPDATED_AT,
} from '../../../../lib/admin/securityStandards'
import {
  ACCEPTED_PUBLIC_METADATA,
  OPTIONAL_PRIVACY_ITEMS,
  PUBLICATION_BLOCKERS,
  PUBLICATION_DECISION,
  SECURITY_SELF_CHECK_SUMMARY,
  SECURITY_SELF_CHECK_UPDATED_AT,
} from '../../../../lib/admin/securitySelfCheck'
import {
  ATTACK_AUDIT_FINDINGS,
  ATTACK_AUDIT_PENDING_CHECKS,
  ATTACK_AUDIT_SUMMARY,
  ATTACK_AUDIT_UPDATED_AT,
  ATTACK_AUDIT_VERIFIED_SAFE,
  UPLOAD_DOWNLOAD_ROUTES,
} from '../../../../lib/admin/securityAttackAudit'

export const metadata = {
  title: '安全自查',
  description: '外部攻击面审计与仓库公开前的涉密检查记录。',
  robots: { index: false, follow: false },
}

const LEVEL_TONE = { 高: 'danger', 中: 'warning', 低: 'warning', 提示: 'info', 安全: 'success' }
const STATUS_TONE = { 待修: 'warning', 已修: 'success', 接受: 'neutral' }

function countBy(items, key) {
  return items.reduce((acc, item) => ({ ...acc, [item[key]]: (acc[item[key]] || 0) + 1 }), {})
}

function AttackAuditBlock() {
  const levels = countBy(ATTACK_AUDIT_FINDINGS, 'level')
  const open = ATTACK_AUDIT_FINDINGS.filter((item) => item.status === '待修').length
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="检查日期" value={ATTACK_AUDIT_UPDATED_AT} sub="只读代码审计快照" icon="audit" tone="info" />
        <StatCard label="高危 / 中危" value={`${levels['高'] || 0} / ${levels['中'] || 0}`} sub="已确认可利用的漏洞" icon="audit" tone={(levels['高'] || levels['中']) ? 'danger' : 'success'} />
        <StatCard label="低危 / 提示" value={`${levels['低'] || 0} / ${levels['提示'] || 0}`} sub="健壮性与纵深防御" icon="audit" tone="warning" />
        <StatCard label="待修" value={open} sub="见下方修复建议" icon="audit" tone={open ? 'warning' : 'success'} />
      </div>

      <Section className="mt-5" title="审计口径" description={`范围：${ATTACK_AUDIT_SUMMARY.scope}`}>
        <p className="text-[13px] leading-6 text-[#62645b] dark:text-gray-400">方法：{ATTACK_AUDIT_SUMMARY.method}</p>
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] leading-6 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
          {ATTACK_AUDIT_SUMMARY.conclusion}
        </div>
      </Section>

      <Section className="mt-5" title="发现与修复建议" description="按严重度排序，只列已在代码中确认的问题。">
        <div className="space-y-3">
          {ATTACK_AUDIT_FINDINGS.map((item) => (
            <article key={item.title} className="rounded-xl border border-[#dde0d5] p-4 dark:border-[#293544]">
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill tone={LEVEL_TONE[item.level] || 'neutral'} size="sm">{item.level}</StatusPill>
                <StatusPill tone={STATUS_TONE[item.status] || 'neutral'} size="sm" icon={false}>{item.status}</StatusPill>
                <h3 className="font-semibold text-[#2b2c28] dark:text-gray-100">{item.title}</h3>
              </div>
              <dl className="mt-3 grid gap-2 text-[13px] leading-6 md:grid-cols-[5rem_minmax(0,1fr)]">
                <dt className="font-medium text-[#777966] dark:text-gray-500">位置</dt><dd className="break-all font-mono text-[12px]">{item.location}</dd>
                <dt className="font-medium text-[#777966] dark:text-gray-500">说明</dt><dd>{item.detail}</dd>
                <dt className="font-medium text-[#777966] dark:text-gray-500">修复</dt><dd>{item.fix}</dd>
              </dl>
            </article>
          ))}
        </div>
      </Section>

      {UPLOAD_DOWNLOAD_ROUTES.length ? (
        <Section className="mt-5" title="上传下载链路" description="后台与公开的文件上传、下载接口逐条结论。">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px] leading-6">
              <thead className="text-[#777966] dark:text-gray-500">
                <tr><th className="py-2 pr-3 font-medium">接口</th><th className="py-2 pr-3 font-medium">方向</th><th className="py-2 pr-3 font-medium">鉴权</th><th className="py-2 pr-3 font-medium">结论</th><th className="py-2 font-medium">依据</th></tr>
              </thead>
              <tbody className="divide-y divide-[#e5e7df] dark:divide-[#293544]">
                {UPLOAD_DOWNLOAD_ROUTES.map((row) => (
                  <tr key={`${row.route}-${row.direction}`} className="align-top">
                    <td className="py-2 pr-3 font-mono text-[12px]">{row.route}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{row.direction}</td>
                    <td className="py-2 pr-3">{row.auth}</td>
                    <td className="py-2 pr-3"><StatusPill tone={LEVEL_TONE[row.level] || 'neutral'} size="sm">{row.level}</StatusPill></td>
                    <td className="py-2">{row.basis}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      {ATTACK_AUDIT_PENDING_CHECKS.length ? (
        <Section className="mt-5" title="待控制台核实" description="代码里看不出，需要到 Cloudflare 控制台确认。">
          <ItemList items={ATTACK_AUDIT_PENDING_CHECKS} />
        </Section>
      ) : null}

      <Section className="mt-5" title="已核对无问题的面" description="这些位置采用了正确的防御写法，本轮不需要改。">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {ATTACK_AUDIT_VERIFIED_SAFE.map((item) => (
            <article key={item.area} className="rounded-xl border border-[#dde0d5] p-4 dark:border-[#293544]">
              <h3 className="font-semibold text-[#2b2c28] dark:text-gray-100">{item.area}</h3>
              <p className="mt-2 text-[13px] leading-6 text-[#62645b] dark:text-gray-400">{item.note}</p>
            </article>
          ))}
        </div>
      </Section>
    </>
  )
}

function SecurityStandardsBlock() {
  return (
    <Section
      className="mt-5"
      title="安全规范依据"
      description={`移动智能终端与业务安全评估引用的 ${SECURITY_STANDARDS.length} 份规范与标准摘要。完整章节、版本状态和更多原文来源见《安全规范》手册。`}
    >
      <div className="mb-4 flex flex-wrap items-center gap-3 text-[12.5px]">
        <Link
          href="/admin/books/security-standards"
          className="rounded-full bg-[#15140f] px-3.5 py-1.5 font-medium text-white no-underline transition hover:bg-[#33312b] dark:bg-gray-100 dark:text-[#10161f] dark:hover:bg-gray-300"
        >
          打开《安全规范》手册
        </Link>
        <span className="text-[#777966] dark:text-gray-500">资料整理于 {SECURITY_STANDARDS_UPDATED_AT}</span>
      </div>
      <div className="grid gap-3 xl:grid-cols-2">
        {SECURITY_STANDARDS.map((doc) => (
          <article
            key={doc.id}
            className="flex flex-col rounded-xl border border-[#dde0d5] p-4 dark:border-[#293544]"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-serif text-[16px] font-semibold text-[#15140f] dark:text-gray-100">{doc.title}</h3>
              <StatusPill tone={doc.statusTone || 'neutral'} size="sm">{doc.status}</StatusPill>
            </div>
            <p className="mt-1 font-mono text-[11px] leading-5 text-[#777966] dark:text-gray-500">
              {[doc.code, doc.issuer, doc.publishedAt].filter(Boolean).join(' · ')}
            </p>
            <p className="mt-2 flex-1 text-[13px] leading-6 text-[#62645b] dark:text-gray-400">{doc.summary}</p>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 border-t border-[#e5e7df] pt-3 text-[12px] dark:border-[#293544]">
              <Link
                href={`/admin/books/security-standards#${doc.id}`}
                className="font-medium text-[#334d73] no-underline hover:underline dark:text-[#9db8e8]"
              >
                摘要与要点 →
              </Link>
              {doc.links.map((link) => (
                <a
                  key={link.url}
                  href={link.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-[#8b5a1f] no-underline hover:underline dark:text-[#a1ab76]"
                >
                  {link.label} ↗
                </a>
              ))}
            </div>
          </article>
        ))}
      </div>
    </Section>
  )
}

function ItemList({ items }) {
  return (
    <ul className="space-y-2 text-[13px] leading-6 text-[#454740] dark:text-gray-300">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <span className="mt-[10px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#8a9172]" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}

export default function SecuritySelfCheckPage() {
  return (
    <AdminPageGate
      label="安全自查"
      returnTo="/admin/security-self-check"
      description="外部攻击面审计与仓库公开前的涉密检查，仅站长本人可见。"
    >
      <AdminPage title="安全自查" description={ATTACK_AUDIT_SUMMARY.conclusion}>
        <OperationsDirectory activeHref="/admin/security-self-check" />
        <h2 className="mb-3 mt-2 font-serif text-[20px] font-semibold text-[#15140f] dark:text-gray-100">{ATTACK_AUDIT_SUMMARY.title}</h2>
        <AttackAuditBlock />

        <SecurityStandardsBlock />

        <h2 className="mb-3 mt-10 border-t border-[#e5e7df] pt-6 font-serif text-[20px] font-semibold text-[#15140f] dark:border-[#293544] dark:text-gray-100">{SECURITY_SELF_CHECK_SUMMARY.title}</h2>
        <p className="mb-4 text-[13px] leading-6 text-[#62645b] dark:text-gray-400">{SECURITY_SELF_CHECK_SUMMARY.conclusion}</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label="检查日期" value={SECURITY_SELF_CHECK_UPDATED_AT} sub="本次为只读人工审计快照" icon="audit" tone="info" />
          <StatCard label="确认明文凭据" value="0" sub="未发现生产 Key、密码、Cookie 或 .env 明文" icon="information" tone="success" />
          <StatCard label="已接受公开" value={ACCEPTED_PUBLIC_METADATA.length} sub="策略、架构与运营元数据三组" icon="seo" tone="success" />
          <StatCard label="处理记录" value={PUBLICATION_BLOCKERS.length} sub="三项公开前风险均已完成处理" icon="audit" tone="success" />
        </div>

        <Section
          className="mt-5"
          title="审计口径"
          description={`范围：${SECURITY_SELF_CHECK_SUMMARY.scope}`}
        >
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] leading-6 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
            {SECURITY_SELF_CHECK_SUMMARY.credentialFinding}。这里的“涉密”是公开前的安全与隐私自检，不代表国家秘密认定，也不把所有内部资料自动视为秘密。
          </div>
        </Section>

        <Section
          className="mt-5"
          title="站长确认可公开的元数据"
          description="策略公开是一项主动取舍。以下条目保留记录，但不再单独作为仓库必须私有的理由。"
        >
          <div className="grid gap-4 xl:grid-cols-3">
            {ACCEPTED_PUBLIC_METADATA.map((entry) => (
              <article key={entry.group} className="rounded-xl border border-[#dde0d5] p-4 dark:border-[#293544]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-serif text-[16px] font-semibold text-[#15140f] dark:text-gray-100">{entry.group}</h3>
                  <StatusPill tone="success" size="sm">{entry.level}</StatusPill>
                </div>
                <div className="mt-3"><ItemList items={entry.items} /></div>
                <p className="mt-4 border-t border-[#e5e7df] pt-3 text-[12.5px] leading-6 text-[#686a61] dark:border-[#293544] dark:text-gray-400">
                  {entry.decision}
                </p>
              </article>
            ))}
          </div>
        </Section>

        <Section
          className="mt-5"
          title="公开前处理记录"
          description="重点不在策略是否见光，而在第三方权利、密码学暴露面和无法撤回的历史公开。三项现已完成。"
        >
          <div className="space-y-3">
            {PUBLICATION_BLOCKERS.map((item) => (
              <article key={item.title} className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900 dark:bg-emerald-950/20">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill tone="success" size="sm">{item.level}</StatusPill>
                  <h3 className="font-semibold text-[#2b2c28] dark:text-gray-100">{item.title}</h3>
                </div>
                <dl className="mt-3 grid gap-2 text-[13px] leading-6 md:grid-cols-[5rem_minmax(0,1fr)]">
                  <dt className="font-medium text-[#777966] dark:text-gray-500">依据</dt><dd>{item.evidence}</dd>
                  <dt className="font-medium text-[#777966] dark:text-gray-500">合理性</dt><dd>{item.rationale}</dd>
                  <dt className="font-medium text-[#777966] dark:text-gray-500">动作</dt><dd>{item.action}</dd>
                </dl>
              </article>
            ))}
          </div>
        </Section>

        <Section
          className="mt-5"
          title="可由站长接受的隐私取舍"
          description="这些信息有暴露成本，但不是凭据，也不必被夸大为硬性秘密。"
        >
          <div className="grid gap-3 md:grid-cols-3">
            {OPTIONAL_PRIVACY_ITEMS.map((item) => (
              <article key={item.title} className="rounded-xl border border-[#dde0d5] p-4 dark:border-[#293544]">
                <h3 className="font-semibold text-[#2b2c28] dark:text-gray-100">{item.title}</h3>
                <p className="mt-2 text-[13px] leading-6 text-[#62645b] dark:text-gray-400">{item.decision}</p>
              </article>
            ))}
          </div>
        </Section>

        <Section className="mt-5" title="当前判断" description="公开与否应由可验证风险决定，不由“内部资料”这个标签决定。">
          <ItemList items={PUBLICATION_DECISION} />
        </Section>
      </AdminPage>
    </AdminPageGate>
  )
}
