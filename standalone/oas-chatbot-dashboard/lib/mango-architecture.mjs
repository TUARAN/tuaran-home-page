// Deployment snapshot, not live telemetry. Keep measurements and targets distinct.
const experience = [
  ['智能程度', '追问承接成功率 ≥ 90%', '隔离回放中，“还有呢”能延续上一轮话题并补充新例子。正式对话样本待复核。', 'yellow'],
  ['响应速度', '一般检索 ≤ 8 秒，最终受理 P95 ≤ 12 秒', '热门 CP 两次预览耗时 11.63 秒和 9.64 秒，均超过单次检索目标。P95 见消息审计。', 'red'],
  ['回答质量', '首次有效回答率 ≥ 90%，不必要澄清率 ≤ 5%', '正式预览两次询问热门组合，一次证据不足，一次返回具体组合。等待提醒不计为有效回答，质量按人工复核样本统计。', 'yellow'],
  ['模型成本', '平均调用 ≤ 1.5 次，无效循环率 ≤ 3%', '套餐引导和 AI 写真均为 0 次，热门 CP 分别为 3 次和 2 次。调用次数反映用量，实际费用还取决于 Token 和单价。', 'yellow'],
]
const capabilities = [
  ['智能体运行时', 'OAS 官方 OpenClaw', '存活、就绪均返回 200，入口 access1524 调用 region1522。', 'green'],
  ['模型调用与配置', 'Gateway 和 Agent SDK 共用 OAS 模型配置', '正式预览完成模型调用。', 'green'],
  ['Agent Loop 执行循环', '模型请求会进入原生循环，本地快查可直接返回', '正式检索预览调用模型 2 次、联网 1 次。', 'green'],
  ['插件机制', '订阅号回调由插件接收', '签名回调验签通过。', 'green'],
  ['会话管理', '按发送人隔离，Harness 管理候选版摘要', '候选版已验证不同发送人、模拟闲置 15 分钟续问和 30 分钟重置。真机待复核。', 'yellow'],
  ['上下文记忆', '近 5 轮明细与更早的结构化摘要', '候选版第 9 轮能沿用广东号码、99 元月费及更正后的 35GB 用量。摘要不额外调用模型。', 'yellow'],
  ['工具调用', '只开放公开检索，每条最多 2 次', '相同查询去重。仅对未核实的公开主题换角度补查一次。', 'green'],
  ['联网搜索', '原生循环复用自研中间件，逐项核对来源', '已能返回具体例子，检索结果和耗时仍有波动。', 'yellow'],
  ['任务规划', '模型决定直答、查证或补查', '最多调用模型 3 次，首轮限时 15 秒。自动补查与原问题共用 45 秒处理时间。', 'green'],
  ['Skills 技能体系', '未启用通用技能', '维持现有权限范围，按业务需要评估。', 'yellow'],
  ['Channel 消息通道', '通过订阅号开发者 API 直连', '未使用 Channel 插件，切换后待核实手机收信。', 'yellow'],
  ['芒果卡人设与推荐', '模型建议主题，程序核验素材与偏好', '先回答问题，按需附加内容或卡片。推荐相关性待复核。', 'yellow'],
  ['卡片目录', '飞书玩法库与业务问答库同步快照', '26 个候选中 25 个可组卡，AI 全身入镜未通过素材检查。', 'yellow'],
  ['芒果卡片编排', '按审核素材组装，发送前复检', '卡内和悬浮按钮仅使用已核对的直达链接。', 'green'],
  ['运营商回执与审计', '记录模型、工具、循环耗时和结束原因，标识自动补查', '切换后队列无积压，投递和回答质量分别统计。', 'green'],
]
const lights = { green: '通过', yellow: '待复核', red: '未达标' }
function statusRows(rows) {
  return rows.map(([name, scope, evidence, light]) =>
    `<tr><th scope="row">${name}</th><td>${scope}</td><td>${evidence}</td><td><span class="reuse-light ${light}">${lights[light]}</span></td></tr>`
  ).join('')
}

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
          <p>正式版按需读取近 3 至 5 轮。候选版在短期上下文之外保留当次会话摘要，闲置 30 分钟后重置。</p>
          <div class="arch-routes">
            <div class="arch-fast"><b>规则快查</b><p>主题明确，直接匹配</p></div>
            <div class="arch-model"><b>模型规划</b><p>理解意图、时间和地点</p></div>
          </div>
          <div class="arch-step">中间件校验参数，按需调用</div>
          <strong>业务问答 35 条 · 玩法 18 个 · 天气与公开检索</strong>
          <p>规划中 · 个人套餐、权益余额和升级资格查询需接入业务接口并鉴权。</p>
          <div class="arch-step">核验结果与素材</div>
          <div class="arch-output"><b>回复编排 · 文字、单卡或多卡</b><p>8 项业务、17 个玩法可配卡。明确只要文字或素材不可用时，仅回复文字。</p></div>
        </div>
        <div class="arch-timing" id="mango-response-timing">
          <strong>慢请求与超时处理 · 隔离测试通过，待真机验证</strong>
          <p>从 OAS 入队计时，包含排队时间。答案就绪即提交，明确额度不足时直接降级。</p>
          <ol>
            <li><b>12 秒 · 提醒</b>仍在处理时，从 10 条等待语中随机选 1 条，最多发一次。后台继续处理。在公开资料不足时自动补查，无需用户回复“继续”。</li>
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
  <div class="reuse-scroll" tabindex="0" role="region" aria-label="OpenClaw 能力复用与体验评估">
  <table id="mango-reuse">
    <caption>OpenClaw 能力复用对照表
      <small>兼顾智能程度、响应速度、回答质量和模型成本。正式短信入口为 access1524，对话版本为 region1522。会话摘要 summary1527 已通过隔离验证，待上线。</small>
      <small>绿灯表示列出的检查已通过，黄灯表示部分通过或缺少验证，红灯表示已测项目未达标。灯色按发布时的核验结果记录。预览耗时不含运营商投递。</small>
    </caption>
    <thead><tr><th scope="col">评估维度</th><th scope="col">目标</th><th scope="col">核验结果</th><th scope="col">状态</th></tr></thead>
    <tbody class="experience">${statusRows(experience)}</tbody>
    <tbody>
      <tr><th scope="col">能力</th><th scope="col">正式短信入口</th><th scope="col">复用情况与验证依据</th><th scope="col">状态</th></tr>
      ${statusRows(capabilities)}
    </tbody>
  </table>
  </div>
  <p>“我的套餐”正式预览用时 3 毫秒，直接提供查询指引。按时间和用户筛选的统计见<a href="/message-audit">消息审计</a>。</p>
  <details>
    <summary>12 月 30 日 · order1506 · 规则调整与对照测评（随 reference1519 上线）</summary>
    <p>模型根据问题和上下文决定推荐顺序。同等相关且来源可靠时，优先介绍芒果 TV、湖南卫视内容。用户指定类型、顺序或排名时按要求回答。卡片从已登记目录中选择，按主题去重，保留拒收偏好与素材检查。</p>
    <p>最近 10 分钟、5 轮内的对话允许中间穿插玩法卡片。公开检索可用中文同义词补充原主题。漏写引用时用已有资料重新整理，资料不足才补查。每条最多 3 次模型调用、2 次工具调用。消息审计区分引用整理、二次检索和检索受限。</p>
    <p>固定回放覆盖套餐查询、热门组合、写真卡片、跨卡追问、只看短剧和拒收卡片。对照版本 expect1505 将跨卡追问答成写真详情。候选版最近一次回放回到了原话题，用时 7.15 秒，调用模型 2 次、联网 1 次。</p>
    <p>6 个场景中有 2 个未通过，热门组合首问和短剧查询均未取得可核验结果。独立检查发现检索服务返回用量或频率限制。推荐排序和事实准确性待复核。耗时统计不含运营商投递。</p>
  </details>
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
