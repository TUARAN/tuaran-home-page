import Link from 'next/link'
import XPage from '../../../(x)/x-workbench/XPage'
import { archiveImageView, archiveShanghaiDate } from '../../../../lib/interaction/archiveImage'
import archive from '../../../../lib/interaction/bigInteractionArchive.json'

import ContentEngagement from '../../components/ContentEngagement'
import ContentPvBeacon from '../../components/ContentPvBeacon'
import SharePageButton from '../../components/SharePageButton'
import ChapterNav from './ChapterNav'
import { BOOK_GROUPS } from '../../../../lib/interaction/interactionBook.mjs'
import { PracticeChapters, ReviewChapters, AppendixChapters } from '../x-reply-clipboard-extension/docs/ManualChapters'
import DocsHashNavigation from '../x-reply-clipboard-extension/docs/DocsHashNavigation'
import ProductionChapters from './ProductionChapters'
import PlateExhibition from './PlateExhibition'
import { ChapterSection, ChapterGroup } from './ChapterSection'
import GrokbotPlaybook from './grokbot/GrokbotPlaybook'
import { loadGrokbotBotCodeSections } from '../../../../lib/interaction/grokbotBotCode.js'
import styles from './whitepaper.module.css'

export const dynamic = 'force-static'

const chapters = BOOK_GROUPS
const botCodeSections = loadGrokbotBotCodeSections()

const path = '/theory'
const url = 'https://x.2aran.com/theory'
const shareUrl = 'https://x.2aran.com/theory'
const title = '大互动理论'
const bookTitle = '大互动理论'
const description = '把自己的判断变成跨平台互动策略。怎样从一条提问里发现客户需求，用作品推广自己，再把客户付费和平台创作者收益分开核算？'
const published = '2026-10-20'
const updated = '2027-01-02'
const archiveImageCount = archive.posts.reduce((count, post) => count + (Array.isArray(post.images) ? post.images.length : 0), 0)
const archivePostsWithoutImages = archive.posts.filter((post) => !post.images?.length).length

function ArchivePostImages({ images }) {
  const views = (Array.isArray(images) ? images : []).map(archiveImageView).filter(Boolean)
  if (!views.length) return '无配图'
  return (
    <div className={styles.archiveImages}>
      {views.map((image, index) => (
        <a key={`${image.src}-${index}`} href={image.href} target="_blank" rel="noopener noreferrer" aria-label={`查看第 ${index + 1} 张原帖图片`}>
          <img src={image.src} alt={`原帖配图 ${index + 1}`} loading="lazy" referrerPolicy="no-referrer" />
        </a>
      ))}
    </div>
  )
}

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  title: { absolute: `${bookTitle}｜大互动` },
  description,
  keywords: ['大互动理论', '互动获客', '推广自己', '创作者收益', '真实互动', '反馈', '互动质量', '独立判断', '跨平台互动', '东尼分发', 'Grokbot', '自我成长', '社交关系'],
  alternates: { canonical: url },
  openGraph: { type: 'article', title: bookTitle, description, url, locale: 'zh_CN', images: ['/resources/big-interaction-whitepaper/03.jpg'] },
  twitter: { card: 'summary_large_image', title: bookTitle, description },
}



const layers = [
  { number: '01', title: '大睡理论', action: '睡好觉，养足精神', detail: '先恢复注意力和情绪，再安排需要回应的交流。疲惫时做出的判断，往往经不起第二天再看。' },
  { number: '02', title: '大水理论', action: '多喝水，少喝饮料', detail: '把饮水和基本生活照顾放进白天的节奏里。身体有稳定支持，才留得住听完一段不同意见的精力。' },
  { number: '03', title: '大互动理论', action: '到能回应的场合里交流', detail: '走出一个人的郁闷，去可以说话、也可以被追问的地方。互动从一次真实回应开始，数量只是接触机会。' },
]

const innerCycle = [
  { number: '01', title: '互相鼓励', detail: '先让对方愿意把话说完。' },
  { number: '02', title: '观点碰撞', detail: '把不同意见放到同一件事上比较。' },
  { number: '03', title: '认识自我', detail: '看见自己原本忽略的条件。' },
  { number: '04', title: '调整行动', detail: '把一个修正带进下一次表达。' },
]

const outerCycle = ['理解边界', '逼近极限', '获得反馈', '修正行为', '突破边界']

