import { mangoIterations } from './mango-iterations.mjs'
import { mangoArchitecture } from './mango-architecture.mjs'
import { mangoHarness } from './mango-harness.mjs'
import { docSync, renderInventory } from './mango-inventory.mjs'

// Manual evidence only. Neither the UAT capability ledger nor automated samples
// are part of the end-to-end demo acceptance criteria.
export function renderDemo(privateView) {
  const stages = [
    ['消息入口', '新消息订阅号', '上行通过', '接收手机会话消息', '命中关键词时由平台回复，其他文本通过开发者接口推送至 OAS。'],
    ['智能体', 'OAS · OpenClaw', '对话通过', '按发送人区分会话', '官方基础镜像中的芒果卡智能体生成答复，通过订阅号接口回复原会话。'],
    ['业务资源', '芒果平台', '待接入', '查询套餐与升级资格', '真实套餐、权益和升级资格仍需接入授权查询接口。'],
  ]
  const cards = stages.map(([role, title, state, task, summary], index) => {
    const arrow = index === 0 ? ['提问', '回复'] : ['查询', '结果']
    return `<li class="demo-stage">
      <div class="demo-top"><span>0${index + 1} · ${role}</span><b>${state}</b></div>
      <h3>${title}</h3><strong>${task}</strong><p>${summary}</p>
      ${index < 2 ? `<span class="demo-arrow"><span>${arrow[0]} <i>→</i></span><span><i>←</i> ${arrow[1]}</span></span>` : ''}
    </li>`
  }).join('')
  return `<section class="content-width" id="mango-services" aria-labelledby="mango-services-title">
    <div class="pulse-head">
      <h2 id="mango-services-title">芒果卡镜像与服务现状</h2>
      <time datetime="2026-12-28T09:23:00+08:00">2026 年 12 月 28 日 09:23 实测 · 北京时间</time>
    </div>
    <p>正式环境由官方基础镜像接收订阅号消息。自定义镜像独立运行，未接入订阅号回调。</p>
    <div class="mirror-grid">
      <article>
        <h3>OpenClaw 官方基础镜像</h3>
        <strong>运行、就绪、回调验签均通过</strong>
        <p>采用订阅号开发者 API 直连。签名挑战应答正确，未向手机发送测试消息。</p>
        ${privateView ? '<p>独立智能体 mango 使用 DeepSeek-V4.1-Flash-1017。12 月 25 日验证了模型对话与流式追问。12 月 28 日的语料测试见「语料与接口」。</p>' : ''}
      </article>
      <article>
        <h3>OpenClaw 自定义镜像</h3>
        <strong>运行和就绪检查均未通过</strong>
        <p>两项检查均未通过证书校验，实例内部运行状态待核实。</p>
        ${privateView ? '<p>OpenClaw-Custom-1.0.0 · OpenClaw 2026.11.5。两项请求均在 TLS 握手阶段失败，模型配置待复核。</p>' : ''}
      </article>
    </div>
    <p>两套镜像均未接入芒果平台的套餐、权益和升级资格查询。手机收发记录见演示验证。</p>
  </section>
  ${privateView ? `<section class="content-width" id="mango-requirements" aria-labelledby="req-heading">
    <h2 id="req-heading">文档同步与迭代开发</h2>
    <nav class="section-links" aria-label="文档同步与迭代开发页内跳转">
      <a href="#doc-checks">文档同步</a>
      <a href="#doc-plan">差异与开发计划</a>
      <a href="#doc-approval">变更审批</a>
      <a href="#doc-history">同步记录</a>
      <a href="#doc-requirements">本轮需求</a>
      <a href="#req-cases">固定回归用例</a>
      <a href="#req-results">验证结果</a>
      <a href="#doc-archive">审批与执行记录</a>
      <a href="#doc-releases">文档发布</a>
      <a href="#mango-iterations">工程迭代</a>
      <a href="#mango-inventory">能力支撑</a>
    </nav>
    ${docSync}
    <div class="pulse-head">
      <h3 id="doc-requirements" tabindex="-1">本轮需求</h3>
      <button type="button" class="filter" id="doc-latest" hidden>返回最新检查</button>
    </div>
    <p id="doc-selected" role="status">正在读取检查轮次…</p>
    <div class="doc-grid" tabindex="0" role="region" aria-label="本轮需求明细">
      <table class="test-table" aria-labelledby="doc-requirements">
        <thead><tr><th scope="col">来源与快照</th><th scope="col">本轮差异</th><th scope="col">开发与验收</th><th scope="col">状态与风险</th><th scope="col">首次记录</th></tr></thead>
        <tbody id="doc-requirement-rows"></tbody>
      </table>
    </div>
    <div class="pulse-head"><h3 id="req-cases">固定回归用例</h3><button type="button" id="req-run">验证全部用例</button></div>
    <p>14 条固定用例跨轮次复用，验证结果仅保存在当前浏览器，不代表本轮需求已验收。只做签名预览，不向手机发送消息。封面全量检查和真机点击需单独核验。</p>
    <div class="req-scroll" tabindex="0" role="region" aria-label="对接需求验收表"><table><thead><tr><th>来源</th><th>场景</th><th>验收要求</th><th>本机最近验证</th><th>操作</th></tr></thead><tbody id="req-list"></tbody></table></div>
    <h3 id="req-results">验证结果</h3>
    <p id="req-counts" role="status"></p>
    <p>历史基线 · 12 月 30 日 · expect1505 · 正式签名预览 14 / 14 通过（业务 8 条、玩法 6 条）</p>
    <p>本机最近验证仅保存状态和时间。运行后可从表内跳转查看本次答复和耗时。<a href="#mango-auto-test">打开自动测试 →</a></p>
    <h3 id="doc-archive">审批与执行记录</h3>
    <div class="doc-grid" role="region" tabindex="0" aria-label="审批与执行记录">
      <table class="test-table" aria-labelledby="doc-archive">
        <thead><tr><th scope="col">来源与快照</th><th scope="col">风险</th><th scope="col">审批方式</th><th scope="col">执行状态</th><th scope="col">版本</th><th scope="col">记录</th></tr></thead>
        <tbody id="doc-approval-log"></tbody>
      </table>
    </div>
    ${mangoIterations}
  </section>` : ''}
  ${renderInventory(privateView)}
  <section class="content-width" id="openclaw-demo" aria-labelledby="demo-title">
    <div class="demo-top"><span>演示专题　/　2026 年 12 月 25 日</span><b>回复已受理 · 终端待确认</b></div>
    <h2 id="demo-title">芒果卡智能体演示验证</h2>
    <p>用户在手机短信应用里打开芒果卡智能体会话，即可向 OAS 上的 OpenClaw 提问。当前通过订阅号开发者 API 直连，保留平台关键词回复。</p>
    <ol class="demo-flow">${cards}</ol>
    <div class="demo-proof"><strong>12 月 25 日 · 手机实测</strong>
      <p>手机上行「38 加 58」和「你是谁」，智能体分别生成「96」和自我介绍。平台已受理两条回复，手机端是否收到仍待确认。</p>
      <p>另测主动问候，平台已受理发送请求。主动发送与会话回复分开验收，均不计入自动巡检通过率。</p>
    </div>
    <table class="demo-access" id="message-access">
      <caption>两种消息接入方式对比</caption>
      <thead>
        <tr><th scope="col">对比项</th><th scope="col">Channel 插件方式</th><th scope="col">当前 API 直连方式</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">验证进度</th><td>插件已安装，未绑定，收发待验证</td><td>已接入，手机上行和模型对话通过，回复已受理</td></tr>
        <tr><th scope="row">鉴权</th><td>Channel API Key</td><td>AppID + AppSecret 换取访问令牌</td></tr>
        <tr><th scope="row">消息接收</th><td>WebSocket 长连接</td><td>订阅号平台通过 HTTP 回调推送</td></tr>
        <tr><th scope="row">消息回复</th><td>由 Channel 插件回复</td><td>调用订阅号开发者 API，关联原消息回复</td></tr>
        <tr><th scope="row">主动发送</th><td>通过插件封装的发送功能</td><td>直接调用订阅号发送接口</td></tr>
        <tr><th scope="row">OpenClaw 镜像</th><td>OAS 官方基础镜像</td><td>OAS 官方基础镜像</td></tr>
        <tr><th scope="row">适配逻辑</th><td>平台提供插件</td><td>自行开发 HTTP 回调扩展，处理消息解析、去重和会话隔离</td></tr>
      </tbody>
    </table>
    <details><summary>演示任务与通过标准</summary>
      <ol>
        <li><b>新消息侧</b>　核对手机端收到的内容和原会话，分别记录 5G 消息送达与普通短信回落结果。补测长文本、并发去重和卡片回传。</li>
        <li><b>智能体侧</b>　核验权限、会话隔离、工具调用和审计脱敏，复查重启后配置与资源版本。</li>
        <li><b>芒果侧</b>　提供测试数据，验证可升级、不可升级和超时三种情况，核对返回内容与时延。</li>
      </ol>
      <p>验收时保留脱敏的消息上行、工具调用、业务结果与消息下行记录。答复须与业务结果一致，超时须明确提示，不能产生订单。</p>
      <p>后续扩展至图片、文件、音视频及租户配额、计费和版本回退验证。</p>
    </details>
    <details><summary>芒果业务资源的两种部署方式</summary>
      <p><b>A · 部署到 OAS</b>　将审核后的产品知识、物料、接口适配器和配置随版本部署。</p>
      <p><b>B · 调用芒果平台</b>　使用 MCP 或函数查询实时数据。两种方式可组合，均需核验业务授权。</p>
    </details>
    ${privateView ? `<details><summary>12 月 25 日 · 正式环境实测与实例分工</summary>
      <p><b>平台基础镜像</b>　DeepSeek-V4.1-Flash-1017 直连及 OpenClaw 对话通过，流式追问正确返回 XM725。订阅号通过 HTTP 回调接入独立智能体。模拟重复上行两次，均返回 204，仅生成一条答复。</p>
      <p><b>自定义镜像</b>　已验证单端口网页、存活和就绪检查。未授权对话返回 401，已鉴权但未配置模型时返回 503。仅在本地用模拟模型跑通对话。</p>
      <p>仅官方基础镜像接收订阅号消息。当前实例未配置持久化存储，实例释放前需备份配置并安排回调迁移。</p>
    </details>` : '<a href="/details#mango-services">登录查看两种镜像的实测记录 ↗</a>'}
  </section>
  ${privateView ? mangoArchitecture + mangoHarness : ''}`
}
