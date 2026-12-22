// Kept self-contained for chrome.scripting.executeScript.
export function inspectPage(root = document, address = location.href) {
  const all = selector => Array.from(root.querySelectorAll(selector))
  const text = node => node?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 240) || ''
  const meta = name => all('meta').find(el =>
    (el.getAttribute('name') || el.getAttribute('property'))?.toLowerCase() === name
  )?.getAttribute('content')?.trim() || ''
  function resolve(value, base) {
    if (!value?.trim()) return ''
    try {
      const url = new URL(value, base || undefined)
      if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url.href
    } catch {}
    return ''
  }
  const base = resolve(root.querySelector('base[href]')?.getAttribute('href'), address) || address
  const canonical = all('link[rel]').filter(el => el.getAttribute('rel').toLowerCase().split(/\s+/).includes('canonical'))
  const preferred = resolve(canonical[0]?.getAttribute('href'), base)
  const host = address || preferred ? new URL(address || preferred).hostname : ''
  const headings = all('h1,h2,h3,h4,h5,h6').map(el => ({ level: Number(el.tagName[1]), text: text(el) }))
  const images = all('img')
  const links = all('a[href]').map(el => {
    const href = resolve(el.getAttribute('href'), base || preferred)
    if (!href) return null
    const domain = new URL(href).hostname
    return { href, text: text(el), kind: !host ? '未知' : domain === host ? '内链' : domain.endsWith('.' + host) ? '子域名' : '外链' }
  }).filter(Boolean)
  const body = root.querySelector('article') || root.querySelector('main') || root
  const lead = text(body.querySelector('p'))
  const types = []
  let invalid = 0
  for (const el of all('script[type="application/ld+json"]')) {
    try {
      for (const entry of [JSON.parse(el.textContent)].flat()) {
        for (const item of [entry, ...([entry?.['@graph']].flat())]) {
          for (const type of [item?.['@type']].flat()) if (typeof type === 'string') types.push(type)
        }
      }
    } catch { invalid++ }
  }
  return {
    address, title: text(root.querySelector('title')), description: meta('description'),
    keywords: meta('keywords'), robots: [meta('robots'), meta('googlebot')].filter(Boolean).join(', '),
    preferred, canonicalCount: canonical.length, headings, links, types, invalid,
    imageCount: images.length, missingAlt: images.filter(el => el.getAttribute('alt') == null).length,
    author: meta('author') || text(body.querySelector('[rel="author"]')),
    date: meta('article:modified_time') || meta('article:published_time') || body.querySelector('time[datetime]')?.getAttribute('datetime'),
    lead, structured: !!body.querySelector('ul li,ol li,table tr,dl dt'),
    sources: Array.from(body.querySelectorAll('a[href]')).map(el => resolve(el.getAttribute('href'), base || preferred))
      .filter(url => url && host && new URL(url).hostname !== host).length,
  }
}

export function audit(data, mode) {
  const { title, description, headings, links, types, invalid, lead, robots } = data
  const h1 = headings.filter(h => h.level === 1 && h.text)
  const sections = headings.filter(h => h.level === 2 && h.text)
  const checks = []
  function check(label, ok, evidence, fix) {
    checks.push({ label, ok: Boolean(ok), evidence: evidence || '未发现', fix })
  }
  if (mode === 'seo') {
    check('索引指令', !/\b(noindex|none)\b/i.test(robots), robots || '未发现 robots 或 googlebot 限制', '如希望收录，移除 noindex 或 none，并核对 HTTP 响应头。')
    check('网页标题', title, title, '在 head 中添加能概括主题的 title。')
    check('搜索摘要', description, description, '用 meta description 概括读者能获得的答案。')
    check('规范网址', data.canonicalCount === 1 && data.preferred, data.canonicalCount + ' 条 ' + data.preferred, '保留一个可解析的 canonical，建议使用完整网址。')
    check('主标题', h1.length === 1, h1.length + ' 个有文字的 H1', '建议用一个 H1 标明主主题。')
    check('标题层级', headings.length && headings.every((h, i) => h.text && h.level <= (headings[i-1]?.level || 0) + 1),
      headings.slice(0, 12).map(h => 'H' + h.level).join(' → '), '从 H1 开始逐级细分，补齐空标题。')
    if (data.imageCount) check('图片替代文本', !data.missingAlt, data.missingAlt + ' 张缺少 alt，共 ' + data.imageCount + ' 张', '为内容图片描述信息，装饰图保留空 alt。')
    check('站内导航', links.some(l => l.kind === '内链'), links.filter(l => l.kind === '内链').length + ' 条同主机链接', '填写原网址以解析相对路径，检查相关内容入口。')
  } else {
    check('主题识别', h1.length && title, [title,h1[0]?.text].filter(Boolean).join(' · '), '同时提供网页标题和可见主标题。')
    check('开头摘要', lead.length >= 30 && lead.length <= 200, lead, '建议用 30 至 200 字的首段直接回答核心问题。')
    check('分节提取', sections.length, sections.map(h => h.text).join(' / '), '用 H2 为每个独立问题标注小标题。')
    check('要点组织', data.structured, data.structured && '发现列表、定义或表格', '有步骤或对比时，用列表或表格组织信息。')
    check('署名', data.author, data.author, '标注作者，并用 author 元数据或署名链接标识。')
    check('时间线索', data.date && Number.isFinite(Date.parse(data.date)), data.date, '通过 time datetime 标注真实发布日期或更新时间。')
    check('正文来源', data.sources, data.sources + ' 条跨主机链接', '填写原网址，并为关键事实附上原始出处。')
  }
  check('结构化数据', types.length && !invalid, [types.join('、'), invalid && invalid + ' 段解析失败'].filter(Boolean).join(' · '), '核对 JSON-LD 语法及与内容匹配的 @type。')
  return checks.sort((a,b) => Number(a.ok) - Number(b.ok))
}

export function sampleReport(target, samples) {
  function normalize(raw) {
    const url = new URL(raw)
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) if (/^utm_/i.test(key)) url.searchParams.delete(key)
    return url.href
  }
  const goal = normalize(target)
  const rows = samples.filter(s => s.answer.trim() && s.question.trim() && s.platform.trim()).map(s => {
    const urls = new Set()
    for (const match of s.answer.matchAll(/https?:\/\/[^\s<>"'。，、；！？（）【】)\]]+/gi)) {
      try { urls.add(normalize(match[0].replace(/[.,;]+$/, ''))) } catch {}
    }
    return { platform: s.platform.trim(), question: s.question.trim(), hit: urls.has(goal), urls: [...urls] }
  })
  const hits = rows.filter(row => row.hit)
  return { rows, hits: hits.length, domains: [...new Set(rows.flatMap(row => row.urls.map(url => new URL(url).hostname)))],
    covered: new Set(hits.map(row => row.question)).size, questions: new Set(rows.map(row => row.question)).size }
}
