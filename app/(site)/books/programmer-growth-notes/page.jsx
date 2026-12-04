import Image from 'next/image'
import Link from 'next/link'
import { IconBook2, IconExternalLink } from '@tabler/icons-react'

import MoreBooks from '../MoreBooks'
import SignatureEditionCard from '../SignatureEditionCard'

import PageContainer from '../../components/PageContainer'
import { PUBLISHED_WORKS } from '../../../../lib/site/publishedWorks'

const book = PUBLISHED_WORKS.find((work) => work.href === '/books/programmer-growth-notes')
const isbn = '9787111745600'

const tagline = '实用的编程技巧和职业发展指导，把路走得更远、更稳。'

const summary = '从职业认识、技术根基写到项目全局观、团队协作、职业发展与自驱力。'

const highlights = [
  { kicker: '8 章', title: '三条成长线', detail: '认识职业与技术根基，进入项目，再谈发展与自驱。' },
  { kicker: '根基', title: '语言和计算机基础', detail: '编程语言怎么学，以及网络、系统、数据结构与数据库。' },
  { kicker: '工程', title: '项目里怎么写', detail: '流程、Git、文档、敏捷，加上规范、评审和单元测试。' },
  { kicker: '200 万+', title: '职场手记', detail: '出版时全网技术博文阅读量超过 200 万，按章写成可查阅的记录。' },
]

const formats = ['职业认识', '技术根基', '项目全局观', '代码规范', '职业发展', '自驱力']

const pitch =
  '八章写成手记，给准备入行、刚入行，以及碰到瓶颈的程序员。前两章重新认识这个职业，并说明技术为什么是根基；中间三章进入项目，写全局观、协作，以及规范、评审和测试；后三章写升职、思维和自驱。'

export const dynamic = 'force-static'

export const metadata = {
  alternates: { canonical: '/books/programmer-growth-notes' },
  title: '《程序员成长手记》｜涂阿燃编著',
  description: `${tagline}${summary}`,
  openGraph: {
    url: 'https://2aran.com/books/programmer-growth-notes',
    title: '《程序员成长手记》｜涂阿燃编著',
    description: tagline,
    images: [book.image],
  },
}

const topics = [
  {
    number: '01',
    title: '重新认识这个职业',
    detail: '第 1 章从高薪、日常和职业气质写起，把外界印象放回真实岗位。',
  },
  {
    number: '02',
    title: '技术是成长的根基',
    detail: '第 2 章讲编程语言怎么学，以及网络、组成原理、操作系统、数据结构与数据库。',
  },
  {
    number: '03',
    title: '进入项目并写得住',
    detail: '第 3–5 章覆盖项目全局观、角色协作，以及规范、可读性、评审和单元测试。',
  },
  {
    number: '04',
    title: '发展、思维与自驱',
    detail: '第 6–8 章写产品意识、开源、时间与授权，以及格局和主动更新技术栈。',
  },
]
const searchTerm = encodeURIComponent('程序员成长手记 涂阿燃')
const stores = [
  { name: '得到', href: book.purchaseUrl, label: '前往得到阅读' },
  { name: '京东', href: `https://search.jd.com/Search?keyword=${searchTerm}` },
  { name: '当当', href: `https://search.dangdang.com/?key=${searchTerm}` },
  { name: '淘宝', href: `https://s.taobao.com/search?q=${searchTerm}` },
  { name: '拼多多', href: `https://mobile.yangkeduo.com/search_result.html?search_key=${searchTerm}` },
  { name: '微信读书', href: `https://weread.qq.com/web/search/books?keyword=${searchTerm}` },
]

