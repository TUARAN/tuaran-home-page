'use client'

import Link from 'next/link'
import { useState } from 'react'
import { audit, inspectPage, sampleReport } from '../../../../tools/tony-audit/audit.mjs'

const exampleUrl = 'https://example.org/guides/coffee'
const exampleHtml = `<title>冷萃咖啡怎么做？</title>
<meta name="author" content="小林">
<link rel="canonical" href="${exampleUrl}">
<article>
<h1>冷萃咖啡怎么做？</h1>
<p>制作冷萃咖啡时，可以先用一份咖啡粉配十份冷水，在冰箱里浸泡十二小时后过滤，再按口味调整浓度。</p>
<h2>需要哪些材料？</h2>
<ul><li>咖啡粉 20 克</li><li>冷水 200 克</li></ul>
<img src="/coffee.jpg">
<a href="/guides">更多冲煮方法</a>
</article>`
const empty = { platform: '', question: '', answer: '' }
const field = 'w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:outline-offset-2'
const card = 'rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 dark:border-slate-700 dark:bg-slate-900'
const secondary = 'rounded-xl border border-current px-4 py-3 text-sm font-medium'
const muted = 'text-sm leading-6 text-slate-600 dark:text-slate-300'

function addressOf(value) {
  if (!value.trim()) return ''
  try {
    const url = new URL(value)
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url.href
  } catch {}
  throw new Error('请填写完整的 http 或 https 网页地址。')
}

function download(name, report) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }))
  link.download = name + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

function Samples({ address, questions }) {
  const [samples, setSamples] = useState([{ ...empty }])
  let target
  try { target = addressOf(address) } catch {}
  const result = target ? sampleReport(target, samples) : null
  const count = result?.rows.length || 0
  function update(i, key, value) {
    setSamples(samples.map((s, j) => i === j ? { ...s, [key]: value } : s))
  }
  return <section className={card}>
    <h2 className="text-2xl font-bold">AI 回答引用核对</h2>
    <p className={muted}>在上方填入目标网址。每次提问录入一份回答，连同来源网址一起粘贴。只统计完整样本，无需提供网页源码。</p>
    {questions.length > 0 && <p className="mt-4">可用这些问题抽测：{questions.join(' / ')}</p>}
    {samples.map((sample, i) => <fieldset key={i} className="mt-5 grid min-w-0 gap-3 sm:grid-cols-3">
      <legend className="mb-2 font-medium">样本 {i + 1}</legend>
      <input className={field} aria-label="平台" placeholder="平台，如千问" value={sample.platform} onChange={e => update(i, 'platform', e.target.value)} />
      <input className={field + ' sm:col-span-2'} aria-label="问题" placeholder="输入实际提问" value={sample.question} onChange={e => update(i, 'question', e.target.value)} />
      <textarea className={field + ' sm:col-span-3'} aria-label="回答" placeholder="粘贴回答和来源链接" value={sample.answer} onChange={e => update(i, 'answer', e.target.value)} />
      <button className="justify-self-start text-sm underline" onClick={() => setSamples(samples.length === 1 ? [empty] : samples.filter((_, j) => j !== i))}>移除样本</button>
    </fieldset>)}
    <button className={secondary + ' mt-4'} onClick={() => setSamples([...samples, empty])}>＋ 添加样本</button>
    <div className="mt-5 space-y-2 break-words" aria-live="polite">
      {count ? <>
        <h3 className="font-bold">链接命中 {result.hits}/{count} 份 · 问题覆盖 {result.covered}/{result.questions} · 来源域名 {result.domains.length} 个</h3>
        {result.rows.map((row, i) => <details key={i}><summary className="cursor-pointer">{row.hit ? '命中' : '未命中'} · {row.platform} · {row.question}</summary>{row.urls.join(' · ') || '未提取到网址'}</details>)}
        <button className={secondary} onClick={() => download('东尼GEO-引用样本', { target, ...result })}>下载引用报告</button>
      </> : <p>{target ? '等待完整样本' : '请先在上方填写有效网址'}</p>}
      <p className={muted}>仅比对明文网址，忽略锚点和 UTM 参数。问题按文字去重，任一回答命中即计入覆盖。短链、纯文字提及和实际引用语境需手动核实。</p>
    </div>
  </section>
}

function Report({ data, mode }) {
  const checks = audit(data, mode)
  const passed = checks.filter(item => item.ok).length
  return <section className={card + ' space-y-4 break-words'}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-bold" role="status">{passed} / {checks.length} 项通过</h2>
      <button className={secondary} onClick={() => download('东尼' + mode.toUpperCase(), { data, checks })}>下载 JSON 报告</button>
    </div>
    <p className={muted}>建议优先处理排在前面的待查项。规则仅反映当前标记，无法确认索引、排名或 AI 引用。</p>
    {checks.map(({ label, ok, evidence, fix }) => <div key={label} className="border-t border-slate-200 pt-4 dark:border-slate-700">
      <h3 className="font-bold"><span className={ok ? 'text-teal-600 dark:text-teal-300' : 'text-orange-700 dark:text-orange-300'}>{ok ? '通过' : '待查'}</span> · {label}</h3>
      <p className={muted}>{evidence}</p>
      {!ok && <p className="mt-1">{fix}</p>}
    </div>)}
    <details><summary className="cursor-pointer font-bold">标题大纲 · {data.headings.length}</summary>
      {data.headings.map((h,i) => <p key={i} style={{ marginLeft: (h.level-1)*12 }}>H{h.level} {h.text}</p>)}
    </details>
    {mode === 'seo' && <p className={muted}>关键词元数据 · {data.keywords || '未提供'}（仅展示）</p>}
    {['内链','子域名','外链','未知'].map(kind => {
      const items = data.links.filter(l => l.kind === kind)
      return items.length > 0 && <details key={kind}><summary className="cursor-pointer font-bold">{kind} · {items.length}</summary>
        {items.slice(0,100).map((l,i) => <p key={i} className={muted}>{l.text || '无文字'} · {l.href}</p>)}
        {items.length > 100 && '完整链接见下载报告'}
      </details>
    })}
  </section>
}

