import Link from 'next/link'
import JsonLd from '../../components/JsonLd'
import CopyIntroButton from '../../components/CopyIntroButton'

const repo = 'https://github.com/TUARAN/t3-smart-router'
const install = 'npx skills add TUARAN/t3-smart-router'
const example = '@DDDD 给登录模块补上多账号切换测试，再请另一个模型审查边界情况。'

const title = 'DDDD「懂得都懂」智能路由 · T3 Code'
const description = '在 T3 Code 里发送 @DDDD，让主线程按任务选择模型，分配实现、测试与审查。查看安装命令、调用示例和路由规则。'

export const metadata = {
  title,
  description,
  openGraph: {
    title,
    description,
    url: '/tools/dddd',
    type: 'website',
  },
  alternates: { canonical: '/tools/dddd' },
}

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareSourceCode',
  name: 'DDDD「懂得都懂」智能路由',
  description,
  url: 'https://2aran.com/tools/dddd',
  codeRepository: repo,
  license: repo + '/blob/main/LICENSE',
  runtimePlatform: 'T3 Code',
  inLanguage: 'zh-CN',
}

const steps = [
  ['读懂任务', '主线程先读项目规则和已有测试，找出切换账号时需要检查的状态。'],
  ['分配测试', '由编码模型补测试，覆盖切换后旧账号数据残留、登录失效等情况。'],
  ['交叉审查', '有其他可用模型时，请它独立检查遗漏。主线程复跑测试，汇总改动和未验证项。'],
]

function Snippet({ text, label }) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#335066] bg-[#102032] p-4 text-white">
      <code className="min-w-0 flex-1 basis-64 select-all break-words text-sm leading-7">{text}</code>
      <CopyIntroButton direct text={text} label={label} />
    </div>
  )
}

export default function DdddPage() {
  return (
    <article className="mx-auto max-w-5xl px-5 py-10 text-slate-900 dark:text-slate-100 sm:px-8 sm:py-16">
      <JsonLd data={jsonLd} />
      <Link href="/tools" className="text-sm underline underline-offset-4">← 工具与下载</Link>
      <header className="mt-6 overflow-hidden rounded-3xl bg-[#102032] text-white">
        <div className="grid items-center gap-4 px-6 pt-9 sm:px-10 lg:grid-cols-2">
          <div>
            <p className="font-mono text-xs tracking-widest text-[#73ebd4]">T3 CODE / MIT</p>
            <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
              <span className="sr-only">DDDD </span>「懂得都懂」智能路由
            </h1>
            <p className="mt-4 leading-7 text-slate-200">在 T3 Code 里发一句 <strong className="font-mono text-[#73ebd4]">@DDDD</strong>，让主线程安排谁写代码、谁补测试、谁来复审。你在原对话里看结果。</p>
          </div>
          <img src="/images/tools/dddd.svg" alt="" width="960" height="400" className="w-full" />
        </div>
        <div className="px-6 pb-8 sm:px-10">
          <Snippet text={example} label="复制示例" />
          <div className="mt-6 flex flex-wrap items-center gap-6 text-sm font-semibold">
            <a href="#install" className="rounded-full bg-[#73ebd4] px-6 py-3 text-[#102032] hover:bg-white">安装技能 ↓</a>
            <a href={repo} className="underline underline-offset-4">GitHub 源码 ↗</a>
          </div>
        </div>
      </header>

      <section className="my-12">
        <h2 className="text-2xl font-bold">这条登录测试请求会怎么分工？</h2>
        <ol className="mt-6 grid gap-6 sm:grid-cols-3">
          {steps.map(([title, detail], index) => (
            <li key={title} className="border-t border-slate-300 pt-4 dark:border-slate-600">
              <h3 className="text-lg font-semibold"><span className="mr-3 font-mono text-teal-700 dark:text-teal-300">0{index + 1}</span>{title}</h3>
              <p className="mt-2 leading-7 text-slate-600 dark:text-slate-300">{detail}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="install" className="scroll-mt-24 rounded-2xl bg-slate-100 p-6 dark:bg-slate-800 sm:p-8">
        <h2 className="text-2xl font-bold">在 T3 Code 里使用</h2>
        <p className="mt-4 leading-7">准备好 Python 3.9+，在 T3 Code 的 Settings → Providers 中配置至少一个可用账号。打开项目终端，运行安装命令，选择主线程使用的 Claude Code、Codex 或 OpenCode。</p>
        <Snippet text={install} label="复制安装命令" />
        <p className="mt-5 leading-7">新开主线程，直接粘贴上面的示例。<code>@DDDD</code> 是消息开头的文字口令，跳过 @ 菜单即可。已经说清任务时，单独发送 <code>@DDDD</code> 就能沿用最近一项未完成的任务。</p>
        <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-300">没反应？检查当前线程是否加载了 <code>t3-smart-router</code> 技能并能使用 T3 编排工具。旧版用户可用同一命令更新，原口令“帮我智能路由，任务是……”仍可用。</p>
      </section>

      <section className="mt-12 space-y-4 leading-7">
        <h2 className="text-2xl font-bold">会用哪些模型？</h2>
        <p>小任务由主线程直接完成。复杂任务按可用模型、推理强度和账号额度分配。默认优先使用订阅，按量付费的 API 需要你明确授权。任务在你的 T3 环境运行，网页只提供说明和可复制的文本。</p>
        <p>只有一个模型时无法跨模型复审。额度耗尽后，技能会尝试寻找可用账号。能否继续取决于 T3 返回的错误信息和账号权限，真实耗尽场景仍待完整验证。</p>
        <footer className="flex flex-wrap gap-x-6 gap-y-2 border-t border-slate-300 pt-5 text-sm underline underline-offset-4 dark:border-slate-600">
          <a href={repo + '/blob/main/references/model-routing.md'}>模型选择规则 ↗</a>
          <Link href="/articles/research/topics/t3-smart-router-localization">中文化设计记录</Link>
          <a href="https://github.com/wincrack07/t3-orchestrator">上游项目 t3-orchestrator ↗</a>
        </footer>
      </section>
    </article>
  )
}
