import Link from 'next/link'

import DistributionCatalogBoard from '../../components/DistributionCatalogBoard'
import PageContainer from '../../components/PageContainer'
import SharePageButton from '../../components/SharePageButton'
import CopyIntroButton from '../../components/CopyIntroButton'
import { HARNESS_VERSION, PUBLIC_SKILL_DOWNLOAD_PATH } from '../../../../lib/distribution/harness.js'
import {
  EGO_LITE_DOWNLOADS,
  EGO_LITE_HOME,
  INSTALL_GUIDE_PATH,
  INSTALL_PROMPT,
  SUPPORTED_AGENTS,
} from '../../../../lib/distribution/installGuide.js'
import JsonLd from '../../components/JsonLd'

export const dynamic = 'force-static'

const PAGE_PATH = '/tools/aran-distributor'
const PAGE_URL = `https://2aran.com${PAGE_PATH}`
const TITLE = '东尼分发 Skill｜让你的 Agent 把文章发到各平台'
const AGENT_LINE = SUPPORTED_AGENTS.map((agent) => agent.name).join('、')
const DESCRIPTION = `装进 ${AGENT_LINE} 的分发 Skill。观点和文章按已有手册发到已接通的平台；电子书和开源项目先列出平台清单，手册补上后再开通。`

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: ['东尼分发 Skill', '2aran-distributor', 'ego lite', '多平台分发', 'Skill', 'Claude Code', 'Codex', 'Cursor', 'WorkBuddy', '豆包办公'],
  alternates: { canonical: PAGE_PATH },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: PAGE_PATH,
    type: 'website',
  },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: TITLE,
  description: DESCRIPTION,
  url: PAGE_URL,
  inLanguage: 'zh-CN',
  isAccessibleForFree: true,
}

const card = 'rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900'

