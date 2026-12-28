import { readFileSync } from 'node:fs'
import { marked } from 'marked'

// Build-time source for the authenticated view and its download.
export const inventory = readFileSync(new URL('./mango-inventory.md', import.meta.url), 'utf8')

export function renderInventory(privateView) {
  const overview = `<dl class="inventory-summary">
    <div><dt>已接入</dt><dd>已配置芒果卡智能体身份和手机短答规则。平台优先匹配关键词，未命中时由模型回答，通过空白模板回复。</dd></div>
    <div><dt>已归档</dt><dd>12 月 25 日的订阅号快照包含 3 组关键词、4 个模板和 2 条素材。尚未确认这些资料已导入智能体知识库。</dd></div>
    <div><dt>待补充</dt><dd>套餐资费、权益规则、升级条件和常见问答。用户套餐与升级资格查询尚未接入，资费和权益请以官方渠道为准。</dd></div>
  </dl>`
  return `<section class="content-width" id="mango-inventory" aria-labelledby="inventory-title">
    <div class="pulse-head">
      <h3 id="inventory-title">${privateView ? '服务、语料与原生接口清单' : '芒果卡智能体 · 当前对接的语料细节'}</h3>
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
