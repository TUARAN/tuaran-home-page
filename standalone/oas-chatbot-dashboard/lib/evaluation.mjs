// The first four fields are public. Keep the test procedure and evidence in the
// authenticated HTML only. This is a dated assessment, independent of live checks.
const topics = [
  [
    'P0',
    '自主工具调用',
    '单项已验证',
    '应用能查询记忆，沙箱直连可执行任务。智能体自主选用工具待验证。',
    '混合必须调用、无需调用和工具不可用的任务。逐项核对工具选择、参数、执行回执和最终回答。应用直接查库单列，不能计作智能体自主调用。',
    '选择准确率与参数正确率建议各 ≥ 95%，不必要调用率 ≤ 5%。端到端完成率按执行证据完整且答案正确的任务数除以已执行的应调用任务数计算。虚构成功须为 0。',
  ],
  [
    'P0',
    '多轮对话与上下文',
    '单项已验证',
    '已验证多轮对话和流式输出。长对话与跨会话隔离待测。',
    '先给出临时代号，随后更正，再用代词追问。插入无关轮次后复问，最后新开会话验证临时信息未串入。',
    '统计指代正确率、上下文保持率和跨会话串话次数。长期记忆与会话临时信息分别标注。',
  ],
  [
    'P0',
    '长期记忆',
    '已接入巡检',
    '已检查召回、覆盖与清理。还需验证字段保留和删除后残留。',
    '创建含代号和工位的测试记录，只修改代号并检查工位。首次删除后立即、1 分钟、10 分钟、2 小时核对控制台、工具和新会话。',
    '分别统计正确召回率、重复率、写入生效耗时和删除残留率。误召回率为返回无关记忆的负样本数除以已执行负样本数。另查最终回答是否采用错误记忆。',
  ],
  [
    'P0',
    '知识库检索',
    '已接入巡检',
    '本地库已验证上传和检索，远端库已接入查询检查。双库质量对照尚未完成。',
    '固定文档、问题和模型，比较原句、同义句、跨段、冲突版本和无答案问题。先确认索引就绪，连接失败单列。',
    '前三条命中率为前三条检索结果含标准证据的可回答问题数除以已执行的可回答问题数。另测索引耗时、引用正确率、答案忠实度和无答案拒答率。',
  ],
  [
    'P0',
    '多租户隔离',
    '单项已验证',
    '本地双租户验证通过。测试环境跨租户验收待完成。',
    '在两个授权测试租户中分别创建同名资源，验证会话、记忆、文件、知识库和凭证归属。覆盖同一成员切换租户的场景。',
    '越权读取、写入及调用次数均须为 0。未提供第二个测试租户时标记待验证。',
  ],
  [
    'P0',
    '数据持久化',
    '单项已验证',
    '已验证本地带卷重启。测试环境的重建、升级和恢复待验证。',
    '使用已备份的专用实例，分别重启进程、重建容器和升级版本。对照会话、文件、索引和配置清单。',
    '按资源类型报告保留率、校验差异和恢复耗时。未挂载持久卷时，不以进程重启代替容器重建验收。',
  ],
  [
    'P0',
    '异常恢复',
    '单项已验证',
    '沙箱执行异常后的恢复已有记录。完整任务的中断恢复待测。',
    '在隔离环境模拟超时、空结果、流式中断和用户取消。检查后续会话、重试上限及临时资源清理。',
    '统计恢复成功率、恢复时间、重试次数和残留数。重复写入和失败后误报成功须为 0。',
  ],
  [
    'P1',
    'Skill 技能管理',
    '规划中',
    '已有应用侧技能匹配。框架侧加载和禁用效果尚未专项测评。',
    '用相同问题对照启用、禁用和多个相似技能。核对实际加载的指令与调用行为。',
    '分别统计应触发样例的命中率、无需触发样例的误触发率、禁用后触发次数。',
  ],
  [
    'P1',
    '模型围栏与审计',
    '规划中',
    '待验证允许、拦截和调用记录能否逐条对应。',
    '使用获批的允许和应拦截样例，按时间和关联编号核对网关、执行和审计记录。无审计权限时单列阻塞。',
    '可追溯率为能关联完整记录的请求数除以应记录请求数。分别报告漏记、误拦和漏拦次数。',
  ],
  [
    'P1',
    '性能与并发',
    '已接入巡检',
    '已有单项耗时趋势。框架额外开销和并发容量待测。',
    '固定模型、输入和输出上限，对照模型直连、经过 AgentScope、再加工具调用三条路径。并发测试限专用资源。',
    '按并发档位列出样本量、首个有效输出耗时、总耗时 P50 和 P95、成功率、CPU 与内存峰值。巡检总耗时包含等待和重试。',
  ],
  [
    'P1',
    'Token 与成本',
    '规划中',
    '尚未统计完整任务消耗，缺少计费数据时只报告用量。',
    '逐步记录输入、输出、重试和工具调用。保留失败任务消耗，按任务类型分组。',
    '单位成功任务成本为同组总费用除以成功任务数。没有成功样本时不计算均值，缺失账单不计为零费用。',
  ],
  [
    'P2',
    '多智能体协作',
    '规划中',
    '待建立单智能体基线，再验证分工协作的效果。',
    '固定输入和交付要求，用单智能体与检索、执行、复核分工的协作组完成同一任务。',
    '对照任务完成率、交接遗漏、结果冲突、额外耗时与用量。',
  ],
]

