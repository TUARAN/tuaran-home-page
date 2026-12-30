// Fixed coordinates keep the fork, join and text-only bypass visible at all widths.
export function cardFlow() {
  const parts = []
  function node(x, y, w, text, path = '', diamond = false) {
    const shape = diamond
      ? '<path d="M0 -46 L110 0 0 46 -110 0Z"/>'
      : '<rect x="' + -w / 2 + '" y="-21" width="' + w + '" height="42" rx="6"/>'
    parts.push(
      `<g data-lane="${path}" transform="translate(${x} ${y})">${shape}<text y="5">${text}</text></g>`,
    )
  }
  function arrow(d, path = '', label = '', x = 0, y = 0) {
    parts.push(
      `<g data-lane="${path}"><path class="flow-edge" d="${d}" marker-end="url(#card-end)"/>${label ? '<text class="flow-label" x="' + x + '" y="' + y + '">' + label + '</text>' : ''}</g>`,
    )
  }
  node(400, 28, 288, '手机上行 → OAS → OpenClaw 入站插件')
  arrow('M400 49 V76')
  node(400, 99, 264, '安全检查 · 会话识别 · 按需取上下文')
  for (const [i, label] of ['规则快查', '模型规划'].entries()) {
    const x = 280 + i * 240
    arrow(`M400 120 C400 144 ${x} 127 ${x} 155`)
    node(x, 178, 168, label)
    arrow(`M${x} 199 C${x} 224 400 209 400 236`)
  }
  node(400, 259, 226, '按任务核验请求与参数')
  ;['业务问答知识库', '玩法问答知识库', '联网检索', '通识问答'].forEach((label, i) => {
    const x = 100 + 200 * i,
      t = 352 + i * 32
    arrow(`M${t} 280 C${t} 310 ${x} 280 ${x} 319`)
    node(x, 342, 170, label)
    arrow(`M${x} 363 C${x} 406 ${t} 370 ${t} 417`)
  })
  node(400, 440, 200, '回答与卡片决策')
  arrow('M400 461 V495')
  node(400, 544, 0, '相关且有入口？', '', 'diamond')
  arrow('M290 544 C94 544 78 570 78 667 V975', 'text', '不需要', 78, 712)
  arrow('M428 579 C428 614 470 588 470 634', 'card fail', '需要', 495, 612)
  node(470, 657, 190, '选择单卡或多卡', 'card fail')
  ;['预制或实时文案', '按条目随机选图', '核验直达链接', '可选直达按钮'].forEach((label, i) => {
    const x = 221 + 163 * i,
      t = 431 + i * 26
    arrow(`M${t} 678 C${t} 722 ${x} 682 ${x} 735`, 'card fail')
    node(x, 758, 154, label, 'card fail')
    arrow(`M${x} 779 C${x} 831 ${t} 785 ${t} 837`, 'card fail')
  })
  node(470, 860, 184, '统一校验与组装', 'card fail')
  arrow('M438 881 C438 938 110 883 110 975', 'fail', '校验失败', 268, 919)
  arrow('M500 881 V975', 'card', '通过', 500, 931)
  node(94, 998, 152, '纯文字回答', 'text fail')
  node(500, 998, 174, '发送卡片消息', 'card')
  arrow('M94 1019 C94 1072 368 1022 368 1075', 'text fail')
  arrow('M500 1019 C500 1056 432 1036 432 1075', 'card')
  node(400, 1098, 254, '分段回执 → 消息审计')
  return `<div class="flow-options" role="group" aria-label="高亮处理路径">${['全部', '纯文字', '卡片', '校验失败'].map((s, i) => '<button type="button" data-flow="' + ['all', 'text', 'card', 'fail'][i] + '" aria-pressed="' + (i === 0) + '">' + s + '</button>').join('')}</div>
  <div class="flow-scroll" tabindex="0" aria-label="消息流转图，可横向滚动">
  <svg class="card-flow" viewBox="0 0 800 1130" role="img" aria-labelledby="flow-name flow-desc">
  <title id="flow-name">智能卡片编排能力（Card Orchestration）</title>
  <desc id="flow-desc">根据请求选择一条路径，规则快查或模型规划。按任务核验后，从业务、玩法、联网或通识取得答案。无需卡片或校验失败时回复文字，其余按条目从有效封面中随机选图，生成单卡或多卡并记录回执。</desc>
  <defs><marker id="card-end" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path fill="currentColor" d="M0 0 L7 3.5 0 7Z"/></marker></defs>
  ${parts.join('')}</svg></div>`
}
