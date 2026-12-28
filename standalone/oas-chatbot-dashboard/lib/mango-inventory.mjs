import { readFileSync } from 'node:fs'
import { marked } from 'marked'

// Build-time source for the authenticated view and its download.
export const inventory = readFileSync(new URL('./mango-inventory.md', import.meta.url), 'utf8')

export function renderInventory(privateView) {
  const overview = `<div class="inventory-summary">
    <p><b>归档与语料</b>　12 月 25 日的 NAS 快照覆盖 2 个订阅号，每个 18 个页面。芒果卡有 3 组关键词、4 个模板和 2 条素材，尚未核实产品资料已导入知识库。</p>
    <p><b>原生接口</b>　已接入消息上行、模型对话和模板回复。平台受理后仍需核对发送状态与终端送达。</p>
    <p><b>优先补齐</b>　核对消息校验、单号码回执和发送记录，补充产品知识、用户套餐与升级资格查询。</p>
  </div>`
  return `<section class="content-width" id="mango-inventory" aria-labelledby="inventory-title">
    <div class="pulse-head">
      <h3 id="inventory-title">服务、语料与原生接口清单</h3>
      ${privateView
        ? '<a href="/mango-inventory.md" download="芒果卡智能体-服务语料与原生接口清单-20261228.md">下载完整清单（Markdown）↓</a>'
        : '<a href="/details#mango-inventory">登录查看六部分清单与下载 ↗</a>'}
    </div>
    ${privateView ? renderChapters() : overview}
  </section>`
}

function renderChapters() {
  const [, ...chapters] = inventory.split(/^## /m)
  return chapters.map((chapter, index) => {
    const firstLine = chapter.indexOf('\n')
    return `<details${index === 0 ? ' id="mango-versions"' : ''}>
      <summary>${chapter.slice(0, firstLine)}</summary>
      <div class="inventory-body">${marked.parse(chapter.slice(firstLine))}</div>
    </details>`
  }).join('')
}
