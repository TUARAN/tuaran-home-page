// Static examples only. The live trial remains in the authenticated audit workspace.
const capabilities = [
  ['智能体运行时', 'OAS 官方 OpenClaw', '复用同一实例的 Agent SDK'],
  ['模型调用与配置', '通过 Gateway 调用模型', 'SDK 读取同一 OAS 模型配置'],
  ['Agent Loop 执行循环', '模型请求会进入 Gateway 或 Agent SDK', '模型可读取检索结果后继续查询或回答'],
  ['插件机制', '订阅号回调插件接收消息', '沿用原插件，未切换正式入口'],
  ['会话管理', '按发送人隔离会话', '沿用隔离策略，SDK 会话与 Gateway 分开'],
  ['上下文记忆', '中间件选择关联轮次', '带入 10 分钟内最近 5 轮连续问答及已核验作品名'],
  ['工具调用', '原生循环只开放公开检索，最多 3 次', '最多 2 次，重复请求不出网'],
  ['联网搜索', '自研中间件按需检索', '复用同一检索服务，来源核验后回答'],
  ['任务规划', '原生循环最多调用模型 4 次', '模型决定直答、检索或继续查证，每条最多调用模型 3 次，限时 15 秒'],
  ['Skills 技能体系', '未启用通用技能', '未扩展技能权限'],
  ['Channel 消息通道', '订阅号开发者 API 直连', '沿用现有通道'],
  ['芒果卡人设与推荐', '模型建议主题，程序核验素材与偏好', '优先处理原问题，保留已核实的部分答案'],
  ['卡片目录', '飞书玩法库与业务问答库同步快照', '沿用文档目录。12 月 29 日实测 25 个候选中 24 个可组卡'],
  ['芒果卡片编排', '按审核素材组装卡片', '沿用卡片编排，模型不能指定链接或直接发送'],
  ['运营商回执与审计', '记录循环轮次、模型与工具耗时及结束原因', '按筛选范围统计时延和模型用量，支持人工复核'],
]

