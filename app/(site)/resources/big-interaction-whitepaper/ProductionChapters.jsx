import Link from 'next/link'

import { HARNESS_VERSION } from '../../../../lib/distribution/harness'
import styles from './whitepaper.module.css'

const stages = [
  { number: '01', title: '生成', detail: '来源、翻译、编辑与首发' },
  { number: '02', title: '分发', detail: '东尼分发 Skill 与自动分发任务台' },
  { number: '03', title: '运营', detail: '插件排班、日历与圆桌' },
  { number: '04', title: '消费', detail: '阅读、评论、燃币与 PV' },
  { number: '05', title: '闭环', detail: '台账、回执与执行者复盘' },
  { number: '06', title: '迭代', detail: '版本、手册与实验窗口' },
]

const longPlatforms = '掘金、知乎、X、公众号、抖音文章、微博、CSDN、小红书、今日头条、51CTO、思否'
const shortPlatforms = '掘金、X、知乎、微博、今日头条'

// 2026-12-18 14:44（Asia/Shanghai）从线上 D1 分发任务台查询的快照。
// 台账会随任务实时变化；页面同时给出查询时间，实时数以站长后台为准。
const harnessRows = [
  ['Cursor · composer-2.5', 81, 44, 27, 10, 47, '11-30 至 12-03'],
  ['译文和分发助手 / 调度电脑浏览器 · Grok Bot', 47, 14, 32, 1, 33, '12-05 至 12-10'],
  ['Cursor · composer-2.5-fast', 17, 12, 3, 2, 2, '11-29 至 12-04'],
  ['T3 · DeepSeek V4.1 Flash', 17, 17, 0, 0, 0, '12-17 至 12-18'],
  ['T3 · GPT6.3Astra M', 14, 14, 0, 0, 4, '12-15 至 12-16'],
  ['Grok Bot · grok-bot-default', 9, 7, 2, 0, 2, '12-11 至 12-17'],
  ['WorkBuddy · Tencent Hunyuan Hy', 8, 8, 0, 0, 1, '11-30'],
  ['T3 · Cursor Composer', 2, 2, 0, 0, 0, '12-18'],
  ['Codex · gpt-6-astra', 1, 1, 0, 0, 0, '12-15'],
]

const retroCategories = [
  ['工具调用或脚本出错（tooling）', 26],
  ['选择器失效或页面改版（selector_stale）', 23],
  ['其他（other）', 18],
  ['图片未转存、裂图或占位未清（image_not_uploaded）', 8],
  ['回报了编辑器或草稿链接（non_final_url）', 7],
  ['误读任务 JSON 或规则（misread_task_json）', 5],
  ['登录态或交接站长（login_handoff）', 5],
]

const harnessVersions = [
  ['1.15.0', '四种内容形态共用平台清单；电子书和开源项目先占位'],
  ['1.16.0', '主执行路径改为调度电脑浏览器，Grok Bot 调度后由译文和分发助手执行'],
  ['1.17.0', '跳过不算失败；领取超时自动退回待领取或按已报结果收尾'],
  ['1.18.0', '领取 token 有效期延长至 72 小时'],
  ['1.19.0', '平台收稿即算分发成功，审核中或未通过不重投'],
  ['1.20.0', 'X Articles 作者介绍移到文末'],
  ['1.21.0', 'Grok Bot 台账模型统一记 grok-bot-default'],
  ['1.22.0', '新增抖音文章；公众号、抖音文章排在 X 之后'],
  ['1.22.1', '抖音文章作者介绍改放文末，参考 X 平台顺序'],
]

