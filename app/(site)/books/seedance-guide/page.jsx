import Image from 'next/image'
import Link from 'next/link'
import { IconBook2, IconExternalLink } from '@tabler/icons-react'

import PageContainer from '../../components/PageContainer'
import MoreBooks from '../MoreBooks'
import SignatureEditionCard from '../SignatureEditionCard'
import { PUBLISHED_WORKS } from '../../../../lib/site/publishedWorks'

const book = PUBLISHED_WORKS.find((work) => work.href === '/books/seedance-guide')
const isbn = '9787522648545'

const tagline = '一条创意，走向电影级成片。'

const highlights = [
  { kicker: '4K', title: '电影级画面质感', detail: '光影、镜头语言与成片风格有可对照的实操路径。' },
  { kicker: '30 秒', title: '短叙事创作', detail: '在极短时长里完成起承转合，适合短视频与微短剧节奏。' },
  { kicker: '50+', title: '多模态参考', detail: '文、图、镜头与提示词组合，降低反复试错的成本。' },
  { kicker: '全类型', title: '一本覆盖多种片型', detail: '情真剧、漫剧、解说剧、微短剧与广告短片均可按章查阅。' },
]

const formats = ['情真剧', '漫剧', '解说剧', '微短剧', '广告短片']

const topics = [
  {
    number: '01',
    title: '文生视频与图生视频',
    detail: '从提示词、参考图到镜头生成，弄清 Seedance 两条主入口各自擅长的场景与取舍。',
  },
  {
    number: '02',
    title: '分镜与多镜头叙事',
    detail: '把一句创意拆成镜号与连贯镜头，让 AI 生成结果能拼成完整故事线。',
  },
  {
    number: '03',
    title: '一键成片与 30 秒叙事',
    detail: '结合新版本一键成片能力，掌握短时长内的节奏、转折与收束写法。',
  },
  {
    number: '04',
    title: '配音、剪辑与工具协同',
    detail: '衔接配音与剪辑环节，并对照即梦 AI、豆包、剪映、可灵等工具的协同工作流。',
  },
]

const pitch =
  '想把脑洞变成能发布的成片，这本书按「创意—分镜—生成—配音—剪辑」拆成可照着做的步骤。围绕 Seedance 文生视频、图生视频与多镜头叙事，讲清从草图到导出的衔接方式；横跨度剧、漫剧、解说与商业短片的常见形态，方便按项目类型对号入座。'

export const dynamic = 'force-static'

export const metadata = {
  alternates: { canonical: '/books/seedance-guide' },
  title: '《Seedance：电影级AI视频创作指南》｜涂阿燃（笔名：涂智岩）、李谊林联合编著',
  description: `${tagline}${book.description}`,
  openGraph: {
    url: 'https://2aran.com/books/seedance-guide',
    title: '《Seedance：电影级AI视频创作指南》｜涂阿燃、李谊林联合编著',
    description: tagline,
    images: [book.image],
  },
}