export default function Product({ mode }) {
  const geo = mode === 'geo'
  const [address, setAddress] = useState('')
  const [html, setHtml] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const primary = 'rounded-xl px-5 py-3 text-sm font-bold text-white ' + (geo ? 'bg-indigo-700' : 'bg-teal-800')
  function run(source, url) {
    setData(null)
    setError('')
    try {
      const address = addressOf(url)
      if (source.length > 2000000) throw new Error('源码超过 200 万字符，请截取正文和 head 后重试。')
      // Template content stays detached and inert, including scripts and remote images.
      const template = document.createElement('template')
      template.innerHTML = source
      if (!template.content.querySelector('*')) throw new Error('请粘贴 HTML 源码，或使用扩展直接检查当前网页。')
      setData(inspectPage(template.content, address))
    } catch (e) { setError(e.message) }
  }
  return <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 text-slate-900 dark:text-slate-100">
    <nav className="flex justify-between text-sm"><Link href="/tools">← 工具与下载</Link>
      <Link href={geo ? '/tools/tony-seo' : '/tools/tony-geo'}>切换到东尼{geo ? 'SEO' : 'GEO'} ↗</Link></nav>
    <header className={'grid gap-8 rounded-3xl p-7 text-white sm:p-12 md:grid-cols-[1.6fr_1fr] ' + (geo ? 'bg-gradient-to-br from-indigo-950 to-indigo-700' : 'bg-gradient-to-br from-teal-950 to-teal-700')}>
      <div>
        <p className="text-sm tracking-widest">{geo ? 'GEO 检测工具' : 'SEO 检测工具'}　/　浏览器本地运行</p>
        <h1 className="my-5 text-5xl font-bold sm:text-6xl">东尼{mode.toUpperCase()}</h1>
        <p className="max-w-md text-lg leading-8">{geo ? '你的文章被 AI 引用了吗？检查内容是否便于提取，再逐条核对回答里的原文链接。' : '发布前，找出影响搜索展示的页面问题。从索引指令到图片说明，每个待查项都有修改建议。'}</p>
        <div className="mt-7 flex flex-wrap gap-3"><a className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-slate-900" href="#check">在线检测 ↓</a>
          <a className={secondary} href="/downloads/tony-audit.zip" download>下载 Chrome 扩展</a></div>
      </div>
      <ol className="self-center rounded-2xl border border-white/30 bg-white/10 px-6">
        {(geo ? ['提取主题与摘要','核查署名、时间与出处','对比多平台引用样本'] : ['检查网页标题与摘要','梳理标题、图片与链接','导出逐项修复报告']).map((item,i) =>
          <li key={item} className="flex gap-4 border-b border-white/20 py-5 last:border-0"><span className="font-mono opacity-75">0{i+1}</span>{item}</li>)}
      </ol>
    </header>
    <details className={muted}><summary className="cursor-pointer font-medium">如何一键检测正在浏览的网页？</summary>
      解压下载包，打开 chrome://extensions，启用开发者模式，选择「加载已解压的扩展程序」。打开目标网页后点扩展图标，可切换 SEO 和 GEO。仅在点击时读取当前页，不上传内容。
    </details>
    <section id="check" className={card + ' scroll-mt-24 space-y-4'}>
      <h2 className="text-2xl font-bold">{geo ? '引用就绪度检查' : '页面源码检查'}</h2>
      <p className={muted}>在目标网页右键选择「查看网页源代码」，复制 HTML 到下方。网址仅用于解析链接{geo && '和核对引用'}，不会发起抓取。动态页面建议使用扩展。</p>
      <label className="block text-sm">原网页网址（可选）
        <input className={field + ' mt-2'} type="url" placeholder="https://example.org/article" value={address} onChange={e => { setAddress(e.target.value); setData(null); setError('') }} /></label>
      <label className="block text-sm">HTML 源码
        <textarea className={field + ' mt-2 font-mono'} rows={6} spellCheck={false} placeholder="<title>…</title>" value={html} onChange={e => { setHtml(e.target.value); setData(null); setError('') }} /></label>
      <div className="flex flex-wrap gap-3"><button className={primary} onClick={() => run(html,address)}>开始检测</button>
        <button className={secondary} onClick={() => { setAddress(exampleUrl); setHtml(exampleHtml); run(exampleHtml,exampleUrl) }}>载入示例并检测</button></div>
      {error && <p role="alert" className="text-red-600 dark:text-red-300">{error}</p>}
    </section>
    {data && <Report data={data} mode={mode} />}
    {geo && <Samples address={address} questions={data?.headings.filter(h => /[?？]$/.test(h.text)).slice(0,4).map(h => h.text) || []} />}
  </div>
}
