import { readFileSync } from 'node:fs'
import { marked } from 'marked'

// Build-time source for the authenticated view and its download.
const reportPath = process.env.OAS_CORPUS_REPORT
const report = reportPath ? readFileSync(reportPath, 'utf8').trim() : ''
export const inventory = readFileSync(new URL('./mango-inventory.md', import.meta.url), 'utf8')
  .replace('<!-- private-corpus-report -->', () => report)

export function renderInventory(privateView) {
  const overview = `<p class="inventory-summary">芒果卡智能体已接入 35 条业务问答和 18 个玩法，区分芒果卡主套餐与芒果包叠加包。8 项业务和 17 个玩法支持先发文字引导，再发卡片，其余内容以文字回复。</p>`
  return `<section class="content-width" id="mango-inventory" aria-labelledby="inventory-title">
    <div class="pulse-head">
      <h3 id="inventory-title">${privateView ? '能力支撑 · 服务、语料与原生接口清单' : '芒果卡智能体 · 当前对接的语料细节'}</h3>
      ${privateView
        ? '<a href="/mango-inventory.md" download="芒果卡智能体-服务语料与原生接口清单-20261229.md">下载完整清单（Markdown）↓</a>'
        : '<a href="/details#mango-inventory">登录查看接入和验证记录 ↗</a>'}
    </div>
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

export const docSync = `<div id="doc-checks" role="region" aria-labelledby="doc-check-title">
      <div class="pulse-head">
        <h3 id="doc-check-title">四份飞书文档同步</h3>
        <div class="doc-actions"><span>每 2 小时检查 · 北京时间</span>
          <button id="doc-sync-now" class="filter active" type="button" disabled>立即同步</button></div>
      </div>
      <p id="doc-sync-progress" role="status">正在连接同步服务…</p>
      <dl class="doc-clock">
        <div><dt>上次同步开始</dt><dd id="doc-last">读取中…</dd></div>
        <div><dt>下次同步计划（预计）</dt><dd id="doc-due">—</dd></div>
        <div><dt>距下次同步</dt><dd id="doc-countdown" role="timer">—</dd></div>
      </dl>
      <p id="doc-wait" role="status"></p>
      <p class="doc-advice">Mac 在任务启动后两小时再次抓取。手动同步会顺延下次计划。读取失败保留原基线，验收通过后仍需核对线上版本。</p>
      <h3 id="doc-plan">差异与开发计划</h3>
      <p id="doc-plan-time"></p>
      <div id="doc-plan-list">正在读取四份文档的最新计划…</div>
      <h3 id="doc-approval">变更审批 · 最新快照</h3>
      <p id="doc-decision-status" role="status">正在核对审批状态…</p>
      <div class="doc-grid doc-approval-grid" tabindex="0" role="region" aria-labelledby="doc-approval">
        <table class="test-table" aria-labelledby="doc-approval">
          <thead><tr><th scope="col">来源与快照</th><th scope="col">风险与状态</th><th scope="col">影响范围</th><th scope="col">建议与验收</th><th scope="col">操作与结果</th></tr></thead>
          <tbody id="doc-decisions"></tbody>
        </table>
      </div>
      <h3 id="doc-history">同步与开发记录</h3>
      <div class="filter-bar" id="doc-check-filters" role="group" aria-label="筛选同步记录">
        <button type="button" class="filter active" data-filter="all" aria-pressed="true">全部</button>
        <button type="button" class="filter" data-filter="changed" aria-pressed="false">有变化</button>
        <button type="button" class="filter" data-filter="review" aria-pressed="false">待评估 / 确认</button>
        <button type="button" class="filter" data-filter="tracking" aria-pressed="false">改造与验证</button>
        <button type="button" class="filter" data-filter="verified" aria-pressed="false">已验收</button>
        <button type="button" class="filter" data-filter="failed" aria-pressed="false">异常</button>
        <button type="button" class="filter" data-filter="published" aria-pressed="false">已上线</button>
      </div>
      <p id="doc-check-status" role="status">正在读取同步记录…</p>
      <div class="test-table-wrap" tabindex="0" role="region" aria-label="四份文档检查历史">
        <table class="test-table" aria-labelledby="doc-check-title">
          <thead><tr><th scope="col">检查时间</th><th scope="col">业务问答</th><th scope="col">玩法知识</th><th scope="col">对接需求</th><th scope="col">测评用例</th><th scope="col">后续跟踪</th><th scope="col">明细</th></tr></thead>
          <tbody id="doc-check-log"></tbody>
        </table>
      </div>
      <div class="doc-pages">
        <span id="doc-check-page"></span>
        <button type="button" class="filter" id="doc-prev" disabled>上一页</button>
        <button type="button" class="filter" id="doc-next" disabled>下一页</button>
      </div>
      <p>每行对照上次核验的快照。待确认的差异可能重复显示。B 为业务，P 为玩法，UB / UA 为通用封面。</p>
    </div>`