export default function SeedanceGuidePage() {
  return (
    <PageContainer className="pb-12 pt-6 md:pt-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Book',
            name: book.title,
            isbn,
            author: [
              { '@type': 'Person', name: '涂阿燃', alternateName: '涂智岩' },
              { '@type': 'Person', name: '李谊林' },
            ],
            publisher: { '@type': 'Organization', name: book.publisher },
            image: `https://2aran.com${book.image}`,
            url: `https://2aran.com${book.href}`,
          }).replace(/</g, '\u003c'),
        }}
      />
      <nav aria-label="当前位置" className="mb-6 text-[13px] text-slate-500 dark:text-gray-400">
        <Link href="/" className="hover:underline">
          首页
        </Link>
        <span className="mx-2" aria-hidden="true">
          /
        </span>
        <Link href="/resources/books" className="hover:underline">
          图书馆
        </Link>
        <span className="mx-2" aria-hidden="true">
          /
        </span>
        <span className="text-slate-800 dark:text-gray-200">Seedance</span>
      </nav>

      <section className="relative overflow-hidden rounded-[22px] border border-slate-200 bg-gradient-to-br from-slate-100 via-white to-indigo-50 shadow-[0_28px_80px_rgba(30,41,59,0.12)] dark:border-slate-600 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-40 h-[440px] w-[440px] rounded-full bg-indigo-300/40 blur-[100px] dark:bg-indigo-600/20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 -left-16 h-[280px] w-[280px] rounded-full bg-amber-200/50 blur-[80px] dark:bg-amber-600/10"
        />
        <div className="relative grid gap-6 px-5 py-6 md:grid-cols-[minmax(0,1fr)_minmax(240px,32%)] md:items-stretch md:gap-8 md:px-8 md:py-8">
          <div className="flex flex-col">
            <div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full border border-indigo-200 bg-white/90 px-3 py-1.5 text-[12px] font-semibold tracking-[0.06em] text-indigo-800 dark:border-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-200">
              <IconBook2 size={16} aria-hidden="true" /> {book.year} · {book.type} · {book.status}
            </div>
            <p className="mb-3 flex items-center gap-3 font-mono text-[12px] uppercase tracking-[0.23em] text-slate-500 dark:text-slate-400">
              <span aria-hidden="true" className="h-px w-8 bg-current" />
              Cinematic AI · Seedance
            </p>
            <h1 className="mb-3 font-serif text-[clamp(1.75rem,3.6vw,2.85rem)] font-bold leading-[1.15] tracking-[0.01em] text-slate-900 dark:text-white">
              Seedance
              <br />
              电影级 AI 视频创作指南
            </h1>
            <p className="mb-3 text-[17px] font-medium leading-8 text-indigo-900 dark:text-indigo-200">{tagline}</p>
            <p className="mb-3 max-w-[36rem] text-[15px] leading-8 text-slate-600 dark:text-slate-300">{book.description}</p>
            <p className="mb-4 max-w-[36rem] text-[14px] leading-7 text-slate-500 dark:text-slate-400">{pitch}</p>
            <div className="mb-4 flex flex-wrap gap-2" aria-label="适用片型">
              {formats.map((label) => (
                <span
                  key={label}
                  className="rounded-md border border-indigo-200/80 bg-white/70 px-2.5 py-1 text-[11px] font-medium text-indigo-900 dark:border-indigo-800 dark:bg-indigo-950/50 dark:text-indigo-200"
                >
                  {label}
                </span>
              ))}
            </div>
            <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {highlights.map((item) => (
                <div
                  key={item.kicker}
                  className="rounded-xl border border-slate-200/90 bg-white/80 px-3 py-3 dark:border-slate-600 dark:bg-slate-800/80"
                >
                  <span className="block font-mono text-[13px] font-bold tracking-wide text-amber-700 dark:text-amber-400">
                    {item.kicker}
                  </span>
                  <span className="mt-1 block text-[13px] font-semibold leading-5 text-slate-800 dark:text-slate-100">
                    {item.title}
                  </span>
                  <span className="mt-1 block text-[11px] leading-5 text-slate-500 dark:text-slate-400">{item.detail}</span>
                </div>
              ))}
            </div>
            <div className="mt-auto flex flex-wrap gap-2">
              <div className="min-w-[9rem] flex-1 rounded-xl border border-slate-200 bg-white/90 px-4 py-3 dark:border-slate-600 dark:bg-slate-800/90">
                <span className="block text-[12px] font-semibold text-slate-500 dark:text-slate-400">作者</span>
                <span className="mt-1 block text-[14px] font-bold leading-6 text-slate-900 dark:text-white">
                  涂智岩、李谊林
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">涂阿燃（笔名涂智岩）联合编著</span>
              </div>
              <div className="min-w-[8rem] rounded-xl border border-slate-200 bg-white/90 px-4 py-3 dark:border-slate-600 dark:bg-slate-800/90">
                <span className="block text-[12px] font-semibold text-slate-500 dark:text-slate-400">ISBN</span>
                <span className="mt-1 block text-[15px] font-bold tabular-nums text-slate-900 dark:text-white">{isbn}</span>
              </div>
              <div className="min-w-[8rem] flex-1 rounded-xl border border-slate-200 bg-white/90 px-4 py-3 dark:border-slate-600 dark:bg-slate-800/90">
                <span className="block text-[12px] font-semibold text-slate-500 dark:text-slate-400">出版方</span>
                <span className="mt-1 block text-[14px] font-bold leading-6 text-slate-900 dark:text-white">
                  {book.publisher}
                </span>
              </div>
            </div>
          </div>
          <div className="mx-auto flex w-full max-w-[310px] items-center self-center md:self-stretch">
            <Image
              src={book.image}
              alt="《Seedance：电影级AI视频创作指南》图书封面"
              width={370}
              height={574}
              sizes="(max-width: 768px) 80vw, 310px"
              className="h-auto w-full rounded-2xl border border-white/90 shadow-[0_25px_65px_rgba(30,41,59,0.22)] dark:border-slate-600"
              priority
            />
          </div>
        </div>
      </section>

      <section
        id="buy"
        className="scroll-mt-28 mt-8 rounded-[24px] border border-slate-200 bg-white px-5 py-6 dark:border-slate-700 dark:bg-slate-900 md:mt-10 md:px-7 md:py-6"
        aria-labelledby="buy-heading"
      >
        <p className="mb-2 font-mono text-[12px] uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">Find the book</p>
        <h2 id="buy-heading" className="mb-3 font-serif text-[27px] font-semibold text-slate-900 dark:text-white">
          购书渠道
        </h2>
        <p className="mb-6 max-w-[46rem] text-[14px] leading-7 text-slate-600 dark:text-slate-300">
          通过京东购买链接下单，具体上架与库存以平台结果为准。下单前请核对书名、作者与 ISBN {isbn}。
        </p>
        <div className="mb-5">
          <SignatureEditionCard slug="seedance-guide" title="Seedance：电影级AI视频创作指南" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {book.purchaseUrls.map((href, index) => (
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-[15px] font-semibold text-slate-800 no-underline transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
            >
              <span>京东购买入口 {index + 1}</span>
              <IconExternalLink size={18} className="transition group-hover:translate-x-0.5" aria-hidden="true" />
            </a>
          ))}
        </div>
      </section>

      <section className="border-t border-slate-200 py-8 md:py-10 dark:border-slate-700" aria-labelledby="book-topics">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 font-mono text-[12px] uppercase tracking-[0.2em] text-indigo-700 dark:text-indigo-300">
              Inside the book
            </p>
            <h2 id="book-topics" className="mb-0 font-serif text-[28px] font-semibold text-slate-900 dark:text-white">
              从创意到成片
            </h2>
          </div>
          <p className="mb-0 max-w-[29rem] text-[14px] leading-7 text-slate-600 dark:text-slate-400">
            四个模块串起 Seedance 与常用 AI 视频工具，适合第一次系统上手，也适合已有项目需要查流程对照。
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {topics.map((topic) => (
            <article
              key={topic.number}
              className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-900"
            >
              <span className="mb-2 block font-mono text-[13px] font-bold tracking-[0.15em] text-indigo-600 dark:text-indigo-400">
                {topic.number}
              </span>
              <h3 className="mb-2 text-[19px] font-semibold text-slate-900 dark:text-white">{topic.title}</h3>
              <p className="mb-0 text-[14px] leading-7 text-slate-600 dark:text-slate-400">{topic.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <MoreBooks currentHref={book.href} />
    </PageContainer>
  )
}