const openingMoves = [
  { number: '01', title: '走出封闭', detail: '每天选一个还承受得住的接触：回复一个具体观点，向熟人请教一个问题，或参加有共同目标的活动。目的是让信息来源多出一种对照。' },
  { number: '02', title: '互动真诚', detail: '说明自己看到了什么、依据是什么、还想知道什么。意见不同时把这段话说完。一两句不顺耳的话，先拆开看哪些是信息。' },
  { number: '03', title: '持续修正', detail: '记下边界、感受和有用的反馈，带回下一次行动。分享自己的经历和偏好，是为了让对方知道怎么与你合作。' },
]

const dimensions = [
  { number: '01', title: '互动次数', question: '是否有足够的接触机会？', detail: '记录接触频率。次数说明机会多少，不能直接换成关系质量。' },
  { number: '02', title: '互动深度', question: '是否交换了真实的想法？', detail: '看讨论有没有越过寒暄，出现具体经历、事实来源和不同意见。' },
  { number: '03', title: '互动对象', question: '是否同频，能否双向回应？', detail: '同频指的是能把一件事谈下去。单向广播、从不回应，都不构成互动。' },
  { number: '04', title: '内容价值', question: '是否带来启发或共鸣？', detail: '一次交流可以留下事实、方法、问题或情感支持。礼貌点头留不下这些。' },
  { number: '05', title: '互动持续性', question: '是否有稳定的后续？', detail: '看回应能否跨过一天，以及有没有人把讨论推进到下一次行动。' },
]

const clearSources = [
  { title: '长期不更新', detail: '内容停更，已经不能提供新的对照。' },
  { title: '只发广告', detail: '每条都在带货或导流，缺少可讨论的判断。' },
  { title: '重复搬运', detail: '同一套说法反复出现，看不到来源和语境。' },
  { title: '从不回应', detail: '关注或评论之后没有回声，关系停在单向。' },
  { title: '标题盖过事实', detail: '情绪和口号很响，具体经历、数据和条件很少。' },
]

const keepSources = [
  { title: '同频伙伴', detail: '能把同一件事谈完，也接受不同结论。' },
  { title: '有深度的创作者', detail: '写清事实、方法和适用条件，值得回看。' },
  { title: '可以互相学习的同行', detail: '经验接近，能指出你忽略的操作细节。' },
  { title: '真诚回应的朋友', detail: '记得上下文，也愿意说出不同意的地方。' },
  { title: '可能一起做事的人', detail: '讨论能落到一个小目标、一次分工或一次反馈。' },
]

const plates = [
  { src: '/resources/big-interaction-whitepaper/04.jpg', width: 1122, height: 1402, title: '三层递进', viewpoint: '先照顾好身体，再走向更大的世界。', caption: '大睡、大水、大互动组成台阶。互动一层里的小循环是互相鼓励、观点碰撞、认识自我、调整行动。' },
  { src: '/resources/big-interaction-whitepaper/02.jpg', width: 688, height: 1024, title: '走出封闭', viewpoint: '主动走出去，让陌生的观点进入生活。', caption: '独处可以保留。下一步收成走出封闭、互动真诚、持续修正，并指向新朋友、新视角和新机会。' },
  { src: '/resources/big-interaction-whitepaper/03.jpg', width: 941, height: 1656, title: '行动循环', viewpoint: '接近边界，接收反馈，再修正行动。', caption: '理解边界、逼近极限、获得反馈、修正行为、突破边界。' },
  { src: '/resources/big-interaction-whitepaper/01.jpg', width: 1024, height: 1516, title: '互动质量', viewpoint: '每一次互动，都值得认真对待。', caption: '用次数、深度、对象、内容价值与持续性复盘。一边清理无效来源，一边留下能双向交流的人。' },
  { src: '/resources/big-interaction-whitepaper/05.webp', width: 1024, height: 1529, title: '持续练习', viewpoint: '选择能持续的行动，认真交流并根据反馈调整。', caption: '每日练习画成 1000 条评论、2000 个点赞、200 个关注和 200 条发帖。这些是画面设定，具体执行以账号当前能承受的节奏为准。' },
  { src: '/resources/big-interaction-whitepaper/social-interaction.png', width: 1199, height: 1312, title: '社交互动', viewpoint: '先了解对方，再决定怎样互动。', caption: '感知、表态、对话、传播、连接、创作、收束。读一读对方的主页，给感兴趣的内容留言，也可以在需要时取消关注，划清边界。' },
]

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'CreativeWork',
  name: bookTitle,
  description,
  url,
  inLanguage: 'zh-CN',
  author: { '@type': 'Person', name: 'TUARAN' },
  datePublished: published,
  dateModified: updated,
  image: plates.map((plate) => `https://2aran.com${plate.src}`),
  hasPart: BOOK_GROUPS.flatMap(group => group.items).map((chapter) => ({
    '@type': 'CreativeWork',
    name: chapter.label,
    url: `${url}#${chapter.id}`,
  })),
}

