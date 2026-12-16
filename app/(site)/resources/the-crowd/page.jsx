import Link from 'next/link'
import { serializeJsonLd } from '../../../../lib/site/jsonLd'
import BookToc from '../../components/book-reader/BookToc'
import PageContainer from '../../components/PageContainer'

export const dynamic = 'force-static'
const pdf = 'https://socserv.socsci.mcmaster.ca/~econ/ugcm/3ll3/lebon/Crowds.pdf'
const collection = 'https://wellcomecollection.org/works/yjcp7nex'
const critique = 'https://www.icrc.org/sites/default/files/external/doc/en/assets/files/other/irrc_860_reicher.pdf'
export const metadata = {
  title: '乌合之众：中文研究导读与中英文 PDF',
  description: '阅读古斯塔夫·勒庞的群体心理经典：核心观点、证据局限、现代社会认同研究，以及大学馆藏英文 PDF。',
  openGraph: { type: 'article', title: '乌合之众：中文研究导读与中英文 PDF', description: '群体心理经典的观点、局限与大学馆藏英文 PDF。', url: 'https://2aran.com/resources/the-crowd', locale: 'zh_CN' },
  twitter: { card: 'summary', title: '乌合之众：中文研究导读与中英文 PDF' },
  alternates: { canonical: '/resources/the-crowd' },
}

const sections = [
  { id: 'context', title: '一、把经典放回它的问题里', paragraphs: [
    '《乌合之众》的法文原名为 Psychologie des foules，1895 年出版，作者是古斯塔夫·勒庞。英文题名 The Crowd: A Study of the Popular Mind。书名所指的“群体”是一种心理状态：参与者的情绪和行动方向趋于一致，并不只是人数很多。',
    '这本书适合用来提出有关传播和集体行动的问题。把其中的断言当作普遍规律，则容易把有组织的合作、公共讨论与暴力冲突混成一种现象。中文标题本身带有贬义，阅读时尤其要避免先把研究对象判定为愚蠢。',
  ]},
  { id: 'argument', title: '二、勒庞怎样解释群体', paragraphs: [
    '全书分为三卷：群体心理、群体的意见与信念、不同群体的分类。阅读第一卷第一章，可以了解他的基本假设：匿名状态削弱个人责任感，情绪与行为通过感染和暗示扩散，个体的独立判断因而受到压制。这是作者的理论主张，不能直接当作已被普遍验证的因果链。',
    '第二卷第三章集中讨论领袖与说服手段。断言、重复、感染和威望是他的关键词。他关注为什么简洁而反复出现的说法能获得信任，以及为什么一个人的名望能够让受众暂缓质疑。这些观察提醒读者区分“我听过很多次”与“我看到过可靠证据”。',
    '第三卷把这一框架应用于陪审团、选民和议会。各章有鲜明的历史立场，论证主要依赖历史事例与概括；读者需要逐项追问样本如何选择、是否存在相反案例。',
  ]},
  { id: 'limits', title: '三、它的解释力到哪里为止', paragraphs: [
    '原著把遗传和所谓种族性格放在重要位置，并且常以精英的立场评价群众。这些预设会影响它选择什么事例、把什么行为算作理性。读者可以分析书中的传播机制，同时拒绝接受种族等级与群体低劣的概括。',
    'Reicher、Hopkins、Levine 与 Rath 在 2005 年的社会认同研究中提出不同解释：人们在群体中如何行动，取决于如何理解共同身份，以及事件对这种身份意味着什么。同样的集体动员，既可能支持迫害，也可能组织抵抗与保护。群体行为的具体内容因此不能被忽略。[3]',
    '这一分歧带来一个实用问题：观察群体时，除了问情绪是否激烈，还应问成员如何定义“我们”、认可哪些规范、认谁具有代表性，以及允许采取什么行动。',
  ]},
  { id: 'reading', title: '四、用于今天的讨论，先检查四件事', paragraphs: [
    '遇到一条被广泛转发的判断，先找最早来源，再检查后续帖子是否只是互相引用。转发数量不能替代独立证据数量。',
    '把人物威望与具体论证分开。一个人在自己的专业领域可靠，不意味着他对任何议题都有同样充分的知识。',
    '保留异议的具体内容。给不同意见贴上“乌合之众”的标签，会让自己失去检验判断的机会；能否回应反证，比能否辨认对方属于哪个群体更重要。',
    '分析网络舆论时还要考虑推荐排序、互动指标和平台激励。勒庞没有研究这些机制，用他的术语描述现象之后，仍需寻找当代证据。以上四点是阅读建议，不是原著结论的逐字转述。',
  ]},
]

const originalContents = [
  { heading: '第一卷：群体心理', chapters: [['群体的一般特征与心理统一', 13], ['群体的感情与道德', 20], ['群体的观念、推理与想象力', 35], ['群体信念的宗教形式', 43]] },
  { heading: '第二卷：群体的意见与信念', chapters: [['意见与信念的间接因素', 47], ['群体意见的直接因素', 59], ['群体领袖及其说服手段', 67], ['信念与意见变化的限度', 81]] },
  { heading: '第三卷：不同群体的分类与描述', chapters: [['群体的分类', 90], ['被称为犯罪群体的群体', 93], ['刑事陪审团', 96], ['选民群体', 100], ['议会', 107]] },
]

