import { readFileSync } from 'node:fs'
import { marked } from 'marked'

// Build-time source for the authenticated view and its download.
const reportPath = process.env.OAS_CORPUS_REPORT
const report = reportPath ? readFileSync(reportPath, 'utf8').trim() : ''
export const inventory = readFileSync(new URL('./mango-inventory.md', import.meta.url), 'utf8')
  .replace('<!-- private-corpus-report -->', () => report)

export function renderInventory(privateView) {
  const overview = `<p class="inventory-summary">芒果卡智能体已接入 34 条业务问答和 18 个玩法，区分芒果卡主套餐与芒果包叠加包。7 项业务和 17 个玩法支持先发文字引导，再发卡片，其余内容以文字回复。</p>`
  return `<section class="content-width" id="mango-inventory" aria-labelledby="inventory-title">
    <div class="pulse-head">
      <h3 id="inventory-title">${privateView ? '服务、语料与原生接口清单' : '芒果卡智能体 · 当前对接的语料细节'}</h3>
      ${privateView
        ? '<a href="/mango-inventory.md" download="芒果卡智能体-服务语料与原生接口清单-20261229.md">下载完整清单（Markdown）↓</a>'
        : '<a href="/details#mango-inventory">登录查看接入和验证记录 ↗</a>'}
    </div>
    ${privateView ? '<p><a href="/card-lab">打开 5G 消息卡片模拟器 ↗</a> · 仅预览，不下发</p>' : ''}
    ${privateView ? `<section id="doc-checks" aria-labelledby="doc-check-title">
      <h3 id="doc-check-title">飞书语料同步</h3>
      <p>每 2 小时检查一次 · 北京时间 · 最近 24 次。对照上次核验的文档快照，待确认项在处理前会持续显示。</p>
      <p>业务 B、玩法 P、通用封面 UB / UA。资费、权益、目录、封面与跳转变更先复核。文案和关键词评估后再验证。</p>
      <div id="doc-check-log">正在读取同步记录…</div>
    </section>` : ''}
    ${privateView ? renderChapters() : overview}
  </section>`
}

function renderChapters() {
  const [, ...chapters] = inventory.split(/^## /m)
  return chapters.map((chapter, index) => {
    const firstLine = chapter.indexOf('\n')
    return `<details${index === 2 ? ' open' : ''}${index === 0 ? ' id="mango-versions"' : ''}>
      <summary>${chapter.slice(0, firstLine)}</summary>
      <div class="inventory-body">${marked.parse(chapter.slice(firstLine))}</div>
    </details>`
  }).join('')
}