export const mangoArchitecture = `
<section class="content-width" id="mango-architecture" aria-labelledby="architecture-heading">
  <header>
    <h2 id="architecture-heading">架构现状</h2>
    <a href="#mango-harness">查看 Harness 决策细节 ↓</a>
  </header>
  <p>芒果卡通过订阅号开发者 API 直连 OAS 官方 OpenClaw。Harness 在实例内选择处理路径、核验结果并编排回复。</p>
  <div class="arch-links">
    <a href="#mango-reuse">查看 OpenClaw 能力复用对照表 ↓</a>
    <a href="#mango-capacity">查看并发与容量 ↓</a>
  </div>
  <div class="arch-layout">
    <div class="arch-examples">
      <fieldset>
        <legend>选择消息，查看路径</legend>
        <label><input type="radio" name="mango-path" value="direct" checked>共创画室怎么玩</label>
        <label><input type="radio" name="mango-path" value="semantic">我想跟网友一起画像素画</label>
        <label><input type="radio" name="mango-path" value="slow">处理超过 12 秒</label>
        <label><input type="radio" name="mango-path" value="menu">点击底部菜单</label>
        <label><input type="radio" name="mango-path" value="action">点击「去体验」</label>
      </fieldset>
      <div class="arch-result" aria-live="polite">
        <p class="arch-direct"><b>已验证 · 规则快查</b>直接匹配芒果共创画室，先介绍玩法，再附体验卡。</p>
        <p class="arch-semantic"><b>已验证 · 模型规划</b>DeepSeek 从口语描述中识别共创画室，匹配同一张卡。</p>
        <p class="arch-slow"><b>模拟慢请求 · 只提醒一次</b>第 12 秒提交「我还在想怎么回答你，稍等一下哦～」。假设第 20 秒答案就绪，立即提交答复，无需用户重发。</p>
        <p class="arch-menu"><b>隔离验证 · 建议回复</b>从 reply 的 postback.data 读取来源 p 和关键词 k，仅分流已登记的业务。旧绑定指令只记录。</p>
        <p class="arch-action"><b>隔离验证 · 网页跳转</b>终端打开网页。如果平台回传 action，只记录脱敏事件，不调用模型或重复推卡。</p>
      </div>
      <p>路径演示不调用线上服务，不发短信。</p>
      <a href="/message-audit">查看消息审计 ↗</a>
    </div>
    <figure class="arch-flow">
      <figcaption>用户手机 · 短信与 5G 消息</figcaption>
      <div class="arch-step">普通文字、底部菜单、卡片或悬浮按钮</div>
      <strong>新消息订阅号平台</strong>
      <p>命中平台关键词时由平台直接回复。</p>
      <div class="arch-step">其余上行消息进入开发者回调</div>
      <div class="arch-runtime">
        <strong>OAS 官方 OpenClaw · 芒果卡智能体</strong>
        <p>入站插件验签、去重、限流并排队</p>
        <div class="arch-event">按钮回传解析与事件分流 · 真机待验证</div>
        <div class="arch-step">需要回复的消息</div>
        <div class="arch-core">
          <strong>Harness · 安全校验与会话隔离</strong>
          <p>按需读取上文，普通追问近 3 轮，明确回看最多 5 轮。闲置 10 分钟后失效。</p>
          <div class="arch-routes">
            <div class="arch-fast"><b>规则快查</b><p>主题明确，直接匹配</p></div>
            <div class="arch-model"><b>模型规划</b><p>理解意图、时间和地点</p></div>
          </div>
          <div class="arch-step">中间件校验参数，按需调用</div>
          <strong>业务问答 34 条 · 玩法 18 个 · 天气与公开检索</strong>
          <p>规划中 · 个人套餐、权益余额和升级资格查询需接入业务接口并鉴权。</p>
          <div class="arch-step">核验结果与素材</div>
          <div class="arch-output"><b>回复编排 · 文字、单卡或多卡</b><p>7 项业务、17 个玩法可配卡。明确只要文字或素材不可用时，仅回复文字。</p></div>
        </div>
        <div class="arch-timing" id="mango-response-timing">
          <strong>慢请求与超时处理 · 隔离测试通过，待真机验证</strong>
          <p>从 OAS 入队计时，包含排队时间。答案就绪即提交，明确额度不足时直接降级。</p>
          <ol>
            <li><b>12 秒 · 提醒</b>仍在处理时，从 10 条等待语中随机选 1 条，最多发一次。后台继续处理。</li>
            <li><b>45 秒 · 降级</b>意图识别超时可重试一次。到达处理上限仍无结果，改发可用的替代答复。</li>
            <li><b>60 秒 · 截止</b>停止向平台提交回复。运营商投递和手机收到消息的时间另计。</li>
          </ol>
          <p>等待提示受理后，多玩法列表直接发卡，省去重复引导。提示发送失败时继续提交最终答复。</p>
        </div>
        <div class="arch-step">提交最终答复 · 文字或卡片</div>
      </div>
      <strong>订阅号回复 API → 用户终端</strong>
      <p>消息审计单独跟踪等待提示，只有最终答复的回执计入答复送达。审计同时汇总路径、耗时和模型调用，分别记录文字与卡片在 5G 和网页端的送达、已读回执。</p>
    </figure>
  </div>
  <table id="mango-reuse">
    <caption>OpenClaw 能力复用对照表</caption>
    <thead><tr><th scope="col">能力</th><th scope="col">正式短信入口</th><th scope="col">体验优化 · 隔离版本</th></tr></thead>
    <tbody>${capabilities.map(([name, live, isolated]) =>
      `<tr><th scope="row">${name}</th><td>${live}</td><td>${isolated}</td></tr>`
    ).join('')}</tbody>
  </table>
  <p>正式入口已启用 loop1486。体验优化版本 quality1495 待上线。固定菜单和套餐仍优先使用业务配置与授权语料。</p>
  <section id="mango-capacity" aria-labelledby="capacity-heading">
    <header>
      <h3 id="capacity-heading">并发与容量</h3>
      <a href="/message-audit">查看消息审计 ↗</a>
    </header>
    <p>2026 年 12 月 29 日 · 北京时间 · 单实例快照，未做持续压测</p>
    <dl class="capacity-metrics">
      <div><dt>正式问答并发</dt><dd>1 条</dd></div>
      <div><dt>全局准入上限</dt><dd>20 条 / 分钟</dd></div>
      <div><dt>实测到达峰值</dt><dd>7 条 / 分钟</dd></div>
      <div><dt>混合负载估算</dt><dd>13.9 条 / 分钟</dd></div>
    </dl>
    <p>正式实例为 2 vCPU / 4 GiB。入口最多同时解析 4 个请求，排队后每次只处理一条，提交回复后才处理下一条。单用户滚动 60 秒最多 8 条，全局最多 20 条。看板预览单独限制为 3 并发。</p>
    <h4>生产实测 · 85 条问答</h4>
    <p>00:00 至 15:03 的跨版本样本，只统计有处理耗时的问答。峰值取任意连续 60 秒内的最大到达量。comm1471 上线后仅 2 条，尚无法单独判断该版本的稳定容量。</p>
    <table aria-label="生产问答分阶段耗时">
      <thead><tr><th scope="col">阶段</th><th scope="col">平均</th><th scope="col">中位数</th><th scope="col">P95</th><th scope="col">最大</th></tr></thead>
      <tbody>
        <tr><th scope="row">排队</th><td>43 ms</td><td>22 ms</td><td>42 ms</td><td>1.46 s</td></tr>
        <tr><th scope="row">智能体处理</th><td>4.045 s</td><td>1.87 s</td><td>12.01 s</td><td>16.38 s</td></tr>
        <tr><th scope="row">回复提交</th><td>271 ms</td><td>218 ms</td><td>779 ms</td><td>830 ms</td></tr>
      </tbody>
    </table>
    <h4>容量估算 · 建议先按每分钟 5～8 条混合问答规划</h4>
    <p>每条平均占用队列约 4.316 秒，包含处理与回复提交，不含排队和运营商投递。60 ÷ 4.316 ≈ 13.9 条/分钟。若每条占用 12 秒，则降至 5 条/分钟。实际吞吐还受模型额度、检索延迟及平台限频影响。</p>
    <details>
      <summary>突发排队推演与扩容边界</summary>
      <p>假设队列原本为空，每条占用 5 秒。若同时有 5 条已入队，第 5 条约在 25 秒完成。10 条时最后一条需约 50 秒，20 条时需约 100 秒。后两项为忽略超时的推算，实际从入队起 45 秒可能降级，60 秒停止提交。</p>
      <p>若改为 4 路并行且耗时不变，理论处理量约 55.6 条/分钟。当前仍为串行处理，全局准入限制也未调整。扩容前需在隔离环境验证 1、2、4、8 并发下的排队、P95 和拒绝率。</p>
    </details>
  </section>
</section>`