function BookPart({ id }) {
  const part = BOOK_GROUPS.find((group) => group.id === id)
  if (!part) return null
  return <header id={part.id} className={styles.partHeading}><p>{part.part ? `第${part.part}篇` : '附录'}</p><h2>{part.title}</h2><p>{part.description}</p></header>
}

export default function BigInteractionWhitepaperPage() {
  return (
    <XPage
      active="/theory"
      title={title}
      intro="把你的判断变成互动策略，找到需要你的人。用作品推广自己，分清接单收入和平台创作者收益。"
      meta={(
        <>
          <time dateTime={published}>{published}</time>
          <span>更新 {updated}</span>
          <span>三篇 · 二十三章 · 四则附录</span>
          <ContentPvBeacon category="resource" slug="big-interaction-whitepaper" display prefix="·" />
        </>
      )}
      after={<ContentEngagement contentKey="resource:big-interaction-whitepaper" width="standard" />}
    >
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />

        <DocsHashNavigation />
        <div className={styles.readingLayout}>
          <ChapterNav chapters={chapters} />

          <article className={styles.paper}>
            <section id="foreword" className={styles.section}>
              <p className={styles.sectionIndex}>PREFACE / 序</p>
              <h2>我为什么要做大互动</h2>
              <p className={styles.lead}>我在 X 上有个爱好，翻别人的关注列表。碰上一个有意思的人，我就想看看，他平常又爱看谁？</p>
              <p>顺着一个人的关注列表，走进另一个圈子。聊上几句，隔些日子又碰到了，打个招呼就能接着上回的话往下说。我在 X 上管这事叫「浇朋友」。</p>
              <blockquote>大互动理论的核心，就是不断逼近互动的边界，同时持续优化互动的质量。<br /><a href="https://x.com/tarsixseveneig1/status/2112395844578410695">矿工阿三，2026 年 10 月 20 日</a></blockquote>
              <p>可我在 X 上聊一个钟头，这一个钟头就没法拿去认识掘金的同行。再加上小红书、CSDN、知乎……我想把大互动做得更大，一天却还是只有这么长。</p>
              <p>在 AI 时代，我最看重的是<a href="https://x.com/tarsixseveneig1/status/2118189514292441406">个人独立的价值判断</a>。什么样的人让我愿意主动认识？碰到分歧，哪句话值得追问？什么时候该闭嘴？我把这些判断写成各个账号的互动策略，让大互动智能体在不同平台上替我执行。等人家回了话，我还得回来看看，先前的判断对不对。</p>
              <p>聊得投机，有时能交个朋友。有一类话我格外留意，比如“你上回给我看的那个，能帮我们店也做一份吗？”一个人愿意把自家的活儿交给你，往往是因为他亲眼见过你怎么解决问题。</p>
              <p>想靠手艺吃饭，先看<Link href="#creator-outcomes">一位摄影师怎样在互动里获客、推广自己</Link>。想知道平台给创作者结了多少钱，翻到<Link href="#outcome-loop">每周效果回看</Link>，把平台账单和客户付款分开算。</p>
            </section>

            <PlateExhibition plates={plates} />

            <BookPart id="method" />
            <ChapterSection id="framework" number={1} title="走向互动之前">
              <p className={styles.lead}>留出精力，才能把注意力放到别人身上，也能在讨论之后继续思考。</p>
              <h3 id="care">1.1 三层台阶</h3>
              <p>睡眠、饮水和互动可以排成一天的三个台阶：先恢复精力和情绪，再进入需要回应的交流。大吃大喝和长时间娱乐多半只是短暂补偿，不能替代休息和基本照顾。</p>
              <div className={styles.steps}>
                {layers.map((item) => (
                  <div key={item.number}>
                    <span>{item.number}</span>
                    <h3>{item.title}</h3>
                    <strong>{item.action}</strong>
                    <p>{item.detail}</p>
                  </div>
                ))}
              </div>
              <p>互动那一层里面还有一个小循环。它不替代睡眠和饮水，只描述一次交流内部怎样推进。</p>
              <div className={styles.chipRow} aria-label="互动内部循环">
                {innerCycle.map((item) => (
                  <div key={item.number}>
                    <b>{item.number}</b>
                    <strong>{item.title}</strong>
                    <span>{item.detail}</span>
                  </div>
                ))}
              </div>
              <p className={styles.smallNote}>这些台阶是生活经验的表达，并不构成医学上的因果顺序。睡眠和饮水需求因人而异，也不构成诊断或治疗建议。</p>
              <h3 id="opening">1.2 打开接触</h3>
              <p>独处可以保留，它常常是整理想法的时间；长期只接收同一类信息，判断就缺少对照。走出封闭之后，新朋友、新视角、新机会，以及因此变得更具体的世界会一起出现。</p>
              <div className={styles.steps}>
                {openingMoves.map((item) => (
                  <div key={item.number}>
                    <span>{item.number}</span>
                    <h3>{item.title}</h3>
                    <p>{item.detail}</p>
                  </div>
                ))}
              </div>
              <p>「该吃吃、该喝喝」管的是情绪：把生活照常过下去，不让一两句话占满一整天。饮水仍以少喝含糖饮料、按需补水为准。</p>
            </ChapterSection>

            <ChapterSection id="mechanism" number={2} title="互动怎样形成反馈">
              <p className={styles.lead}>一次交流会留下新的事实、分歧或合作机会。把它们带入下一次行动，互动才开始积累。</p>
              <div className={styles.flow} aria-label="大互动行动循环">
                {outerCycle.map((item, index) => (
                  <div key={item}>
                    <b>{String(index + 1).padStart(2, '0')}</b>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
              <h3 id="edge">2.1 理解边界，再逼近一点</h3>
              <p>先写清自己现在能参与的场合、时间和话题。逼近极限指的是比上次多走一小步：多问一个具体问题，多听完一段不同意见，多完成一次可以退出的合作。主动行动扩大的是接触面。身体不适、照护责任已经占满时间，或者对方不欢迎继续，这一步就停在「理解边界」。</p>
              <h3 id="express">2.2 真诚互动</h3>
              <p>说明自己观察到了什么、根据什么作出判断、还想知道什么。具体的问题比空泛的赞同或反对更容易让对方接上话。尊重不同观点，是把思想碰撞留在同一件事上：事实是否成立，条件是否相同，结论还能不能用。</p>
              <p>不怕冲突说的是把分歧留在问题本身：双方都还在讨论事实和条件，就可以继续。侮辱、骚扰、威胁和权力明显不对等的施压是停止信号，应直接结束接触。</p>
              <h3 id="revise">2.3 带走一次修正</h3>
              <p>交流结束后记下一个新信息、一处尚未解决的疑问，以及下一步能验证的小行动。反馈可能带来支持，也可能暴露表达问题。修正发生在后续的表达、判断和行动里，不发生在当时的情绪上。</p>
              <p>第三张图底下有一句话，「一个人的世界有多大，取决于他敢于与多大的世界互动。」原图下半部的购书信息是推广。</p>
              <h3 id="human-judgment">2.4 人的判断怎样变成跨平台策略</h3>
              <p>举个例子。我要找愿意长期做产品的人。新产品发布那天，大家都说「欢迎提意见」。我更想往前翻一个月，看看有人提了个麻烦的意见，作者改完以后，有没有特地回来叫那个人一声，「你再试试」。</p>
              <p>我愿意认识这个肯回头的人。这就是一个价值判断。把它用到自己的账号上，我也得给已经跟我说过话的人留时间。要是每天都忙着认识新人，昨天跟我讨论到一半的事，今天谁来回？</p>
              <p>于是我给 X 账号定了个先后顺序，优先回已有的对话，再参加新讨论。到了掘金，我会留意写过修复过程的同行，能复现就把环境和结果告诉他。在小红书，我想找一个用过这款产品的人，问问他一个月过去了，手机里还留着它吗？</p>
              <p>这里有两件事要分清。<Link href="#multi-platform-strategy">账号目标</Link>能影响任务排序，智能体按平台规则和可用额度执行。至于谁值得信任、哪件事可以一起做，我得自己看过前因后果，自己拿主意。</p>
              <p>过一周再看。假如新认识了十个人，可谁也没跟我说上第二回话，我会先翻一翻自己的回复。是我只顾着打招呼，还是有人认真回答了我，我却再也没回去？下一周改哪条策略，就从这里找。</p>
              <h3 id="creator-outcomes">2.5 从一条评论到一次询价</h3>
              <p>假如你拍美食，想接本地餐饮店的单。有人问“新相机买哪款”，也有人问“菜单下周要印，店里的咖啡怎么拍都黑乎乎的”。你会先回哪条？第二位把用途、期限和难处都说了。你手头恰好有一组照片，能帮他判断问题出在哪儿。</p>
              <p>让他试试把杯子挪到窗边，在背光那侧立一张白纸。他想看差别，你再把自己拍的两张对比图发给他。就算他最后决定自己拍，旁边有同样麻烦的店主也看得见你的手艺。主页上留一组菜单样片，写清在哪座城市接活儿。这就是在互动中推广自己。</p>
              <p>真到了谈生意的时候，你得自己上场。对方问“整套怎么收费”，你得问清菜品数量、照片用途和交付时间，才能报价。对方只想学拍照，答了问题就好。别把每个点过赞的人都当成潜在客户去发私信。</p>
              <p>还有一笔钱可能来自平台。先看该平台有没有向你的账号开放创作者收益计划，核对参与资格、原创要求和统计周期。符合条件，再按规则参加，用自己的素材演示布光过程。作品有没有计入，去创作者后台看明细。别公开店主的私信，也别把客户委托拍摄的照片当成可以随意发布的素材。</p>
            </ChapterSection>

            <ChapterSection id="quality" number={3} title="判断互动的质量">
              <p className={styles.lead}>次数能说明接触机会。深度、对象、内容与持续性，用来看这次交流留下了什么。</p>
              <p>第四张图把同一句话写了两遍：每一次互动、每一个维度的数据，都该用心管理；好的互动关系看真实程度。五个维度是自己复盘的线索。</p>
              <div className={styles.dimensionGrid}>
                {dimensions.map((item) => (
                  <div key={item.number} className={styles.dimension}>
                    <span>{item.number}</span>
                    <h3>{item.title}</h3>
                    <strong>{item.question}</strong>
                    <p>{item.detail}</p>
                  </div>
                ))}
              </div>
              <h3 id="sources">3.1 整理信息来源</h3>
              <p>关注列表可以分成两栏：左边清理长期不更新、只发广告、重复搬运或从不回应的来源，右边留下能双向交流的同频伙伴。整理关注是为了决定把时间花在谁身上。</p>
              <div className={styles.splitGrid}>
                <div>
                  <h3>可以清掉的来源</h3>
                  <ul>
                    {clearSources.map((item) => (
                      <li key={item.title}><strong>{item.title}</strong><span>{item.detail}</span></li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3>值得留下的关系</h3>
                  <ul>
                    {keepSources.map((item) => (
                      <li key={item.title}><strong>{item.title}</strong><span>{item.detail}</span></li>
                    ))}
                  </ul>
                </div>
              </div>
              <h3 id="frequency">3.2 次数与持续性</h3>
              <p>翻开这一周的记录，把头一回打交道的人和又见面的老朋友分开看。天天跟同一拨人聊得火热，可以往圈外走一走。每天认识一大堆人，却老把别人晾在半句话上，就先把欠的回复补上。</p>
              <h3 id="depth">3.3 深度与对象</h3>
              <p>和熟悉的人建立信任，也和经验不同的人交换看法。深度来自具体经历、充分的上下文，以及允许对方提出不同意见的空间。同频不等于结论相同，它指的是双方都还能把话说完。</p>
              <h3 id="value">3.4 内容价值</h3>
              <p>问自己：这次交流是否让问题、对方或自己变得更清楚？一条可靠的事实、一个有用的方法、一句诚实的提醒，都可能比大量礼貌回应更有价值。</p>
              <p className={styles.smallNote}>五个维度和两份名单都是个人复盘线索，不用来给别人打分，也不衡量人的价值。</p>
            </ChapterSection>

            <ChapterSection id="boundaries" number={4} title="边界与局限">
              <h3 id="choice">4.1 自愿与退出</h3>
              <p>互动需要自愿、尊重和时间边界。独处、拒绝无效交流、暂停高消耗关系，都是合理的选择。面对冒犯或骚扰，结束接触优先于「继续互动」。</p>
              <h3 id="limit-reading">4.2 怎么理解逼近极限</h3>
              <p>逼近极限以还能退出为前提。比上次多听完一段话、多问一个问题、多参加一次有时间上限的合作，都算逼近。生病、照护、睡眠不足，或者对方已经表示不想继续，停下来就是这次练习的完成。</p>
              <p>不怕冲突指的是把分歧留在事实和条件上。对方开始侮辱、骚扰、威胁，或者你因为身份、工作、年龄处在说不的代价很高的位置，退出是这套方法的一部分。</p>
              <h3 id="scope">4.3 方法的适用范围</h3>
              <p>互动机会受到工作、照护责任、健康和资源条件影响。评论、点赞、关注和发帖不能衡量人的价值或关系质量。</p>
              <p>持续练习那张图里的 1000 条评论、2000 个点赞、200 个关注和 200 条发帖是画面设定，不作为每日目标。用 X 大互动智能体时，一个账号一天大约能做多少、各项上限和冷却怎么定，以<Link href="#daily-volume">实践篇「频率与设置」</Link>为准；X 页面提示限制时停下等待，不为凑数调高上限或缩短冷却。</p>
              <p>这套方法适合自我观察与小范围实践。目前没有足以证明它具有普遍因果效果的研究数据。睡好、喝够、多互动之间也不存在可照搬的医学顺序。</p>
            </ChapterSection>

            <BookPart id="practice" />
            <ChapterGroup id="practice-start" heading="入门与运行" />
            <PracticeChapters />
            <ChapterGroup id="production" heading="内容生产线" />
            <ProductionChapters />
            <ChapterSection id="grokbot" number={20} title="Grokbot 秘籍" summary="按关注类或发帖类选用指令，复制整段交给 Grokbot；确认前不代发。">
              <GrokbotPlaybook botCodeSections={botCodeSections} />
            </ChapterSection>
            <BookPart id="review" />
            <ReviewChapters />
            <ChapterSection id="growth-review" number={22} note="2026-12-15 阶段记录" title="万粉后的停滞与再出发">
              <h3>22.1 自动运行之后，增长没有继续</h3>
              <p>按我的阶段回顾，粉丝达到约 10500 后，账号运营基本交给智能体插件与 Grokbot。随后近一个月没有增长，反而回落约 200，来到约 10300。发帖内容的缺口仍然明显，互动运行不够稳定，反馈与迭代的速度也降了下来。</p>
              <p>这些是运营者在 2026 年 12 月 15 日提供的回顾，尚无完整的逐日粉丝曲线佐证。当天核对矿工阿三 <a href="https://x.com/tarsixseveneig1" target="_blank" rel="noopener noreferrer">@tarsixseveneig1 的公开主页</a>，页面显示 10.3K Followers，与约 10300 的量级相符；缩写读数不能证明精确人数，也不能单独验证历史峰值和净流失。</p>
              <h3>22.2 最近发帖的可见样本</h3>
              <p>以下为 2026 年 12 月 15 日访问主页时，除置顶外加载出的四条近期帖文。发布时间采用当时页面的相对时间，数字来自帖子可访问性标签；浏览量会继续变化。这组样本只有数小时观察期，不代表近一个月的平均表现。</p>
              <div className={styles.archiveTableWrap}>
                <table className={styles.archiveTable}>
                  <caption>表 22-1 · 近期非置顶发帖的公开读数</caption>
                  <thead><tr><th>主题与原帖</th><th>发布距采集</th><th>浏览</th><th>回复</th><th>点赞</th><th>转发</th></tr></thead>
                  <tbody>{[
                    ['2132752498188595564', '制造业与招工', '约 1 小时', 21, 2, 0, 0],
                    ['2132735007794065791', '工商联人事', '约 2 小时', 20, 0, 0, 0],
                    ['2132721309113262434', '居民增收', '约 3 小时', 46, 2, 1, 0],
                    ['2132689872960049307', '伊春单元门结霜', '约 5 小时', 26, 0, 0, 0],
                  ].map(([id, topic, age, views, replies, likes, reposts]) => (
                    <tr key={id}><td><a href={`https://x.com/tarsixseveneig1/status/${id}`} target="_blank" rel="noopener noreferrer">{topic} ↗</a></td><td>{age}</td><td>{views}</td><td>{replies}</td><td>{likes}</td><td>{reposts}</td></tr>
                  ))}</tbody>
                </table>
              </div>
              <p>这四条帖文在采集时只有数十次浏览，提醒我继续检查原创内容能否让读者停留。它们不能证明账号被限流，也不能证明自动化造成了掉粉。要比较改进效果，需要为同类原创帖固定 24 小时和 7 日观察窗，分别记录浏览、回复、主页访问和新增关注；读不到的字段保持缺失。</p>
              <h3>22.3 两个账号的 5M，是阶段成果，也是新的问题</h3>
              <p>同期，矿工阿三（@tarsixseveneig1）与矿长阿富（@TuaranX，现用站内名「阿富算小账」）两个智能体运营账号，各自在一个月内突破 5M 浏览量。按我的补充观察，这些流量大多来自评论，原创帖的浏览量仍有明显缺口。这是评论参与获得曝光的阶段成果，尚不能据此声称原创内容已经形成稳定吸引力，或粉丝与收益会持续增长。具体起止日期、Analytics 统计口径和评论流量占比仍待补充；账号、量级及主要流量来源由运营者确认，5M 尚未独立核实。</p>
              <p>现阶段的判断是：自动化已经能承担大量执行工作，但原创内容的吸引力、互动稳定性和自反馈、自迭代的稳定性仍需验证。曝光、粉丝净增长与商业转化应分别观察；一种指标突破，不能代替另外两种指标。</p>
              <h3>22.4 深蹲为了起跳，修正要落到记录上</h3>
              <p>“深蹲还是为了起跳”是我继续投入的态度，不是对下一轮增长的保证。停滞和回落也要留在记录里：持续互动提供接触机会，能否形成长期关注，还取决于内容质量、可靠执行和根据结果作出的修正。</p>
              <ul>
                <li><strong>原创内容：</strong>每周检查原创帖数量、固定观察窗内的浏览与有效回应；将原创、回复、转发分开，先改善一个内容主题或表达变量。</li>
                <li><strong>运行稳定性：</strong>记录计划运行窗口、实际完成动作、异常中断和恢复时间。动作总数不能掩盖长时间停摆，也不能靠提高频率弥补故障。</li>
                <li><strong>反馈稳定性：</strong>检查粉丝快照覆盖天数、评论回看覆盖率和数据延迟。此次核查时站内粉丝快照表仍无记录，不能倒推出历史增长曲线。</li>
                <li><strong>迭代稳定性：</strong>每次只改一个变量，留存版本、假设、样本量与观察期限。两周基线和 A/B 分组只是起点；自动周复盘与确认发布新策略的完整流程仍未完成。</li>
              </ul>
              <p>后续每周保留一次相同口径的复盘：先说明数据是否齐，再比较内容与执行结果，最后决定继续观察、保留改动或撤回。具体查看入口见<Link href="#outcome-loop">复盘篇：效果与自迭代</Link>。等 Analytics 记录齐备，再补充两个账号的统计窗口、评论与原创帖浏览占比，以及曝光之后的关注变化。</p>
            </ChapterSection>

            <ChapterSection id="executor-review" number={23} note="2026-12-22 阶段记录" title="发文章交给浏览器，互动留在插件">
              <h3 id="executor-why">23.1 插件发文为什么不稳</h3>
              <p>大互动智能体最早以浏览器插件的形态做互动：评论、点赞、关注、签到，每个动作短，页面结构相对固定，按站点切换适配层就能覆盖。我曾想顺着这条路，把发文章也交给插件。实际跑下来，各平台的发文流程差异太大：编辑器结构、图片上传、排版格式、发布前的确认步骤都不一样，后台界面一改，插件里按页面结构写好的步骤就会失效，发出来的效果并不好。</p>
              <p>后来改用另一种方式：定时任务按时唤起智能体，由它在 ego lite 窗口里像人一样看着页面操作浏览器，完成登录态下的编辑和发布（流程见<Link href="#distribution-skill">15.1 东尼分发 Skill</Link>）。按我目前的观察，这条路线发文基本稳定。这是运营者的阶段判断，两条路线还没有按同一口径统计成功率。</p>
              <h3 id="executor-split">23.2 两种执行者的分工</h3>
              <p>这样一来，形态上出现了不一致：大互动智能体靠插件运行，发文章却靠浏览器智能体。我的判断是执行层不必硬归一。两类任务的约束不同，插件发文效果差、浏览器智能体做高频互动又没法分发给别人，强行合并只会让两边都变差。</p>
              <div className={styles.archiveTableWrap}>
                <table className={styles.archiveTable}>
                  <caption>表 23-1 · 两种执行者各管什么</caption>
                  <thead><tr><th>维度</th><th>大互动插件</th><th>ego lite + 定时任务</th></tr></thead>
                  <tbody>{[
                    ['适合的任务', '高频、动作短的页面内互动：回复、点赞、关注、签到、短帖', '低频、步骤长的跨平台发布：长文、配图、排版、各家后台'],
                    ['平台差异', '能收进按站点切换的适配层', '差异大，界面常变，写死的步骤容易失效'],
                    ['应对界面变化', '发新版本修页面识别', '智能体看着页面当场调整'],
                    ['运行在哪里', '用户自己的浏览器，从插件安装页分发', '站长的电脑，依赖 ego lite 登录态与本机定时任务'],
                    ['失败的代价', '单次互动失败影响小，按排班重试', '一篇文章发坏就是公开事故，需要人工复核'],
                  ].map(([dimension, plugin, browser]) => (
                    <tr key={dimension}><td>{dimension}</td><td>{plugin}</td><td>{browser}</td></tr>
                  ))}</tbody>
                </table>
              </div>
              <p>新任务按一条规则分派：动作短而稳定、需要在别人的浏览器里运行的，放进插件；步骤长、平台差异大、只在站长环境里运行的，交给 ego lite 上的浏览器智能体。插件现有的发文类任务（掘金写文章、小红书发布笔记）仍按<Link href="#task-create">第八章「创作」</Link>的现行规则说明；保留、降级还是下线，等两条路线有同口径回执后再定。</p>
              <h3 id="executor-unify">23.3 归一到哪一层</h3>
              <p>插件智能体本身的运营迭代，目前也由 T3 调度智能体操作 ego lite 完成：按<Link href="#agent-principles">原则与优先级</Link>巡检、收集问题，再迭代插件。所以运营层已经是同一套，分成两种形态的只有执行层。读本此前把「大互动智能体」等同于插件，现在改用更完整的定义：大互动智能体由原则、台账和执行者组成，插件和浏览器智能体都是执行者。</p>
              <ul>
                <li><strong>统一定义：</strong>对外仍叫大互动智能体；按任务类型说明由哪种执行者完成，不再把插件当作智能体的全部。</li>
                <li><strong>统一回执：</strong>插件走社区回执，发文走分发任务台的回报。两边都应落到同一组字段：平台、任务、结果、证据链接、失败原因，才能放进<Link href="#loop-ledger">18.1 台账与回执</Link>一起看。</li>
                <li><strong>统一复盘分类：</strong><Link href="#loop-retro">18.3</Link> 的复盘分类目前以插件执行为主；编辑器改版、图片未上传、格式丢失这类发文失败应进入同一套分类，与互动失败分开计数。</li>
                <li><strong>执行代码不合并：</strong>不把发文流程移回插件，也不把插件的互动任务搬到 ego lite。</li>
              </ul>
              <h3 id="executor-boundary">23.4 边界与待验证</h3>
              <p>ego lite 路线依赖站长的电脑在线、Profile 保持登录、定时任务按时触发，适合作为站长自己的运营管线，不作为读者可安装的能力介绍；读者能直接使用的仍是插件和公开的分发 Skill。「插件发文不稳、ego lite 发文稳定」目前来自运营观察，后续需要用同一回执口径记录两条路线的发布次数、成功次数和人工返工次数，数据齐备后再修订这条分工。</p>
            </ChapterSection>

            <BookPart id="appendices" />
            <AppendixChapters />
            <ChapterSection id="archive" appendix="D" title="X 原帖归档">
              <p className={styles.lead}>@{archive.account} 的原帖归档共 {archive.posts.length} 条，时间从 2026-07-05 23:40 到 2026-11-05 14:24（Asia/Shanghai）。每条保留原帖链接、采集文字和配图。{archiveImageCount} 张配图使用本站文件。{archivePostsWithoutImages} 条原帖没有配图，这些帖子本身不带图片。</p>
              <p>第一次收录从主页检查 319 条帖子，留下 15 条，最早到 2026-10-24。第二次按「大互动」「大互动理论」「关注突破」「破鼎」检索，命中 32 个不重复帖子，留下 30 条，最早到 2026-10-02。这次补上「互关」「交朋友」「交友」「互相关注」「浇友」，以及关注里程碑（N000关注、即将N、破鼎、破粉），再加入 45 条。核对日期为 {archive.checked}，记下这次扩展关键词检索的唯一 ID 数量。主页扫描另行检查过 319 条。</p>
              <p>正文不含这些词的帖子不会出现在这几次检索结果里。这组关键词再往 2026-07-05 之前翻页，结果已经为空。该账号仍可能有尚未收录的帖子。「待复核」表示主题关联较弱。标有「文字可能截断」的条目，以 X 原帖为准。</p>
              <div className={styles.archiveTableWrap}>
                <table className={styles.archiveTable}>
                  <thead><tr><th scope="col">日期与原帖</th><th scope="col">主题 / 核对</th><th scope="col">采集文字</th><th scope="col">配图</th></tr></thead>
                  <tbody>{archive.posts.map((post) => (
                    <tr key={post.id}>
                      <td><time dateTime={post.createdAt}>{archiveShanghaiDate(post.createdAt)}</time><a href={post.url} target="_blank" rel="noopener noreferrer">查看原帖 ↗</a></td>
                      <td><strong>{post.topic}</strong><span>{post.reviewStatus}</span>{post.textMayBeTruncated && <span>文字可能截断</span>}</td>
                      <td className={styles.archiveText}>{post.text}</td>
                      <td><ArchivePostImages images={post.images} /></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </ChapterSection>
          </article>
        </div>

        <footer className={styles.footer}>
          <span>大互动理论 · TUARAN · {published.slice(0, 4)} 年 10 月</span>
          <div className={styles.footerActions}>
            <a href="#foreword">返回序言 ↑</a>
            <SharePageButton title={bookTitle} text={description} url={shareUrl} exactUrl shorten={false} size="md" idleLabel="分享本书" />
          </div>
        </footer>
    </XPage>
  )
}