export default function TheCrowdPage() {
  return <PageContainer width="standard" className="py-10 md:py-16">
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd({
      '@context': 'https://schema.org', '@type': 'WebPage',
      name: '乌合之众：中文研究导读与中英文 PDF', url: 'https://2aran.com/resources/the-crowd', inLanguage: 'zh-CN',
      about: { '@type': 'Book', name: 'The Crowd: A Study of the Popular Mind', author: { '@type': 'Person', name: 'Gustave Le Bon' }, inLanguage: 'en' },
    }) }} />
    <Link href="/resources/books" className="text-sm underline underline-offset-4">返回图书馆</Link>
    <header className="my-8">
      <p className="text-sm text-[var(--site-muted)]">外部资源书 · 群体心理 · 原作者：古斯塔夫·勒庞</p>
      <h1 className="mt-3 text-3xl font-bold">乌合之众</h1>
      <p className="mt-4 leading-7">这部经典帮助我们追问群体如何被说服。阅读它的价值，也在于辨认它把复杂群体行为概括得过于简单的地方。</p>
      <p className="mt-3 text-sm text-[var(--site-muted)]">中文导读：TUARAN · Codex 协助 · 资料核对：2026-12-16</p>
    </header>
    <section aria-labelledby="pdf-title" className="rounded-xl border border-[var(--site-line)] p-5">
      <h2 id="pdf-title" className="text-xl font-semibold">中英文 PDF 对照阅读</h2>
      <p className="my-3 leading-7">PDF 来自麦克马斯特大学网站，共 129 页，封面标注 1896 年及 2001 年电子排版信息。它是英文版本，不是现代中文译本。点击后由来源网站提供阅读与保存。</p>
      <p className="my-3 leading-7">中文版：戴光年译，新世界出版社，版权页标注 2010 年出版、2011 年重印，共 219 页。中英文版本的编排与页码不同，请按章节主题对照阅读。</p>
      <div className="flex flex-wrap gap-5">
        <a href="/books/the-crowd-zh.pdf" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">打开中文 PDF ↗</a>
        <a href="/books/the-crowd-zh.pdf" download="乌合之众-戴光年译.pdf" className="underline underline-offset-4">下载中文 PDF</a>
        <a href={pdf} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">打开英文 PDF ↗</a>
        <a href={collection} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">查看 Wellcome 公版馆藏 ↗</a>
      </div>
      <p className="mt-3 text-sm leading-6 text-[var(--site-muted)]">Wellcome 对其馆藏标注 Public Domain Mark；该标记对应馆藏版本，不代表任意中文翻译或新版排印均可自由转载。</p>
    </section>
    <section aria-labelledby="original-contents-title" className="my-8 rounded-xl border border-[var(--site-line)] p-5">
      <h2 id="original-contents-title" className="text-xl font-semibold">原书目录 · 英文 PDF</h2>
      <p className="mt-2 text-sm leading-6 text-[var(--site-muted)]">全书三卷十三章，另有序言与引言。章名为英文目录的中文释义，不对应特定中文译本。点击章节打开英文 PDF；页码按所链接版本标注。</p>
      <div className="mt-4 grid gap-6 md:grid-cols-3">{originalContents.map(volume => <div key={volume.heading}>
        <h3 className="font-semibold">{volume.heading}</h3>
        <ol className="mt-3 list-inside list-decimal space-y-2 text-sm leading-6">{volume.chapters.map(([label, page]) => <li key={page}><a href={`${pdf}#page=${page}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{label}（第 {page} 页）</a></li>)}</ol>
      </div>)}</div>
    </section>
    <div className="grid items-start gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="min-w-0 lg:sticky lg:top-24">
        <BookToc title="中文导读目录" caption="以下四节是研究导读，并非原书章节。" groups={[{ heading: '导读', items: sections.map(s => ({ id: s.id, label: s.title })) }, { heading: '参考资料', items: [{ id: 'sources', label: '资料来源' }] }]} />
      </aside>
      <article className="prose-tuaran min-w-0 w-full">
      {sections.map(s => <section key={s.id} id={s.id} className="mb-8 scroll-mt-24"><h2>{s.title}</h2>{s.paragraphs.map(p => <p key={p}>{p}</p>)}</section>)}
      <section id="sources" className="scroll-mt-24"><h2>资料来源</h2><ol>
        <li><a href={pdf}>勒庞英文原著 PDF，麦克马斯特大学</a>：三卷结构与原著观点。</li>
        <li><a href={collection}>Wellcome Collection 馆藏记录</a>：英文馆藏、年代及使用标记。</li>
        <li><a href={critique}>Reicher 等，Entrepreneurs of hate and entrepreneurs of solidarity（2005）</a>：以社会认同解释集体传播与行动。</li>
      </ol></section>
      </article>
    </div>
  </PageContainer>
}