export default function ProgrammerGrowthNotesBookPage() {
  return (
    <PageContainer className="pb-12 pt-6 md:pt-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', '@type': 'Book', name: book.title, isbn, author: { '@type': 'Person', name: '涂阿燃' }, publisher: { '@type': 'Organization', name: book.publisher }, image: `https://2aran.com${book.image}`, url: `https://2aran.com${book.href}` }).replace(/</g, '\u003c') }} />
      <nav aria-label="当前位置" className="mb-6 text-[13px] text-[#766f64] dark:text-gray-400">
        <Link href="/" className="hover:underline">首页</Link><span className="mx-2" aria-hidden="true">/</span>
        <Link href="/resources/books" className="hover:underline">图书馆</Link><span className="mx-2" aria-hidden="true">/</span>
        <span className="text-[#342d25] dark:text-gray-200">程序员成长手记</span>
      </nav>

      <section className="relative overflow-hidden rounded-[22px] border border-[#e5d8c6] bg-[#f7f1e8] shadow-[0_28px_80px_rgba(70,47,24,0.1)] dark:border-[#44362b] dark:bg-[#201b18]">
        <div aria-hidden="true" className="pointer-events-none absolute -right-20 -top-32 h-[420px] w-[420px] rounded-full bg-[#ffd69d]/60 blur-[90px] dark:bg-[#a55a2a]/25" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-16 h-[280px] w-[280px] rounded-full bg-[#f3d7b0]/80 blur-[80px] dark:bg-[#6b3a1e]/20" />
        <div className="relative grid gap-6 px-5 py-6 md:grid-cols-[minmax(0,1fr)_minmax(240px,32%)] md:items-center md:gap-8 md:px-8 md:py-8">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#d9ab77] bg-[#fff8ed] px-3 py-1.5 text-[12px] font-semibold tracking-[0.08em] text-[#8c471f] dark:border-[#875b38] dark:bg-[#3b2b20] dark:text-[#f6bf89]">
              <IconBook2 size={16} aria-hidden="true" /> {book.year} · {book.type} · {book.status}
            </div>
            <p className="mb-3 flex items-center gap-3 font-mono text-[12px] uppercase tracking-[0.23em] text-[#9b714e] dark:text-[#d7a071]"><span aria-hidden="true" className="h-px w-8 bg-current" />Career · Engineering</p>
            <h1 className="mb-3 font-serif text-[clamp(2rem,4vw,3.25rem)] font-bold leading-[1.13] tracking-[0.02em] text-[#2c231d] dark:text-[#f9eee2]">程序员<br />成长手记</h1>
            <p className="mb-3 text-[17px] font-medium leading-8 text-[#694d38] dark:text-[#e4b88f]">{tagline}</p>
            <p className="mb-3 max-w-[36rem] text-[15px] leading-8 text-[#5c554d] dark:text-[#d2c3b8]">{summary}</p>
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
                <span className="mt-0.5 block text-[11px] text-[#8c5a35] dark:text-[#e4b88f]">编著</span>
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
            <Image src={book.image} alt="《程序员成长手记》图书封面，作者涂阿燃" width={600} height={800} sizes="(max-width: 768px) 80vw, 310px" className="h-auto w-full" priority />
          </div>
        </div>
      </section>

      <section id="buy" className="scroll-mt-28 mt-8 rounded-[24px] border border-[#e0d2c1] bg-[#fffaf3] px-5 py-6 dark:border-[#46392e] dark:bg-[#201b18] md:mt-10 md:px-7 md:py-6" aria-labelledby="buy-heading">
        <p className="mb-2 font-mono text-[12px] uppercase tracking-[0.2em] text-[#ad693c] dark:text-[#e4a66c]">Find the book</p>
        <h2 id="buy-heading" className="mb-3 font-serif text-[27px] font-semibold text-[#2c2924] dark:text-gray-100">购书渠道</h2>
        <p className="mb-6 max-w-[46rem] text-[14px] leading-7 text-[#6c675f] dark:text-gray-300">通过得到查看阅读与购买信息，也可在其他平台搜索纸质书。具体上架与库存以平台结果为准，下单前请核对书名、作者和 ISBN {isbn}。</p>
        <div className="mb-5"><SignatureEditionCard slug="programmer-growth-notes" title="程序员成长手记" /></div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{stores.map((store) => <a key={store.name} href={store.href} target="_blank" rel="noopener noreferrer" className="group flex items-center justify-between rounded-xl border border-[#dfc5ac] bg-white px-4 py-3 text-[15px] font-semibold text-[#743e22] no-underline transition hover:-translate-y-0.5 hover:border-[#ae6e3e] hover:shadow-[0_10px_24px_rgba(112,65,26,0.1)] dark:border-[#654a36] dark:bg-[#2a2420] dark:text-[#ffd1a4]"><span>{store.label || `去${store.name}搜索`}</span><IconExternalLink size={18} className="transition group-hover:translate-x-0.5" aria-hidden="true" /></a>)}</div>
      </section>

      <section className="border-t border-[#e7e1d8] py-8 md:py-10 dark:border-[#30343a]" aria-labelledby="book-topics">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div><p className="mb-2 font-mono text-[12px] uppercase tracking-[0.2em] text-[#ad693c] dark:text-[#e4a66c]">Inside the book</p><h2 id="book-topics" className="mb-0 font-serif text-[28px] font-semibold text-[#2c2924] dark:text-gray-100 md:text-[28px]">八章，三条成长线</h2></div>
          <p className="mb-0 max-w-[29rem] text-[14px] leading-7 text-[#746f66] dark:text-gray-400">适合准备入行和刚入行的人通读，也适合卡在瓶颈时按章查阅。</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">{topics.map((topic) => <article key={topic.number} className="rounded-2xl border border-[#e7e1d8] bg-white p-5 dark:border-[#30343a] dark:bg-[#151a20]"><span className="mb-2 block font-mono text-[13px] font-bold tracking-[0.15em] text-[#be7845]">{topic.number}</span><h3 className="mb-2 text-[19px] font-semibold text-[#302b25] dark:text-gray-100">{topic.title}</h3><p className="mb-0 text-[14px] leading-7 text-[#6c675f] dark:text-gray-400">{topic.detail}</p></article>)}</div>
      </section>
      <MoreBooks currentHref="/books/programmer-growth-notes" />
    </PageContainer>
  )
}
