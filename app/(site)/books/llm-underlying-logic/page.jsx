import Image from 'next/image'
import Link from 'next/link'
import { IconBook2, IconExternalLink } from '@tabler/icons-react'

import MoreBooks from '../MoreBooks'
import SignatureEditionCard from '../SignatureEditionCard'

import PageContainer from '../../components/PageContainer'
import { PUBLISHED_WORKS } from '../../../../lib/site/publishedWorks'

const book = PUBLISHED_WORKS.find((work) => work.href === '/books/llm-underlying-logic')
const isbn = '9787522648842'

const tagline = '看懂原理，理解边界，建立 AI 判断力。'

const highlights = [
  { kicker: '15 章', title: '三部分读完', detail: '理解与反思、架构与工程实践、趋势与思考。' },
  { kicker: '边界', title: '幻觉与推理', detail: '注意力、幻觉、推理和蒸馏，先认识能力停在哪里。' },
  { kicker: '工程', title: 'RAG 与 MCP', detail: '微调、量化、长上下文、私有化部署和工具协议。' },
  { kicker: '场景', title: '业务里的判断', detail: '金融、电信、医疗、法律与政企中的成本与可靠性。' },
]

const formats = ['模型原理', '幻觉与推理', 'RAG', '知识库', 'MCP', '智能体']

const pitch =
  '面向要做产品、运营和行业应用的读者。主线是「理解原理—认识边界—看懂应用」：先看模型本质、注意力、幻觉与推理，再进入 MCP、微调、量化、RAG 和私有化部署，最后用金融、电信、医疗、法律和政企场景核对数据、成本与可靠性。'

export const dynamic = 'force-static'

export const metadata = {
  alternates: { canonical: '/books/llm-underlying-logic' },
  title: '《AI大模型的底层逻辑》｜涂阿燃著',
  description: `${tagline}${book.description}`,
  openGraph: {
    url: 'https://2aran.com/books/llm-underlying-logic',
    title: '《AI大模型的底层逻辑》｜涂阿燃著',
    description: tagline,
    images: [book.image],
  },
}

const topics = [
  {
    number: '01',
    title: '理解与反思',
    detail: '模型本质、注意力机制、幻觉与推理、算法演进和模型蒸馏，看清能力从哪来、停在哪里。',
  },
  {
    number: '02',
    title: '架构与工程实践',
    detail: 'MCP、参数高效微调、量化、RAG 与长上下文、私有化部署，把概念落到可实施的系统上。',
  },
  {
    number: '03',
    title: '场景里的约束',
    detail: '结合金融、电信、医疗、法律和政企，讨论数据治理、性能、成本与系统可靠性。',
  },
  {
    number: '04',
    title: '趋势与智能体',
    detail: '小模型协作、智能体编排，以及模型、知识、工具和流程怎样一起工作。',
  },
]

const searchTerm = encodeURIComponent('AI大模型的底层逻辑')
const jdSearchTerm = encodeURIComponent('AI大模型的底层逻辑 涂阿燃')
const stores = [
  { name: '京东', href: `https://search.jd.com/Search?keyword=${jdSearchTerm}` },
  { name: '当当', href: `https://search.dangdang.com/?key=${searchTerm}` },
  { name: '淘宝', href: `https://s.taobao.com/search?q=${jdSearchTerm}` },
  { name: '拼多多', href: `https://mobile.yangkeduo.com/search_result.html?search_key=${searchTerm}` },
  { name: '微信读书', href: `https://weread.qq.com/web/search/books?keyword=${searchTerm}` },
]

