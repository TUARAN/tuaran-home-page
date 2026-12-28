// Verified deployment snapshot. Update with the bridge release, independently of live audit events.
export const mangoHarness = `
<section class="content-width" id="mango-harness" aria-labelledby="harness-heading">
  <header>
    <div>
      <h2 id="harness-heading">Harness 现状</h2>
      <p>正式环境 · warm1404 · <time datetime="2026-12-28T16:18:22+08:00">2026 年 12 月 28 日 16:18</time> 核验（北京时间）</p>
    </div>
    <a href="/message-audit">查看实际消息与回执 ↗</a>
  </header>
  <div class="harness-layout">
    <figure>
      <figcaption>一条消息如何得到回复</figcaption>
      <div class="harness-node">
        <strong>手机上行 → OAS 回调 → OpenClaw 入站插件</strong>
        <p>平台直接命中的关键词由平台回复。进入回调的消息先验签、去重、限流、排队。</p>
      </div>
      <div class="harness-arrow">↓</div>
      <div class="harness-node">
        <strong>安全检查与会话识别</strong>
        <p>隔离不同用户的会话。拦截敏感信息和越权请求，清空会话后不再沿用旧话题。</p>
      </div>
      <div class="harness-arrow">↓</div>
      <div class="harness-node">
        <strong>① 能直接确定的请求优先处理</strong>
        <p>匹配公开查询缓存、活动名称、卡片入口、权益和明确指代。天气、汇率等可走专用接口。</p>
      </div>
      <div class="harness-arrow">↓ 未直接命中时</div>
      <div class="harness-node harness-model">
        <strong>② DeepSeek 判断意图与回复形式</strong>
        <p>结合话题、上一轮回答和已推荐的作品，区分新问题、追问、换人、补充和改写。缺少关键对象时再追问。</p>
      </div>
      <div class="harness-arrow">↓ 两条路径按意图分流</div>
      <div class="harness-routes">
        <div class="harness-node"><strong>芒果卡业务</strong><p>查知识库核对办理、资费和权益。个人订单引导到官方页面验证。</p></div>
        <div class="harness-node"><strong>玩法与活动</strong><p>问时间、规则时给文字。找活动或想体验时匹配单卡或多卡。</p></div>
        <div class="harness-node"><strong>通识、闲聊、创作</strong><p>简单问题可在分类时答完。总结或改写可复用上轮回答。</p></div>
        <div class="harness-node"><strong>实时或公开信息</strong><p>提取公开关键词，由中间件调用搜索或专用接口。核对来源，追加推荐时排除已答标题。</p></div>
      </div>
      <div class="harness-arrow">↓</div>
      <div class="harness-node">
        <strong>检查回复 → 组装文字、单卡或多卡</strong>
        <p>核对敏感输出、业务承诺、封面和入口。素材未通过审核或已过期时改发文字。</p>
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
        <div><dt>模型规划超时</dt><dd>7 秒</dd></div>
        <div><dt>路由处理预算</dt><dd>18 秒</dd></div>
      </dl>
      <p>时间预算不含排队和手机投递。mango 禁用自主工具调用，联网由中间件控制。</p>
      <h3>哪些回复会带卡片？</h3>
      <p>29 条业务问答中有 7 条支持卡片，17 个玩法中有 16 个支持。实际下发时再次检查素材。</p>
      <a href="#mango-inventory">核对语料与接口 →</a>
      <h3>分流示例</h3>
      <p>展开查看示例路径。实际调用次数、耗时和投递结果见消息审计。</p>
      <details open><summary>跨年</summary><p>活动发现 → 匹配跨年演唱会 → 引导语和单卡。入口是官方概念宣传片。</p></details>
      <details><summary>跨年晚会几点开始？</summary><p>时间查询 → 节目资料 → 文字回答。仅询问开播时间时无需推荐入口。</p></details>
      <details><summary>她还有什么综艺？</summary><p>上轮已明确艺人时，沿用人名和平台，重新检索其他作品。没有足够证据就说明未查到新结果。</p></details>
      <details><summary>用一句话总结一下</summary><p>改写请求 → 使用上轮回答 → 生成摘要，避免重复搜索。</p></details>
      <h3>异常时怎么处理？</h3>
      <p>模型超时后尝试已有规则，信息不足时提示重试或澄清。引导语未获受理编号时停止发卡。已受理但缺少送达回执时，仍需核查终端状态。</p>
    </aside>
  </div>
</section>`
