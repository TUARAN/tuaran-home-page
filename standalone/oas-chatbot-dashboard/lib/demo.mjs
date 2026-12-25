// Manual evidence only. Neither the UAT capability ledger nor automated samples
// are part of the end-to-end demo acceptance criteria.
export function renderDemo(privateView) {
  const stages = [
    ['消息入口', '新消息 Channel', '待接入', '短信与 RCS 上下行', '识别用户、路由会话，向原会话返回文本或卡片。'],
    ['智能体', 'OAS · OpenClaw', '对话通过', '理解问题与调用工具', '模型对话、上下文和流式回复已验证。业务工具待联调。'],
    ['业务资源', '芒果平台', '待接入', '查询套餐与升级资格', '提供权益、产品素材及实时业务结果，作为答复依据。'],
  ]
  const cards = stages.map(([role, title, state, task, summary], index) => {
    const arrow = index === 0 ? ['提问', '回复'] : ['查询', '结果']
    return `<li class="demo-stage">
      <div class="demo-top"><span>0${index + 1} · ${role}</span><b>${state}</b></div>
      <h3>${title}</h3><strong>${task}</strong><p>${summary}</p>
      ${index < 2 ? `<span class="demo-arrow"><span>${arrow[0]} <i>→</i></span><span><i>←</i> ${arrow[1]}</span></span>` : ''}
    </li>`
  }).join('')
  return `<section class="content-width" id="openclaw-demo" aria-labelledby="demo-title">
    <div class="demo-top"><span>演示专题　/　2026 年 12 月 25 日</span><b>端到端待验证</b></div>
    <h2 id="demo-title">智能消息 × OpenClaw</h2>
    <p>演示目标是让用户通过新消息询问「我的套餐还能升级吗？」。智能体在授权范围内查询套餐，将结果返回原会话，全程只读。</p>
    <ol class="demo-flow">${cards}</ol>
    <div class="demo-proof"><strong>已验证 · 无业务数据场景</strong>
      <p>智能体明确答复无法确认升级资格。第二轮追问时，流式回复正确返回了上轮的案例编号。</p>
      <p>测试从智能体侧发起，尚未通过短信收发或查询真实套餐。专题单独验收，不计入巡检通过率。</p>
    </div>
    <details><summary>演示任务与通过标准</summary>
      <ol>
        <li><b>新消息侧</b>　绑定一个接收实例，核验白名单身份、分片重组、长文本和并发去重，检查文本与卡片回传。</li>
        <li><b>智能体侧</b>　核验权限、会话隔离、工具调用和审计脱敏，复查重启后配置与资源版本。</li>
        <li><b>芒果侧</b>　提供测试数据，验证可升级、不可升级和超时三种情况，核对返回内容与时延。</li>
      </ol>
      <p>验收时保留脱敏的消息上行、工具调用、业务结果与消息下行记录。答复须与业务结果一致，超时须明确提示，不能产生订单。</p>
      <p>后续扩展至图片、文件、音视频及租户配额、计费和版本回退验证。</p>
    </details>
    <details><summary>两种资源部署方式</summary>
      <p><b>A · 部署到 OAS</b>　将审核后的产品知识、物料、接口适配器和配置随版本部署。</p>
      <p><b>B · 调用芒果平台</b>　使用 MCP 或函数查询实时数据。两种方式可组合，均需核验业务授权。</p>
    </details>
    ${privateView ? `<details><summary>正式环境实测与实例分工</summary>
      <p><b>平台基础镜像</b>　DeepSeek-V4.1-Flash-1017 直连及 OpenClaw 对话通过，流式追问正确返回 XM725。实例释放后已重装新消息插件，尚未配置通道凭证。</p>
      <p><b>自定义镜像</b>　已验证单端口网页、存活和就绪检查。未授权对话返回 401，已鉴权但未配置模型时返回 503。仅在本地用模拟模型跑通对话。</p>
      <p>消息只路由至指定接收实例。两种镜像用于对照部署，不等同于上面的资源部署方式。</p>
    </details>` : '<a href="/details#openclaw-demo">登录查看两种镜像的实测记录 ↗</a>'}
  </section>`
}
