import {cardFlow} from './card-flow.mjs'
// Verified deployment snapshot. Update with the bridge release, independently of live audit events.
export const mangoHarness = `
<section class="content-width" id="mango-harness" aria-labelledby="harness-heading">
  <header>
    <div>
      <h2 id="harness-heading">Harness 现状</h2>
      <p>正式环境 · 入口 summary1527 · 号码访问控制 access1524 · 回执 receipt1440 · 2026 年 12 月 30 日（北京时间）</p>
    </div>
    <a href="#mango-reuse">OpenClaw 能力复用对照表 ↑</a>
    <a href="/message-audit">查看实际消息与回执 ↗</a>
  </header>
  <div class="harness-layout">
    <figure>
      <figcaption>混合架构 · 规则快查与模型规划</figcaption>
      <h3>智能卡片编排能力（Card Orchestration）</h3>
      <p>选择路径查看消息如何分流。单卡可按需求实时改写文案。每张卡从对应条目的有效封面中随机选一款，同一条消息保持一致。</p>
      ${cardFlow()}
      <details open><summary>业务追问 · 隔离验证通过，待上线</summary>
      <p>“我想比套餐”先确认比较对象。用户补充“我是广东号码”后继续了解月费和用量。用户追问“啥啊”时，解释为什么需要月费，一次只问一个问题。<a href="#mango-dialog-check">查看正式短信与隔离回放对照</a>。</p>
      <p>普通业务答复、菜单和卡片共用知识库标题。只有相关的套餐问题才使用月费和流量等条件。换话题或清空会话后不把上一个业务问题带入新话题。</p></details>
      <details><summary>会话摘要 · 已上线</summary>
      <p>近 5 轮保留业务条件变更，更早的条件合并为摘要。用户把月用量从 50GB 更正为 35GB 后，比较套餐时只用 35GB。换话题暂停引用，明确回到套餐再继续。</p>
      <p>归属地、用量、月费、预算和芒果 TV 偏好来自用户自述。比较时使用资费库，定向流量单独核算。归属地无法证明办理资格。公开问答最多保留 6 个已核实名称，不把旧摘要当作最新证据。</p>
      <p>OpenClaw 负责意图理解，Harness 在回复通过安全检查后合并业务条件。摘要不保存完整手机号，不写入长期记忆。短期明细保留 10 分钟，会话闲置 30 分钟、清空会话或重启后重置。</p></details>
      <details><summary>上行、上下文与下发规则</summary>
      <p>回调验签、去重和排队后，独立问题不带上文，追问默认近 3 轮，最多 5 轮。DeepSeek 判断意图，条件齐全时可直接快查。天气核对目标城市和每个日期，选剧核对芒果 TV 播出和同名活动。</p>
      <p>文字受理后至少等 500 毫秒再发卡，分别记录送达。按钮回传按来源和关键词分流，打开网页不追加消息。</p></details>
    </figure>
    <aside aria-label="配置和路由示例">
      <h3>原配置 · 12 月 29 日 08:54 快照</h3>
      <dl>
        <div><dt>意图与回答</dt><dd>DeepSeek V4.1 Flash</dd></div>
        <div><dt>会话闲置失效</dt><dd>10 分钟</dd></div>
        <div><dt>公开艺人查询缓存</dt><dd>90 秒</dd></div>
        <div><dt>模型规划上限</dt><dd>12 秒</dd></div>
        <div><dt>普通联网请求上限</dt><dd>8 秒</dd></div>
        <div><dt>单次回答生成上限</dt><dd>10 秒</dd></div>
        <div><dt>路由共享预算</dt><dd>25 秒</dd></div>
      </dl>
      <p>检索结果整理和回答生成可能另有模型调用，每次调用都受剩余时间限制。近期影视检索可按剩余预算延长等待。预算不含排队和手机投递。当时 mango 禁用自主工具调用，联网由中间件控制。</p>
      <h3>哪些回复会带卡片？</h3>
      <p>问近期剧集和包场时，先查作品，再按已核实的剧名匹配可用活动。无关问题不附带推荐。</p>
      <p>35 条业务问答中有 8 条支持卡片，18 个玩法中有 17 个支持。AI 全身入镜暂用文字。下发前再次核对专属入口和素材有效期。</p>
      <a href="#mango-inventory">核对语料与接口 →</a>
      <h3>分流示例</h3>
      <p>展开查看示例路径。实际调用次数、耗时和投递结果见消息审计。</p>
      <details open><summary>我在广州，跨年去深圳，那边要带伞吗？</summary><p>识别目的地深圳 → 核对 12 月 31 日和 1 月 1 日的预报 → 根据降雨信息给出建议。追问“那元旦呢”沿用深圳，只查 1 月 1 日。</p></details>
      <details><summary>放假那几天广州天气如何？</summary><p>日期不明确，追问具体日期，避免默认查询今天。</p></details>
      <details><summary>发消息给小王，提醒他开会</summary><p>隐私检查 → 识别代传意图 → 说明消息未发出 → 个人通信智能体卡片 → 用户自行开通。</p></details>
    <details><summary>跨年</summary><p>活动发现 → 匹配跨年演唱会 → 引导语和单卡。入口是官方概念宣传片。</p></details>
      <details><summary>跨年晚会几点开始？</summary><p>时间查询 → 节目资料 → 文字回答。仅询问开播时间时无需推荐入口。</p></details>
      <details><summary>她还有什么综艺？</summary><p>上轮已明确艺人时，沿用人名和平台，重新检索其他作品。没有足够证据就说明未查到新结果。</p></details>
      <details><summary>用一句话总结一下</summary><p>改写请求 → 使用上轮回答 → 生成摘要，避免重复搜索。</p></details>
      <h3>plan1413 · 历史速度对照</h3>
      <p>同一实例按旧版、新版顺序各跑一次，含缓存影响。只测处理耗时，不下发短信，不能推算整体提速。</p>
      <details><summary>查看 7 组实测 · 旧版 → 新版</summary>
        <dl>
          <div><dt>超级芒盒索卡</dt><dd>5 → 2 毫秒</dd></div>
          <div><dt>跨年广州天气</dt><dd>245 → 181 毫秒</dd></div>
          <div><dt>晚会开始时间</dt><dd>3.91 → 4.01 秒</dd></div>
          <div><dt>星动视频彩铃</dt><dd>1 → 1 毫秒</dd></div>
          <div><dt>订单查询入口</dt><dd>1 → 1 毫秒</dd></div>
          <div><dt>天空为什么是蓝色</dt><dd>4.18 → 2.75 秒</dd></div>
          <div><dt>元旦去广州带伞吗</dt><dd>1 毫秒 → 1.86 秒</dd></div>
        </dl>
        <p>最后一项命中天气缓存，旧版只报预报，新版增加带伞建议。上线后另测广州出发去深圳，一次规划达到 12 秒上限，追问城市。重试 7.02 秒，正确查询深圳。</p>
      </details>
      <h3>异常时怎么处理？</h3>
      <p>此前规划上限从 7 秒调整至 12 秒，超时前可能多等 5 秒。超时后只用可核实的参数继续处理，信息不足时提示重试或澄清。终端送达不代表答案正确。引导语未获受理编号时停止发卡。已受理但缺少送达回执时，仍需核查终端状态。</p>
    </aside>
  </div>
</section>`