export default function LlmUnderlyingLogicBookPage() {
  return (
    <PageContainer className="pb-12 pt-6 md:pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'Book', name: book.title, isbn, author: { '@type': 'Person', name: '涂阿燃' }, publisher: { '@type': 'Organization', name: book.publisher }, image: `https://2aran.com${book.image}`, url: `https://2aran.com${book.href}` }).replace(/</g, '\u003c') }} />
      <nav aria-label="当前位置" className="mb-6 text-[13px] text-[#766f64] dark:text-gray-400">
        <Link href="/" className="hover:underline">首页</Link><span className="mx-2" aria-hidden="true">/</span>
        <Link href="/resources/books" className="hover:underline">图书馆</Link><span className="mx-2" aria-hidden="true">/</span>
        <span className="text-[#342d25] dark:text-gray-200">AI大模型的底层逻辑</span>
      </nav>

      <section className="relative overflow-hidden rounded-[22px] border border-[#e5d8c6] bg-[#f7f1e8] shadow-[0_28px_80px_rgba(70,47,24,0.1)] dark:border-[#44362b] dark:bg-[#201b18]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 h-[420px] w-[420px] rounded-full bg-[#ffd69d]/60 blur-[90px] dark:bg-[#a55a2a]/25" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-16 h-[280px] w-[280px] rounded-full bg-[#f3d7b0]/80 blur-[80px] dark:bg-[#6b3a1e]/20" />
        <div className="relative grid gap-6 px-5 py-6 md:grid-cols-[minmax(0,1fr)_minmax(240px,32%)] md:items-center md:gap-8 md:px-8 md:py-8">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#d9ab77] bg-[#fff8ed] px-3 py-1.5 text-[12px] font-semibold tracking-[0.08em] text-[#8c471f] dark:border-[#875b38] dark:bg-[#3b2b20] dark:text-[#f6bf89]">
              <IconBook2 size={16} aria-hidden="true" /> {book.year} · {book.type} · {book.status}
            </div>
            <p className="mb-3 flex items-center gap-3 font-mono text-[12px] uppercase tracking-[0.23em] text-[#9b714e] dark:text-[#d7a071]"><span aria-hidden="true" className="h-px w-8 bg-current" />Judgment · RAG · Agents</p>
            <h1 className="mb-3 font-serif text-[clamp(2rem,4vw,3.25rem)] font-bold leading-[1.13] tracking-[0.02em] text-[#2c231d] dark:text-[#f9eee2]">AI大模型的<br />底层逻辑</h1>
            <p className="mb-3 text-[17px] font-medium leading-8 text-[#694d38] dark:text-[#e4b88f]">{tagline}</p>
            <p className="mb-3 max-w-[36rem] text-[15px] leading-8 text-[#5c554d] dark:text-[#d2c3b8]">{book.description}</p>
            <p className="mb-4 max-w-[36rem] text-[14px] leading-7 text-[#6c675f] dark:text-[#cbbbae]">{pitch}</p>
            <div className="mb-4 flex flex-wrap gap-2" aria-label="图书主题">
              {formats.map((label) => (
                <span key={label} className="rounded-md border border-[#b88755]/30 bg-white/70 px-2.5 py-1 text-[11px] font-medium text-[#8c5a35] dark:border-[#875b38] dark:bg-[#3b2b20]/60 dark:text-[#e4b88f]">{label}</span>
              ))}
            </div>
            <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {highlights.map((item) => (
                <div key={item.kicker} className="rounded-xl border border-[#d9c6ae] bg-white/80 px-3 py-3 dark:border-[#6b5140] dark:bg-[#302720]">
                  <span className="block font-mono text-[13px] font-bold tracking-wide text-[#ad693c] dark:text-[#f6bf89]">{item.kicker}</span>
                  <span className="mt-1 block text-[13px] font-semibold leading-5 text-[#2c231d] dark:text-[#f9eee2]">{item.title}</span>
                  <span className="mt-1 block text-[11px] leading-5 text-[#6c675f] dark:text-[#d2c3b8]">{item.detail}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <div className="min-w-[9rem] flex-1 rounded-xl border border-[#d9c6ae] bg-white/75 px-4 py-3 dark:border-[#6b5140] dark:bg-[#302720]">
                <span className="block text-[12px] font-semibold text-[#8c471f] dark:text-[#f6bf89]">作者</span>
                <span className="mt-1 block text-[14px] font-bold leading-6 text-[#2c231d] dark:text-[#f9eee2]">涂阿燃</span>
                <span className="mt-0.5 block text-[11px] text-[#8c5a35] dark:text-[#e4b88f]">著</span>
              </div>
              <div className="min-w-[8rem] rounded-xl border border-[#d9c6ae] bg-white/75 px-4 py-3 dark:border-[#6b5140] dark:bg-[#302720]">
                <span className="block text-[12px] font-semibold text-[#8c471f] dark:text-[#f6bf89]">ISBN</span>
                <span className="mt-1 block text-[15px] font-bold tabular-nums text-[#2c231d] dark:text-[#f9eee2]">{isbn}</span>
              </div>
              <div className="min-w-[8rem] flex-1 rounded-xl border border-[#d9c6ae] bg-white/75 px-4 py-3 dark:border-[#6b5140] dark:bg-[#302720]">
                <span className="block text-[12px] font-semibold text-[#8c471f] dark:text-[#f6bf89]">出版方</span>
                <span className="mt-1 block text-[14px] font-bold leading-6 text-[#2c231d] dark:text-[#f9eee2]">{book.publisher}</span>
              </div>
            </div>
          </div>
          <div className="mx-auto w-full max-w-[310px] overflow-hidden rounded-2xl border border-white/80 bg-white shadow-[0_25px_65px_rgba(68,44,22,0.2)] dark:border-[#5c4e45] dark:bg-[#2b2521]">
            <Image src={book.image} alt="《AI大模型的底层逻辑》图书封面，作者涂阿燃" width={1536} height={1536} sizes="(max-width: 768px) 80vw, 310px" className="h-auto w-full" priority />
          </div>
        </div>
      </section>

      <section id="buy" className="scroll-mt-28 mt-8 rounded-[24px] border border-[#e0d2c1] bg-[#fffaf3] px-5 py-6 dark:border-[#46392e] dark:bg-[#201b18] md:mt-10 md:px-7 md:py-6" aria-labelledby="buy-heading">
        <p className="mb-2 font-mono text-[12px] uppercase tracking-[0.2em] text-[#ad693c] dark:text-[#e4a66c]">Find the book</p>
        <h2 id="buy-heading" className="mb-3 font-serif text-[27px] font-semibold text-[#2c2924] dark:text-gray-100">购书渠道</h2>
        <p className="mb-6 max-w-[46rem] text-[14px] leading-7 text-[#6c675f] dark:text-gray-300">选择常用平台搜索本书，具体上架与库存以平台结果为准。下单前请核对书名、作者和 ISBN {isbn}。</p>
        <div className="mb-5"><SignatureEditionCard slug="llm-underlying-logic" title="AI大模型的底层逻辑" /></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{stores.map((store) => <a key={store.name} href={store.href} target="_blank" rel="noopener noreferrer" className="group flex items-center justify-between rounded-xl border border-[#dfc5ac] bg-white px-4 py-3 text-[15px] font-semibold text-[#743e22] no-underline transition hover:-translate-y-0.5 hover:border-[#ae6e3e] hover:shadow-[0_10px_24px_rgba(112,65,26,0.1)] dark:border-[#654a36] dark:bg-[#2a2420] dark:text-[#ffd1a4]"><span>去{store.name}搜索</span><IconExternalLink size={18} className="transition group-hover:translate-x-0.5" aria-hidden="true" /></a>)}</div>
      </section>

      <section className="border-t border-[#e7e1d8] py-8 md:py-10 dark:border-[#30343a]" aria-labelledby="book-topics">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div><p className="mb-2 font-mono text-[12px] uppercase tracking-[0.2em] text-[#ad693c] dark:text-[#e4a66c]">Inside the book</p><h2 id="book-topics" className="mb-0 font-serif text-[28px] font-semibold text-[#2c2924] dark:text-gray-100 md:text-[28px]">从理解原理到看懂应用</h2></div>
          <p className="mb-0 max-w-[29rem] text-[14px] leading-7 text-[#746f66] dark:text-gray-400">十五章分成三部分。适合建立判断，也适合按工程问题回查概念。</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">{topics.map((topic) => <article key={topic.number} className="rounded-2xl border border-[#e7e1d8] bg-white p-5 dark:border-[#30343a] dark:bg-[#151a20]"><span className="mb-2 block font-mono text-[13px] font-bold tracking-[0.15em] text-[#be7845]">{topic.number}</span><h3 className="mb-2 text-[19px] font-semibold text-[#302b25] dark:text-gray-100">{topic.title}</h3><p className="mb-0 text-[14px] leading-7 text-[#6c675f] dark:text-gray-400">{topic.detail}</p></article>)}</div>
      </section>
      <MoreBooks currentHref="/books/llm-underlying-logic" />
    </PageContainer>
  )
}
