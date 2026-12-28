// Verified deployment snapshot. Update with the bridge release, independently of live audit events.
export const mangoHarness = `
<section class="content-width" id="mango-harness" aria-labelledby="harness-heading">
  <header>
    <div>
      <h2 id="harness-heading">Harness 现状</h2>
      <p>正式环境 · plan1413 · <time datetime="2026-12-28T16:48:45+08:00">2026 年 12 月 28 日 16:48</time> 核验（北京时间）</p>
    </div>
    <a href="/message-audit">查看实际消息与回执 ↗</a>
  </header>
  <div class="harness-layout">
    <figure>
      <figcaption>混合架构 · 规则快查与模型规划</figcaption>
      <div class="harness-node">
        <strong>手机上行 → OAS 回调 → OpenClaw 入站插件</strong>
        <p>平台直接命中的关键词由平台回复。进入回调的消息先验签、去重、限流、排队。</p>
      </div>
      <div class="harness-arrow">↓</div>
      <div class="harness-node">
        <strong>安全检查与会话识别</strong>
        <p>隔离不同用户的会话。拦截敏感信息和越权请求，清空会话后不再沿用旧话题。</p>
      </div>
      <div class="harness-arrow">↓ 根据请求选择一条路径</div>
      <div class="harness-routes">
        <div class="harness-node">
          <strong>规则快查</strong>
          <p>请求明确、条件齐全时直接处理，例如索取指定卡片、选择列表中的第二项，或查询跨年两天的广州天气。跳过模型规划，减少等待。</p>
        </div>
        <div class="harness-node harness-model">
          <strong>模型规划</strong>
          <p>DeepSeek 判断意图，结合上下文提取对象、时间和地点。例如“我在广州，跨年去深圳要带伞吗”需要区分出发地和目的地。每轮最多规划一次。</p>
        </div>
      </div>
      <div class="harness-arrow">↓ 按任务核验，必要时调用工具</div>
      <div class="harness-node">
        <strong>中间件核对参数，选择可用工具</strong>
        <p>确认业务编号在目录中，公开检索仅使用允许的主题。核对城市和日期，区分出发地和目的地。信息冲突或日期含糊时先追问。</p>
      </div>
      <div class="harness-arrow">↓ 按任务执行</div>
      <div class="harness-routes">
        <div class="harness-node"><strong>芒果卡业务</strong><p>查知识库核对办理、资费和权益。个人订单引导到官方页面验证。</p></div>
        <div class="harness-node"><strong>玩法与活动</strong><p>问时间、规则时给文字。找活动或想体验时匹配单卡或多卡。</p></div>
        <div class="harness-node"><strong>通识、闲聊、创作</strong><p>简单问题可在分类时答完。总结或改写可复用上轮回答。</p></div>
        <div class="harness-node"><strong>实时或公开信息</strong><p>提取公开关键词，由中间件调用搜索或专用接口。核对来源，追加推荐时排除已答标题。</p></div>
      </div>
      <div class="harness-arrow">↓</div>
      <div class="harness-node">
        <strong>核对结果 → 组装文字、单卡或多卡</strong>
        <p>天气结果核对目标城市和每个日期，缺预报时明确标出。公开作品核对来源并去重。检查敏感输出、业务承诺、封面和入口。素材未通过审核或已过期时改发文字。</p>
      </div>
      <div class="harness-arrow">↓</div>
      <div class="harness-node">
        <strong>下发 → 分段回执 → 消息审计</strong>
        <p>有卡片时先发引导语，取得受理编号后再发卡片。两段分别记录受理和送达，手机显示顺序可能不同。</p>
      </div>
    </figure>
    <aside aria-label="配置和路由示例">
      <h3>核验时的配置</h3>
      <dl>
        <div><dt>意图与回答</dt><dd>DeepSeek V4.1 Flash</dd></div>
        <div><dt>会话闲置失效</dt><dd>10 分钟</dd></div>
        <div><dt>公开艺人查询缓存</dt><dd>90 秒</dd></div>
        <div><dt>模型规划上限</dt><dd>12 秒</dd></div>
        <div><dt>单次联网请求上限</dt><dd>8 秒</dd></div>
        <div><dt>单次回答生成上限</dt><dd>10 秒</dd></div>
        <div><dt>路由共享预算</dt><dd>25 秒</dd></div>
      </dl>
      <p>检索结果整理和回答生成可能另有模型调用，每次调用都受剩余时间限制。预算不含排队和手机投递。mango 禁用自主工具调用，联网由中间件控制。</p>
      <h3>哪些回复会带卡片？</h3>
      <p>34 条业务问答中有 7 条支持卡片，17 个玩法中有 16 个支持。实际下发时再次检查素材。</p>
      <a href="#mango-inventory">核对语料与接口 →</a>
      <h3>分流示例</h3>
      <p>展开查看示例路径。实际调用次数、耗时和投递结果见消息审计。</p>
      <details open><summary>我在广州，跨年去深圳，那边要带伞吗？</summary><p>识别目的地深圳 → 核对 12 月 31 日和 1 月 1 日的预报 → 根据降雨信息给出建议。追问“那元旦呢”沿用深圳，只查 1 月 1 日。</p></details>
      <details><summary>放假那几天广州天气如何？</summary><p>日期不明确，追问具体日期，避免默认查询今天。</p></details>
      <details><summary>跨年</summary><p>活动发现 → 匹配跨年演唱会 → 引导语和单卡。入口是官方概念宣传片。</p></details>
      <details><summary>跨年晚会几点开始？</summary><p>时间查询 → 节目资料 → 文字回答。仅询问开播时间时无需推荐入口。</p></details>
      <details><summary>她还有什么综艺？</summary><p>上轮已明确艺人时，沿用人名和平台，重新检索其他作品。没有足够证据就说明未查到新结果。</p></details>
      <details><summary>用一句话总结一下</summary><p>改写请求 → 使用上轮回答 → 生成摘要，避免重复搜索。</p></details>
      <h3>12 月 28 日 · 速度对照</h3>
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
      <p>规划上限从 7 秒调整至 12 秒，超时前可能多等 5 秒。超时后只用可核实的参数继续处理，信息不足时提示重试或澄清。终端送达不代表答案正确。引导语未获受理编号时停止发卡。已受理但缺少送达回执时，仍需核查终端状态。</p>
    </aside>
  </div>
</section>`