export default function AranDistributorPage() {
  return (
    <PageContainer className="min-h-screen py-10 text-slate-900 dark:text-slate-100">
      <JsonLd data={jsonLd} />
      <nav aria-label="面包屑" className="text-sm text-slate-500">
        <Link href="/tools" className="hover:underline">
          工具与下载
        </Link>{' '}
        / 东尼分发 Skill
      </nav>

      <header className="mt-6 rounded-3xl bg-slate-950 p-7 text-white sm:p-12">
        <p className="text-xs font-medium tracking-widest text-emerald-300">Skill + ego lite · harness {HARNESS_VERSION}</p>
        <h1 className="mt-4 text-4xl font-semibold sm:text-5xl">东尼分发 Skill</h1>
        <p className="mt-5 max-w-2xl text-base leading-8 text-slate-300">
          装进你常用的 Agent，由 Agent 操作 ego lite 浏览器，按平台手册发到你自己的账号。观点和文章已经能发到写了手册的平台。电子书和开源项目的平台清单已经列上，手册补上之后再开通。
        </p>
        <div className="mt-7 flex flex-wrap gap-3">
          <a href="#quick-start" className="rounded-xl bg-emerald-300 px-5 py-3 text-sm font-semibold text-slate-950">
            三步上手
          </a>
          <a href={EGO_LITE_HOME} target="_blank" rel="noreferrer" className="rounded-xl border border-slate-600 px-5 py-3 text-sm">
            下载 ego lite
          </a>
          <SharePageButton
            title="东尼分发 Skill"
            text="装进 Agent 的分发 Skill，操作 ego lite 把文章发到你的内容平台。"
            url="https://2aran.com/tools/aran-distributor"
          />
        </div>
      </header>

      <section className="mt-8" aria-label="四种内容">
        <DistributionCatalogBoard
          interactive
          intro="勾选的是已经写了手册、现在能发的平台。灰色平台先留在清单里，手册写好之后才能发。这里的勾选只用来看覆盖范围，真正发布仍把任务交给 Agent。"
        />
      </section>

      <section className={`mt-8 ${card}`} aria-label="运行依赖">
        <h2 className="text-2xl font-semibold">需要两样东西</h2>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <dt className="font-medium">一个 Agent</dt>
            <dd className="mt-2 text-sm leading-7 text-slate-500 dark:text-slate-400">
              Skill 跑在 Agent 里。已支持：{AGENT_LINE}。
            </dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
            <dt className="font-medium">ego lite 浏览器</dt>
            <dd className="mt-2 text-sm leading-7 text-slate-500 dark:text-slate-400">
              Agent 用它打开各平台编辑器，登录态保存在你本机。支持 macOS 与 Windows，免费下载。
            </dd>
          </div>
        </dl>
      </section>

      <section id="quick-start" className={`mt-10 scroll-mt-24 ${card}`}>
        <h2 className="text-2xl font-semibold">三步上手</h2>
        <ol className="mt-6 space-y-6">
          <li className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-emerald-300 dark:bg-emerald-300 dark:text-slate-950">1</span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">下载并安装 ego lite，打开一次完成引导</h3>
              <p className="mt-2 text-sm leading-7 text-slate-500 dark:text-slate-400">
                官网{' '}
                <a href={EGO_LITE_HOME} target="_blank" rel="noreferrer" className="font-medium underline">
                  lite.ego.app
                </a>
                ，或直接下载：
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {EGO_LITE_DOWNLOADS.map((item) => (
                  <a
                    key={item.href}
                    href={item.href}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:border-slate-500 dark:border-slate-700"
                  >
                    {item.label}
                  </a>
                ))}
              </div>
            </div>
          </li>
          <li className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-emerald-300 dark:bg-emerald-300 dark:text-slate-950">2</span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">把这句话发给你的 Agent</h3>
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-slate-950 p-4">
                <code className="min-w-0 flex-1 break-all text-sm leading-7 text-emerald-200">{INSTALL_PROMPT}</code>
                <CopyIntroButton text={INSTALL_PROMPT} direct label="复制" />
              </div>
              <p className="mt-3 text-sm leading-7 text-slate-500 dark:text-slate-400">
                Agent 会读{' '}
                <a href={INSTALL_GUIDE_PATH} className="underline">
                  安装说明
                </a>
                ，自己把 Skill 放进对应目录并自检。装好后新开一个会话。
              </p>
            </div>
          </li>
          <li className="flex gap-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-950 text-sm font-semibold text-emerald-300 dark:bg-emerald-300 dark:text-slate-950">3</span>
            <div className="min-w-0 flex-1">
              <h3 className="font-semibold">任何公开文章都可以按这个 Skill 分发</h3>
              <p className="mt-2 text-sm leading-7 text-slate-500 dark:text-slate-400">
                把文章链接交给 Agent。本站文章、别处已经公开的文章都可以。Agent 按平台手册填进各家编辑器，发到你自己的账号。在本站文章页也可以点「分发到我的号」，把这篇的任务指令复制出来再粘贴给 Agent。
              </p>
            </div>
          </li>
        </ol>
        <p className="mt-6 border-t border-slate-200 pt-4 text-sm leading-7 text-slate-500 dark:border-slate-800 dark:text-slate-400">
          想手动装：
          <Link href="/skill-center/2aran-distributor" className="font-medium underline">
            Skill 中心
          </Link>
          查看说明，或{' '}
          <a href={PUBLIC_SKILL_DOWNLOAD_PATH} className="underline">
            下载 SKILL.md
          </a>
          ，放到 Agent skills 目录下的 <code>2aran-distributor/</code>。
        </p>
      </section>

      <section className={`mt-10 ${card}`}>
        <h2 className="text-2xl font-semibold">浏览器与登录态</h2>
        <p className="mt-3 text-sm leading-7 text-slate-500 dark:text-slate-400">
          登录态保存在你本机 ego Profile 的浏览器数据里，2aran 不会代存各平台密码。建议使用单独 Profile，不要与日常上网混用。平台改版时操作步骤可能失效，按智能体回报里的「手册偏差」更新 skill。
        </p>
        <dl className="mt-5 divide-y divide-slate-200 text-sm dark:divide-slate-800">
          {[
            ['专用 Profile', 'Agent 默认使用名为 SyncBlog 的 Profile；任务里可改 profileId。'],
            ['未登录', 'handOff 给你本人，登录成功后再继续。'],
            ['正文来源', '默认打开站内原文 URL 读取页面正文，任务不带全文（防镜像）。'],
            ['站长任务台', '调度电脑上的浏览器与译文和分发助手执行，不要求 ego lite；文章页 ego 按钮走任务台与全文，仅站长可见。'],
          ].map(([dt, dd]) => (
            <div key={dt} className="py-4">
              <dt className="font-medium">{dt}</dt>
              <dd className="mt-2 leading-7 text-slate-500 dark:text-slate-400">{dd}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="legacy-plugin" className={`mt-10 ${card}`}>
        <h2 className="text-2xl font-semibold">原 AI 分发大师（浏览器插件）</h2>
        <p className="mt-3 text-sm leading-7 text-slate-500 dark:text-slate-400">
          2026 年起插件与 VIP 安装包已停用，不再维护各平台 DOM 适配。多平台差异更适合「ego lite 浏览器 + 本机 Agent」；旧版说明见{' '}
          <Link href="/tools/syncblog-publisher/docs" className="underline">
            历史黄皮书
          </Link>
          （只读存档）。
        </p>
      </section>

      <footer className="mt-10 border-t border-slate-200 pt-6 text-sm leading-7 text-slate-500 dark:border-slate-800">
        技术 id：<code>2aran-distributor</code> · harness {HARNESS_VERSION}。转载或翻译时保留原文链接，并遵守目标平台规则。
      </footer>
    </PageContainer>
  )
}