export default function ProductionChapters() {
  return (
    <>
      <section id="content-generation" className={styles.section}>
        <p className={styles.sectionIndex}>CHAPTER 14 / 第十四章</p>
        <h2>内容生成</h2>
        <p className={styles.lead}>一条内容通常从外部信号进入站点，经过翻译、编辑、校对和首发，再交给分发。来源、改动和首发位置需要留在正文与台账里。</p>
        <div className={styles.contentFlow} aria-label="内容生产线六个环节">
          {stages.map((item) => (
            <div key={item.number}>
              <b>{item.number}</b>
              <strong>{item.title}</strong>
              <span>{item.detail}</span>
            </div>
          ))}
        </div>
        <h3 id="generation-sources">14.1 选题与来源</h3>
        <p>站点内容库按公司、专题、人物组织研究材料，智能体热门文章、行业动态和待补题目构成日常选题来源。外部信息需要保留原文链接、作者、日期和发布刊物；正文只引用能核对的事实，缺少出处的转述不进入正式内容。调研、转译与内容稿写入 <code>research/</code> 前先认领路径，同一天同一原文 URL 只保留一篇。</p>
        <h3 id="generation-translate">14.2 转译与首发</h3>
        <p>外文稿翻译按固定顺序执行：先用精翻工具去掉英文腔，再用中文润色工具调整语气，最后按流畅转译风格收尾并运行 <code>npm run research:style-audit</code>。中文稿只需要去 AI 味时直接使用中文润色工具。每日自动翻译流程不经过人工这两步。</p>
        <p>稿件通过站长后台写入线上 <code>article_posts</code>，同步生成 <code>content_index</code> 记录；正文图片上传到公开 R2。分发前的统一格式由分发任务预处理完成：文首放三行作者介绍与单独一行的首发短链，正文保留标题、图片、代码块和引用，文末「来源」只留一条外部原文出处。X Articles 与小红书长文使用各自的粘贴包，作者介绍位置和正文结构按对应平台手册处理。</p>
        <h3 id="generation-grokbot">14.3 Grokbot 与观察槽</h3>
        <p>Grokbot 负责定时采集公开动态、整理观察要点并生成中文转述草稿。关注类按信号筛出更可能回关、愿意交朋友的账号清单，发帖类包含马斯克动态观察等实验槽；批量取关实验保留归档。Grokbot 只交清单与草稿，确认前不代发，发布动作由自动分发任务台接手。用法与指令组合见 <Link href="/grokbot">Grokbot 秘籍</Link>。</p>
        <p>当前迭代里，Grokbot 在前一晚约 21:00 准备次日两篇智能体热门文章的中文转译，检查通过后合入；夜里留给审批公开。合入不等于公开发布，次日的定时分发只处理当天已经公开的稿件。</p>
        <p className={styles.smallNote}>Grokbot 的公开动态采集与草稿整理使用外部平台能力；站点运行时不调用大模型。观察槽的结论需要回到原文核对，数字和引文以原帖为准。</p>
      </section>

      <section id="content-distribution" className={styles.section}>
        <p className={styles.sectionIndex}>CHAPTER 15 / 第十五章</p>
        <h2>内容分发</h2>
        <p className={styles.lead}>分发把站内首发内容送到多个内容平台，并把每个平台的成稿结果记回同一本台账。站内首发、平台发布与平台审核状态分开记录。</p>
        <h3 id="distribution-skill">15.1 东尼分发 Skill</h3>
        <p>东尼分发 Skill 的技术 id 是 <code>2aran-distributor</code>，当前 harness 版本为 <strong>{HARNESS_VERSION}</strong>。规则正本在 <code>lib/distribution/harness.js</code>，平台手册在 <code>lib/distribution/playbooks.js</code>，对外生成的 Skill 由 <code>lib/distribution/skill.js</code> 统一产出；harness 升版本后运行 <code>npm run distributor:skill</code> 重新生成。公开介绍与下载在 <a href="https://2aran.com/skill-center/2aran-distributor" target="_blank" rel="noopener noreferrer">东尼分发 Skill 页 ↗</a>，安装说明在 <a href="https://2aran.com/tools/aran-distributor" target="_blank" rel="noopener noreferrer">工具页 ↗</a>。</p>
        <div className={styles.splitGrid}>
          <div>
            <h3>站长任务台模式</h3>
            <p>在调度电脑上使用已有浏览器，按任务给出的地址与一次性 token 领取；译文和分发助手按平台手册填表、核对成稿并逐平台回报。登录失效、验证码或扫码交给站长本人处理，全部平台处理完后关闭本次浏览器会话。</p>
          </div>
          <div>
            <h3>自备账号模式</h3>
            <p>使用 ego lite 的独立 Profile，Agent 按平台手册在访客自己的账号里登录并发布。正文从站内原文 URL 读取，默认链回原文；权利声明、翻译授权和转载许可在勾选前向任务创建者确认。</p>
          </div>
        </div>
        <h3 id="distribution-console">15.2 自动分发任务台</h3>
        <p>站长后台的自动分发任务台（需站长鉴权）按 <code>contentKey</code> 建任务，页面分为任务台、核验与补发、Agent执行反馈、新建分发、环境与手册。任务记录标题、站内 URL、摘要、标签、正文或观点帖内容、平台列表、内容形态与 harness 版本；创建时完成各平台正文预处理，并签发一次性领取 token，有效期 72 小时。</p>
        <p>调用者字段区分站长手动、T3 定时和 Grokbot 定时；待处理任务按是否由定时任务接手分为「待处理」与「排队中」。领取后按平台逐条回报，收尾前提交执行复盘；打开任务台时会自动清理领取超时和过期的观点帖任务。历史统计按内容键归并同一篇内容的多次执行，按平台收稿记录计算发布进度。</p>
        <h3 id="distribution-rules">15.3 回报、重试与复盘</h3>
        <ul>
          <li><strong>执行者字段：</strong>每条回报必填智能体客户端与模型；Grok Bot 的模型统一记 <code>grok-bot-default</code>，其他客户端无法确认时填 <code>unknown</code>，不得编造。</li>
          <li><strong>成稿链：</strong>报 <code>published</code> 或 <code>reviewing</code> 必须带公开成稿链接或平台收稿回执链接；编辑器、草稿箱、写作入口和创作者后台首页会被接口拒绝。平台收稿即算发布成功，审核中或审核未通过只写进备注，不重复投稿。</li>
          <li><strong>重试：</strong>未成功的平台至少回报两次（首次加一次完整重试）才能收尾；<code>draft</code> 不计成功。失败或草稿不自动续跑，下一轮按补发计划或新任务处理。</li>
          <li><strong>跳过：</strong><code>skipped</code> 只用于本轮不执行的平台，必须在备注写明原因；跳过不算失败，不进入完成率分母，全部跳过记为已取消。</li>
          <li><strong>复盘：</strong>全部平台回报后提交执行情况、问题分类与归因（自身、手册、平台、环境）以及给自己、手册和 harness 的改进建议；有重试、未成功平台或接口拒绝时，复盘不能报「无问题」。复盘之后若补报平台，需要重新提交复盘再收尾。</li>
        </ul>
        <h3 id="distribution-platforms">15.4 平台与内容形态</h3>
        <p>内容形态分为观点帖、文章、电子书和开源项目四类。观点帖走短内容模式，文章走长文手册；电子书和开源项目已在平台清单占位，目前没有可执行手册，不能建任务。后台平台清单按已有手册推导可勾选项。</p>
        <div className={styles.archiveTableWrap}>
          <table className={styles.archiveTable}>
            <caption>表 15-1 · 当前有手册的分发平台</caption>
            <thead><tr><th scope="col">内容形态</th><th scope="col">已支持平台</th><th scope="col">说明</th></tr></thead>
            <tbody>
              <tr><td><strong>文章</strong></td><td>{longPlatforms}</td><td>长文手册；单次任务平台数不超过 4 个，平台多时拆批。</td></tr>
              <tr><td><strong>观点帖</strong></td><td>{shortPlatforms}</td><td>按平台短内容编辑器提交，使用任务里的平台变体与图片配置。</td></tr>
              <tr><td><strong>电子书</strong></td><td>暂无</td><td>平台清单占位，没有手册；任务中出现按「手册未写」跳过。</td></tr>
              <tr><td><strong>开源项目</strong></td><td>暂无</td><td>平台清单占位，没有手册；任务中出现按「手册未写」跳过。</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="content-operations" className={styles.section}>
        <p className={styles.sectionIndex}>CHAPTER 16 / 第十六章</p>
        <h2>内容运营</h2>
        <p className={styles.lead}>运营处理账号日更、互动与关系维护。动作数量和互动结果分开记录，日历与圆桌把每天的回执和对手整理成可回看的记录。</p>
        <h3 id="operations-agents">16.1 大互动智能体</h3>
        <p>大互动智能体是浏览器扩展，按当前标签页站点切换平台。X 侧提供评论、点赞、关注、发帖、社群和清理等十九项任务，按账号共用一个执行页签串行排班；掘金侧提供签到补签、发布沸点和写文章，默认自动排班强度低于 X；小红书侧提供评论推荐页、发布笔记与调整笔记可见，沿用统一社区邀请码与模型；CSDN 侧提供群发粉丝私信，走官方私信通道，每周次数由平台决定，发送成功后自动暂停。掘金、小红书与 CSDN 同样使用排班式任务卡：主界面保持 AI 对话，后台每个平台只复用一个执行页签，按到期顺序一次只跑一个任务。签到、沸点与草稿带每日上限，补签通过页面点击和弹窗确认；小红书调整笔记可见在笔记管理页通过 Chrome debugger 发送权限下拉框点击事件，单次点击后解除附加。</p>
        <p>扩展通过社区回执接口把当日报告和动作结果写入站点，工作台按平台展示账号日报、插件现场与任务回执。X、掘金、小红书、CSDN 四个平台的面板共用头部、整框状态边和底部三个菜单：对话、看板、我的。看板把排班与数据放在一起，只记录动作数量与同步状态；频率、冷却、恢复等策略规则写在大互动理论与平台手册，不放数据面板。数据只统计插件确认成功的操作，未采集不写成 0。插件 v5 起主界面为对话，Harness v3 以只读工具读取排班、今日数据、报警和调度记录；暂停全部、开始全部和写入记忆需要确认卡片。插件获取与规则入口见<Link href="/extension">大互动智能体插件</Link>，各平台的任务清单、运行界面与效果预期分节写在第二篇实践篇「各平台任务规则」。</p>
        <p>插件是大互动智能体的执行者之一，负责高频、动作短的页面内互动；跨平台发长文由 ego lite 上的浏览器智能体执行，两者共用原则、台账与复盘。分工原因见<Link href="#executor-review">第二十二章</Link>。</p>
        <h3 id="operations-calendar">16.2 日历与圆桌</h3>
        <p>智能体页先选平台，再在插件现场看账号状态和实时回执。插件日历按账号和日期展示近 14 天确认回执与单日动作；每日互动前十按双向公开互动（回复、提及、引用，不含私信，排除本人）入库，记录每个账号每天的对手数、事件数和前十席位。圆桌读取这些收录记录，按日榜、周榜（周一至周日）和月榜（自然月）展示最多十位在席伙伴、累计次数、上榜天数和历史席位名单。圆桌已放在智能体页的日历区域下方；独立地址 <Link href="/roundtable">/roundtable</Link> 与旧日历地址 <code>/calendar</code> 继续指向同一份记录。</p>
        <p>未收录的日期不能当作零互动，不足十位时保留空席。席位排序来自已收录的每日互动前十，不包含未收录的互动，也不代表完整历史。</p>
        <h3 id="operations-rhythm">16.3 频率与恢复</h3>
        <p>平台频率以账号此刻能正常使用为准。X 评论遇到疑似自动化限制按 1、2、4、8 小时递进冷却，关注和回关速度限制进入 30 分钟共享冷却，点赞分别等待 1、2、6 小时并在之后每次等待 24 小时；验证码、手机号验证和账号异常交给站长按页面提示处理。倒计时只是本地调度参数，不代表平台认可的安全阈值，规则与上限以<a href="#frequency">实践篇频率与设置</a>为准。</p>
      </section>

      <section id="content-consumption" className={styles.section}>
        <p className={styles.sectionIndex}>CHAPTER 17 / 第十七章</p>
        <h2>内容消费</h2>
        <p className={styles.lead}>内容被读到以后，评论、燃币、PV、收藏和分享才把阅读变成可观察的反馈。每种信号记录各自的来源与口径，不互相替代。</p>
        <h3 id="consumption-entry">17.1 阅读入口</h3>
        <p>公开内容通过首页、文章列表、资源书架、专题页、订阅和短链进入。文章、调研、资源与互动专题共用内容注册表与 <code>contentKey</code>；评论的 <code>articleKey</code>、燃币的 <code>resourceKey</code> 和分发任务的 <code>contentKey</code> 使用同一套约定，同一篇内容在各个入口指向同一条索引记录。长文页保留作者介绍、首发短链和来源，站内原创与外部转译在正文中区分。</p>
        <h3 id="consumption-feedback">17.2 评论、燃币与 PV</h3>
        <p>内容页挂载统一的互动组件：PV 计数记录页面访问，评论区记录讨论，燃币解锁记录权益消耗，分享与收藏记录传播动作。这些计数分别入库、分别展示；访问量说明页面被打开，评论和有效回应说明有人停下来参与，燃币初始发放则主要由游客领取，不能当作付费意愿。年度记录里，游客燃币账户和解锁次数远高于正式账号与现金订单，这三类数字需要分开看。</p>
        <h3 id="consumption-conversion">17.3 从阅读到订阅</h3>
        <p>站内转化看订单记录：会员、付费解锁、电子书与签名书各自有订单和结算状态；经营中心把内容消费、订单漏斗和来源归因分开呈现。X 互动带来的主页访问与站内访问可以统计，回归到某一条内容或某一笔订单的因果链还没有打通；当下的做法是保留每段来源和观察窗口，不把互动增长直接换算成商业转化。具体复盘口径见<a href="#outcome-loop">效果与自迭代</a>。</p>
      </section>

      <section id="content-loop" className={styles.section}>
        <p className={styles.sectionIndex}>CHAPTER 18 / 第十八章</p>
        <h2>闭环</h2>
        <p className={styles.lead}>闭环要求每条动作都有可核对的记录：分发台账记平台结果，插件回执记账号动作，内容索引记读者去向，复盘把异常转回手册和版本。</p>
        <h3 id="loop-ledger">18.1 台账与回执</h3>
        <p>分发台账由任务表、平台结果表、复盘表和拒绝事件表组成。任务表保存内容与平台清单，结果表保存逐平台状态、成稿链接、执行者和模型、回报次数，拒绝事件记录凭有效 token 但被接口 400 拒绝的请求。近期译稿补发计划按上海日期每天最多领一篇补稿，正常日更两篇按早间和下午两个时段分开发布；定时任务建单时调用者填 <code>t3_schedule</code>，执行者记为 T3。</p>
        <p>智能体侧的回执按账号和自然日保存，插件心跳、任务完成、报警和动作明细分别记录。站点索引把文章、调研、工具与资源统一挂到 <code>contentKey</code>，评论、燃币和 PV 都按这个键回查。三套记录各自有独立时间戳，核对时先确认日期与账号，再比较数字。</p>
        <h3 id="loop-harness">18.2 各 harness 执行状况</h3>
        <p>自动分发任务台按逐平台回报统计执行者表现。下表是 2026-12-18 14:44（上海时间）查询到的台账快照，跳过记录不计，早期未填执行者的 35 条结果和 1 条跳过记录不在表内；任务会继续增减，实时数查看站长后台的自动分发任务台。成功包含 <code>published</code> 与旧版 <code>reviewing</code>。</p>
        <div className={styles.archiveTableWrap}>
          <table className={styles.archiveTable}>
            <caption>表 18-1 · 各执行者平台回报（查询快照）</caption>
            <thead><tr><th scope="col">执行者（智能体 · 模型）</th><th scope="col">回报</th><th scope="col">成功</th><th scope="col">失败</th><th scope="col">草稿</th><th scope="col">重试</th><th scope="col">观察时段</th></tr></thead>
            <tbody>
              {harnessRows.map((row) => (
                <tr key={row[0]}>{row.map((cell, index) => index === 0 ? <td key={index}><strong>{cell}</strong></td> : <td key={index}>{cell}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>同一时刻台账共有 95 个任务：完成 13、部分完成 29、失败 7、待处理 24、已领取 4、已取消 18；其中文章 75 个、观点帖 20 个。调用者累计为 Grokbot 定时 55、站长手动 34、T3 定时 6。平台结果共 232 条：已发布 101、旧版审核中 35、失败 77、草稿 18、跳过 1。按平台看（成功含审核中 / 回报总数）：掘金 30/37、X 21/32、CSDN 20/30、小红书 18/30、微博 14/29、今日头条 11/28、51CTO 9/27、知乎 13/19。</p>
        <p>T3 的定时分发路径从 2026-12-17 起连续回报，DeepSeek V4.1 Flash 为 17/17 成功，GPT6.3Astra M 为 14/14 成功；更早的 Cursor 与调度电脑浏览器回报中失败和重试占比较高，Grok Bot 在 12-11 至 12-17 的 9 条回报为 7 成功、2 失败。结果支持继续把 T3 定时路径作为日常主路径，同时把失败平台按手册和复盘单独收敛。</p>
        <h3 id="loop-retro">18.3 复盘如何回流</h3>
        <p>查询时台账存有 40 份执行复盘和 26 条接口拒绝事件。复盘问题按分类统计，数量最多的几类如下（同一条复盘可包含多个问题）：</p>
        <ul>
          {retroCategories.map(([label, count]) => (
            <li key={label}><strong>{label}</strong>：{count} 条。</li>
          ))}
        </ul>
        <p>这些问题按归因分流：手册或平台归因进入平台手册的「选择器失效」「已验证日期」和内容预处理；执行者自身问题进入下一次领取时的备注；harness 级规则变化提升版本号并重新生成 Skill。拒绝事件里数量最多的是收尾前的 <code>RETRY_REQUIRED</code>，对应未成功平台尚未完成自主重试；接口拒绝码、平台、执行者都记为可查询的字段。复盘和拒绝事件不直接修改正文，平台收稿状态与审核结果仍以成稿链接和平台记录为准。</p>
      </section>

      <section id="content-iteration" className={styles.section}>
        <p className={styles.sectionIndex}>CHAPTER 19 / 第十九章</p>
        <h2>迭代</h2>
        <p className={styles.lead}>迭代把本轮记录变成下一轮规则：版本号、平台手册、验证日期和实验窗口都要留下依据，下一次比较才知道变化来自哪里。</p>
        <h3 id="iteration-version">19.1 版本与手册</h3>
        <p>东尼分发的 harness 版本号记录在 <code>lib/distribution/harness.js</code>，每次改规则或平台手册都提升版本并在 <code>lib/distribution/harnessChangelog.js</code> 最前面记一条；领取任务时版本不一致，执行者先更新 Skill 再开工。最近的版本变化集中在执行路径、台账规则和平台收稿认定：</p>
        <div className={styles.archiveTableWrap}>
          <table className={styles.archiveTable}>
            <caption>表 19-1 · 东尼分发 harness 近期版本</caption>
            <thead><tr><th scope="col">版本</th><th scope="col">主要变化</th></tr></thead>
            <tbody>
              {harnessVersions.map(([version, change]) => (
                <tr key={version}><td><strong>{version}</strong></td><td>{change}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>平台手册各自维护成功标志、核对清单和实测日期。平台页面改版后先在手册记录偏差，再升级版本；没有手册的平台标为待支持，不边探索边发布。大互动智能体的版本记录、实验分组和效果回看同样按版本和账号分开保存。</p>
        <h3 id="iteration-experiment">19.2 一次只改一个变量</h3>
        <p>每轮只改一个变量，例如一个提示词约束、一个平台手册步骤或一个发布时段，并在改动前保留基线、样本量和观察期限。数据缺失时标为未采集，不按零计算；样本量不足时继续观察，不根据一两次回复调整整套策略。回看先确认数据是否齐全，再比较覆盖、成功率和样本，最后决定保留、修改或继续观察；不能把整体粉丝变化归因到单条评论或单个平台。</p>
        <h3 id="iteration-gaps">19.3 当前缺口与下一步</h3>
        <div className={styles.archiveTableWrap}>
          <table className={styles.archiveTable}>
            <caption>表 19-2 · 当前内容生产线的分工与迭代状态</caption>
            <thead><tr><th scope="col">环节</th><th scope="col">当前主路径</th><th scope="col">下一轮要核对</th></tr></thead>
            <tbody>
              <tr><td><strong>生成</strong></td><td>Grokbot 前晚约 21:00 准备次日两篇智能体热门文章转译，人工检查后合入并审批公开</td><td>转译来源、风格审计与已公开稿件是否一一对应</td></tr>
              <tr><td><strong>分发</strong></td><td>T3 定时任务每天早上 06:30 与下午 14:30 使用 DeepSeek V4.1 Flash 分发当天已公开稿件，早间另领一篇补稿</td><td>部分完成任务的失败平台收敛，复盘问题回写平台手册</td></tr>
              <tr><td><strong>运营</strong></td><td>大互动智能体在 X、掘金与小红书按排班任务执行，插件现场回执、日历与圆桌上云</td><td>运行稳定性、数据覆盖和异常恢复记录</td></tr>
              <tr><td><strong>消费</strong></td><td>文章、调研、资源、会员、燃币解锁与评论共用 contentKey</td><td>打开、评论、解锁到订单的分段口径</td></tr>
              <tr><td><strong>闭环</strong></td><td>自动分发任务台的记录、插件回执、执行复盘和拒绝事件进入同一后台</td><td>执行者字段完整率、重试原因和平台成功率变化</td></tr>
              <tr><td><strong>迭代</strong></td><td>harness 版本与平台手册随复盘升级，实验按基线、A/B 组和观察窗记录</td><td>电子书与开源项目暂无手册；部分平台成功率偏低；自动周报尚未接入</td></tr>
            </tbody>
          </table>
        </div>
        <p>当前的日常路径已经稳定在 Grokbot 生成、T3 定时分发、自动分发任务台记录执行者、智能体插件记录账号动作这一条线上。还欠的部分包括：完整平台成功率仍不均衡，早期台账缺少执行者字段，电子书和开源项目尚未接入手册，自动生成周报与确认后发布新策略的流程仍在建设中。下一轮先按复盘结果修平台手册和失败平台，保持每天两篇正常稿加一篇补稿的节奏，再用同一张表比较改进前后的成功率与重试次数。</p>
      </section>
    </>
  )
}
