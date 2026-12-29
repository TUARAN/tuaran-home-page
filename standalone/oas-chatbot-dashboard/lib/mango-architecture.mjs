// Static examples only. The live trial remains in the authenticated audit workspace.
const capabilities = [
  ['智能体运行时', '🟢', '复用'],
  ['模型调用与配置', '🟢', '复用'],
  ['Agent Loop 执行循环', '🟢', '模型请求会进入'],
  ['插件机制', '🟢', '复用'],
  ['会话管理', '🟡', '部分复用'],
  ['上下文记忆', '🟡', '自研策略为主'],
  ['工具调用', '🔴', '禁用自主调用'],
  ['联网搜索', '🔴', '自研中间件'],
  ['任务规划', '🟡', '自研规划为主'],
  ['Skills 技能体系', '⚪', '未充分利用'],
  ['Channel 消息通道', '🔴', '自研直连'],
  ['芒果卡片编排', '🔵', '自研', '业务定制'],
  ['运营商回执与审计', '🔵', '自研', '业务定制'],
]

export const mangoArchitecture = `
<section class="content-width" id="mango-architecture" aria-labelledby="architecture-heading">
  <header>
    <h2 id="architecture-heading">架构现状</h2>
    <a href="#mango-harness">查看 Harness 决策细节 ↓</a>
  </header>
  <p>芒果卡通过订阅号开发者 API 直连 OAS 官方 OpenClaw。Harness 在实例内选择处理路径、核验结果并编排回复。</p>
  <a href="#mango-reuse">查看 OpenClaw 能力复用对照表 ↓</a>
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
    <thead><tr><th scope="col">能力</th><th scope="col">OpenClaw 原生能力</th><th scope="col">芒果卡当前实现</th></tr></thead>
    <tbody>${capabilities.map(([name, dot, status, native = '有']) =>
      `<tr><th scope="row">${name}</th><td>${native}</td><td><span aria-hidden="true">${dot}</span> ${status}</td></tr>`
    ).join('')}</tbody>
  </table>
  <p>按 comm1471 上线配置整理。需要模型的请求进入 Agent Loop，本地快查可直接返回。mango 禁用自主工具调用，联网搜索由芒果卡中间件按需执行。</p>
</section>`
