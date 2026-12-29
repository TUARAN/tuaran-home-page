// Verified deployment snapshot. Update with the bridge release, independently of live audit events.
export const mangoHarness = `
<section class="content-width" id="mango-harness" aria-labelledby="harness-heading">
  <header>
    <div>
      <h2 id="harness-heading">Harness 现状</h2>
      <p>正式环境 · 对话 picks1450b · 回执 receipt1440 · <time datetime="2026-12-29T10:34:03+08:00">2026 年 12 月 29 日 10:34:03</time> 核验（北京时间）</p>
    </div>
    <a href="/message-audit">查看实际消息与回执 ↗</a>
  </header>
  <div class="harness-log">
    <h3>迭代记录 <small>北京时间 · 新到旧</small></h3>
    <details open><summary>12 月 29 日 10:34 · picks1450b · 选剧与综艺推荐</summary>
      <p>没指定平台时优先查芒果 TV 近期作品，按播出或更新日期核实。用户指定其他平台、全网榜或短剧时保留原要求。追问“再来一部”时排除已答作品。</p>
      <p>选剧只附同名且可用的云包场。综艺、只要文字、已推荐过活动或没有匹配权益时不附剧卡。</p>
      <p>185 项隔离测试通过。正式预览中，“给我推荐最近的热播剧”用时 1.20 秒，返回《美顺与长生》和同名云包场。指定芒果 TV 时命中缓存。综艺用时 0.84 秒，返回《你好，星期六》。只发文字时未附卡。每题一次，未发送短信。</p>
      <a href="#mango-auto-test">查看自动测试</a>
    </details>
    <details open><summary>12 月 29 日 · 慢请求分阶段回复 · 待真机验证</summary>
      <p>隔离测试通过，等待提示与最终答复分别记录受理和送达。<a href="#mango-response-timing">查看架构中的超时设计 ↑</a></p>
    </details>
    <details open><summary>12 月 29 日 · 模型额度保护 · 隔离测试</summary>
      <p>上游明确报额度不足时，提示联系开发人员，暂停模型请求 10 分钟。下一条需要模型的消息尝试恢复。普通限流、超时和服务异常分别提示。</p>
      <p>套餐标准答案、明确的玩法入口和已审核卡片可继续使用。消息审计按近 30 天记录显示最近一次额度事件的首次时间、影响条数和恢复情况。未采集到调用成功记录时，恢复状态待核实。</p>
    </details>
    <details><summary>12 月 29 日 · post1444 · 按钮回传隔离验证</summary>
      <p>底部菜单、卡片和悬浮按钮按来源和关键词分流。回复按钮使用登记过的关键词，点「问问详情」只回说明，手动提问仍可配卡。网页操作、旧绑定菜单、异常和未知指令只记审计。</p>
      <p>隔离测试覆盖 UTF-8、Base64、重复回调、静默操作和详情防重复推卡。未发送短信。实际按钮是否上行到 OAS、终端展示与投递回执待真机核对。</p>
    </details>
    <details><summary>12 月 29 日 08:54 · cards1229b · 玩法详情配卡</summary>
      <p>158 项回归通过。正式预览 6 条，直接提问和口语描述都匹配了共创画室卡片。AI 全身入镜暂无可用卡片。预览未下发短信。</p>
    </details>
    <details><summary>12 月 29 日 08:53 · receipt1440 · 5G 与网页端分别记录</summary>
      <p>平台的 MessageDisplayed 表示已读。5G 未送达时，仍需核对网页端。文字与卡片按段判断，全部送达才计入完整送达，全部已读才标记已读。</p>
      <p>备份并重放 16 条消息的 22 段回执，纠正 12 条误报，另为 4 条已送达消息补充已读状态。只更新审计，未重新下发。新记录展开后可查看各段的渠道状态。</p>
    </details>
    <details><summary>12 月 28 日 19:20 · short1426b · 识别姓名后面的时间词</summary>
      <p>“黄轩最近有什么剧”和“最近黄轩的剧是什么”都能识别姓名和时间。查剧并询问包场时，共用一次作品检索，再匹配有效活动。</p>
      <p>138 项回归通过。正式预览查剧加包场用时 9.57 秒，联网和模型各 1 次，返回同名云包场卡片。套餐概览 5 毫秒，天气缺城市追问 4 毫秒。每题测 1 次，未下发短信。</p>
      <p>隔离测试用 100 个新会话查询套餐概览，处理耗时中位数 0.39 毫秒，95 分位 0.64 毫秒。仅反映本地处理路径。</p>
    </details>
    <details><summary>12 月 28 日 19:18 · short1426 · 按需读取短期记忆</summary>
      <p>独立问题不带上文。普通追问在近 3 轮中选择相关状态，明确回看或指定序号时最多追溯 5 轮。会话闲置 10 分钟失效，可发送“清空会话”。不建立长期画像。</p>
      <p>试问“芒果卡套餐预算80元” → “还需要宽带” → “我预算改成60元”。再问“广州明天天气怎么样”，检查新问题不再带套餐条件。</p>
      <p>消息审计记录选择原因、选中的轮次和本地筛选耗时。耗时不包含模型生成、检索和投递。旧消息沿用原有会话标记。134 项隔离测试通过，正式预览套餐概览 2 毫秒，预算选档 6 毫秒。</p>
    </details>
    <details><summary>12 月 28 日 18:42 · latency1228 · 缩短明确问题的处理路径</summary>
      <p>明确的套餐概览直接查资费。部分独立的艺人作品问题跳过分类，仍联网核对。普通电视剧查询也使用短证据。110 项回归通过。</p></details>
    <details><summary>12 月 28 日 18:30 · reason1228 · 区分检索和回答异常</summary>
      <p>区分搜索失败、证据不足和摘要受限，记录可恢复错误的重试结果。摘要被拒时不重试。94 项回归通过。</p></details>
    <details><summary>12 月 28 日 18:16 · related1228 · 按作品匹配云包场</summary>
      <p>核实单一剧名，再匹配同名有效活动。用户拒绝或会话内已推荐时抑制重复推送。素材失效时只发文字。</p></details>
    <details><summary>12 月 28 日 17:54 · tariff1228 · 套餐和权益</summary>
      <p>核对 34 条业务问答和 17 个玩法。区分芒果卡、芒果包、流量版和宽带版，支持档位追问。</p></details>
    <details><summary>12 月 28 日 16:48 · plan1413 · 混合分流</summary>
      <p>明确问题直接处理，复杂表述交给模型规划，再核验参数和结果。67 项回归通过。该版速度对照见配置区。</p></details>
  </div>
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
        <p>隔离不同用户，拦截敏感信息和越权请求。先在本地判断是否需要上文，不为记忆增加模型请求。清空会话后不再沿用旧话题。</p>
      </div>
      <div class="harness-arrow">↓ 本地选择上下文</div>
      <div class="harness-routes">
        <div class="harness-node"><strong>独立问题 · 不带上文</strong><p>从问套餐切到查广州天气，直接按新问题处理。</p></div>
        <div class="harness-node"><strong>追问 · 默认 3 轮，最多 5 轮</strong><p>按需选择对象、列表、套餐条件或回答摘要。超过窗口不再继承，缺少指代对象时追问。</p></div>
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
        <div class="harness-node"><strong>玩法与活动</strong><p>明确玩法时介绍详情并附可用卡片。云包场按作品匹配，用户要求直播时不推预告片。</p></div>
        <div class="harness-node"><strong>通识、闲聊、创作</strong><p>简单问题可在分类时答完。总结或改写可复用上轮回答。</p></div>
        <div class="harness-node"><strong>实时或公开信息</strong><p>提取公开关键词，由中间件调用搜索或专用接口。核对来源，追加推荐时排除已答标题。</p></div>
      </div>
      <div class="harness-arrow">↓</div>
      <div class="harness-node">
        <strong>核对结果 → 组装文字、单卡或多卡</strong>
        <p>天气结果核对目标城市和每个日期，缺预报时明确标出。选剧和综艺优先核对芒果 TV 播出信息，按作品去重。检查敏感输出、业务承诺、封面和入口。素材未通过审核或已过期时改发文字。</p>
      </div>
      <div class="harness-arrow">↓</div>
      <div class="harness-node">
        <strong>下发 → 分段回执 → 消息审计</strong>
        <p>有卡片时先发引导语，取得受理编号后再发卡片。两段分别记录受理和送达，手机显示顺序可能不同。</p>
      </div>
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
      <p>检索结果整理和回答生成可能另有模型调用，每次调用都受剩余时间限制。近期影视检索可按剩余预算延长等待。预算不含排队和手机投递。mango 禁用自主工具调用，联网由中间件控制。</p>
      <h3>哪些回复会带卡片？</h3>
      <p>问近期剧集和包场时，先查作品，再按已核实的剧名匹配可用活动。无关问题不附带推荐。</p>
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
