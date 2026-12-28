import Link from 'next/link'
import { IconArrowRight, IconFileDescription, IconTerminal2, IconFileCheck } from '@tabler/icons-react'
import WeChatContact from '../../components/WeChatContact'

const steps = [
  { icon: IconFileDescription, title: '你提出需求', detail: '发来公开仓库链接，说明日期函数缺少闰年和跨时区测试。' },
  { icon: IconTerminal2, title: '协作者补测试', detail: '双方约好今晚交付。协作者用自己的 Codex 编写测试，在本地跑一遍。' },
  { icon: IconFileCheck, title: '你核对结果', detail: '收到代码补丁和测试报告后，你在项目里复跑测试，确认两种情况都通过。' },
]

export default function Market() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-6 text-stone-900 dark:text-gray-100 sm:py-10">
      <Link className="text-sm hover:underline" href="/codex-reset">← Codex 重置日历</Link>
      <header className="mb-8 mt-5 rounded-3xl bg-[#193c30] p-6 text-white sm:p-9">
        <h1 className="flex items-center gap-3 font-serif text-3xl font-bold sm:text-4xl">
          帮我用重置
          <span className="rounded-full border border-[#daf99e]/50 px-2.5 py-1 font-sans text-xs text-[#daf99e]">Beta 版</span>
        </h1>
        <p className="mt-4 max-w-2xl leading-7">
          你的 Codex 额度用完了，项目还差一点？有人在额度重置后正好有空，可以用自己的账号帮你补测试、修小问题或整理文档。双方先商量好时间、费用和验收标准，再交付文件或代码。
        </p>
      </header>

      <figure>
        <figcaption className="mb-4 font-serif text-xl font-semibold">举个例子，给开源项目补两组测试</figcaption>
        <ol className="grid gap-8 sm:grid-cols-3">
          {steps.map(({ icon: Icon, title, detail }, index) => (
            <li key={title} className="relative flex items-start gap-4 rounded-2xl border border-[var(--site-line)] bg-[var(--site-panel-strong)] p-5 sm:block">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-900 sm:mb-4">
                <Icon size={32} stroke={1.5} aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-semibold">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-[var(--site-muted)]">{detail}</p>
              </div>
              {index < steps.length - 1 && (
                <IconArrowRight aria-hidden="true" size={20} className="absolute -bottom-[27px] left-1/2 -translate-x-1/2 rotate-90 text-[var(--site-muted)] sm:-right-[27px] sm:bottom-auto sm:left-auto sm:top-1/2 sm:translate-x-0 sm:-translate-y-1/2 sm:rotate-0" />
              )}
            </li>
          ))}
        </ol>
      </figure>

      <section className="mt-8 border-t border-[var(--site-line)] pt-6">
        <h2 className="font-serif text-xl font-semibold">想找人帮忙，或想参与协作？</h2>
        <p className="mb-4 mt-2 leading-7">Beta 期间请加站长微信，备注「帮我用重置」。有需求就说说要做什么、何时需要。有空帮忙就说说擅长什么、能安排多久。</p>
        <WeChatContact />
        <p className="mt-4 text-sm leading-6 text-[var(--site-muted)]">只分享有权公开的材料。请勿发送密码、验证码或 API 密钥。双方各用自己的账号，站点不代收款，也不托管资金。</p>
      </section>
    </main>
  )
}