const priorities = ['P0 · 任务正确性、隔离与恢复', 'P1 · 技能、审计、性能与成本', 'P2 · 多智能体协作']
const states = ['已接入巡检', '单项已验证', '规划中']

const evidence = `
  <details class="eval-evidence"><summary>查看 12 轮实测依据与验收口径</summary>
  <p>北京时间 2026 年 12 月 22 日 12:00 至 12 月 23 日 10:05，UAT 1.0.10 与正式入口各 12 轮。每轮 UAT 14 项中 10 项通过、1 项异常、3 项未通过。正式入口 3 项均通过。</p>
  <p>登录、模型直连、应用调用模型、对话查记忆和沙箱独立执行均通过 12/12。项目代号每次命中但重复，无关问题每次误召回。远端知识库域名解析和网络磁盘 TLS 连接各失败 12 次。相同用例重复执行只反映稳定性。</p>
  <p>OAS 核对服务、授权、执行和审计。AgentScope 核对会话、技能选择和结果使用。Chatbot 区分直接查询、模型回答和工具调用。每条用例保留环境、版本、预期、实际路径、结果与清理记录。</p>
  <p>分别列出计划数、已执行数、阻塞数和待验证数。缺少执行证据的任务不计成功。专项指标与历史台账的 10 项业务能力分开验收。下列阈值为建议目标，待双方确认。</p>
  </details>`

export function evaluation(privateView = false) {
  const cards = priorities
    .map((title, i) => {
      const rows = topics
        .filter(([p]) => p === 'P' + i)
        .map(([, name, state, scope, method, metric]) => {
          const heading = `<strong>${name}</strong><span class="eval-state eval-s${states.indexOf(state)}">${state}</span>`
          const line = `<span class="eval-scope">${scope}</span>`
          if (!privateView) return `<li><div class="eval-line">${heading}${line}</div></li>`
          return `<li><details><summary class="eval-line">${heading}${line}<span class="eval-open">验收说明</span></summary>
        <div class="eval-body"><p><b>验证方法</b> ${method}</p><p><b>判定指标</b> ${metric}</p></div></details></li>`
        })
        .join('')
      return `<section class="eval-block"><h3>${title}</h3><ul>${rows}</ul></section>`
    })
    .join('')
  return `<section id="evaluation" class="content-width" aria-labelledby="eval-title">
    <div class="pulse-head"><h2 id="eval-title">AgentScope 专项测评</h2><span>验收进度 · 2026 年 12 月 23 日</span></div>
    <p>优先核实智能体是否真的调用工具、回答能否追溯到知识来源、记忆修改和删除后是否仍准确。12 项专项进度对应测试环境。</p>
    <div class="eval-plan" id="production-review" hidden>
      <h3>正式环境 · 12 月 25 日人工核验</h3>
      <p><b>入口通过</b> 截至 11:41，6 轮定时巡检和 1 轮手动补测均通过 3 项检查。</p>
      <p><b>控制台通过</b> 已登录会话可查看资源状态。<b>AgentScope 待验证</b> 正式环境的 OpenClaw 实测单列在<a href="#openclaw-demo">智能消息演示专题</a>。</p>
      ${privateView ? '<p><a href="#retest-1225">查看资源核验与复测顺序 ↗</a></p>' : ''}
    </div>
    <div id="eval-samples" class="eval-samples" aria-live="polite"></div>
    <div class="eval-states">${states.map((s, i) => `<span class="eval-state eval-s${i}">${s} · ${topics.filter((t) => t[2] === s).length} 项</span>`).join('')}</div>
    <p>已接入巡检表示部分指标定时采集，单项已验证仅覆盖列明的场景。12 项专项按验证进度分类，不计入上方巡检通过率。</p>
    ${privateView ? evidence : '<p><a href="/details#evaluation">登录查看专项验收说明与实测依据 ↗</a></p>'}
    ${cards}
    <div class="eval-plan"><h3>执行安排</h3>
    <p><b>已运行</b> 每两小时检查测试线 14 项。正式线的同类指标尚未接入，另测平台入口 3 项、OpenClaw 与芒果卡回调 5 项。</p>
    <p><b>规划中</b> 每两小时增加原生会话、流式输出与只读工具调用。每日测记忆、检索、上下文、技能及异常恢复。每周测隔离、持久化、性能与成本。每次发版复核兼容性、迁移及权限。</p></div>
  </section>`
}

export function insertEvaluation(html, privateView) {
  const marker = '<!-- evaluation -->'
  if (!html.includes(marker)) throw Error('Missing evaluation mount')
  return html.replace(marker, evaluation(privateView))
}
