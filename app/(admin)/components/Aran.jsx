'use client'

import { useEffect, useRef, useState } from 'react'
import { IconArrowUp, IconSparkles, IconX } from '@tabler/icons-react'
import { milestones, sensitive } from '../../../lib/admin/aran.mjs'

// Keep complete routes visible to the Pages build verifier.
const endpoints = new Map([
  ['aran', '/api/admin/aran'],
  ['planning', '/api/admin/planning'],
  ['planning/work-items', '/api/admin/planning/work-items'],
  ['x-replies', '/api/admin/x-replies'],
  ['engagement-bots', '/api/admin/engagement-bots'],
  ['festival-banners', '/api/admin/festival-banners'],
  ['rss-feeds', '/api/admin/rss-feeds'],
  ['short-links', '/api/admin/short-links'],
])

async function request(path, body, method = body ? 'POST' : 'GET') {
  const [tool, query] = path.split('?')
  const endpoint = endpoints.get(tool)
  if (!endpoint) throw Error('未注册的阿燃工具')
  const res = await fetch(query ? endpoint + '?' + query : endpoint, {
    method, cache: 'no-store', headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json()
  if (!res.ok || data.error) throw Error(data.error || '请求失败')
  return data
}

export default function Aran() {
  const [open, setOpen] = useState(false)
  const [log, setLog] = useState([])
  const [draft, setDraft] = useState('')
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  const provider = useRef('')
  const origin = useRef(null)
  const lock = useRef(false)
  const input = useRef(null)
  const list = useRef(null)

  useEffect(() => {
    function start({ detail }) {
      if (lock.current) return
      if ((draft.trim() || pending) && !window.confirm('放弃阿燃当前未完成的指令？')) return
      setOpen(true)
      setPending(null)
      origin.current = typeof detail === 'string' && detail.startsWith('工作事项') ? { privateWork: true } : detail?.context || null
      setDraft(typeof detail === 'string' ? detail : detail.prefix + ' ')
      input.current?.focus()
    }
    window.addEventListener('aran:start', start)
    return () => window.removeEventListener('aran:start', start)
  }, [draft, pending])
  useEffect(() => {
    if (open && !busy) input.current?.focus()
    if (list.current) list.current.scrollTop = list.current.scrollHeight
  }, [open, busy, log])

  function say(text, mine = false) {
    setLog(old => [...old.slice(-39), { text, mine }])
  }

  async function run(fn) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setPending(null)
    try {
      await fn()
    } catch (error) {
      say('未能确认结果，请核对记录后再试。' + error.message)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  async function save(path, body, result, method) {
    const data = await request(path, body, method)
    const message = result(data)
    if (!message) throw Error('缺少写入回执')
    say(message)
    window.dispatchEvent(new Event('aran:' + path.split('?')[0]))
  }

  function addTask(title, option) {
    return save('planning', {
      action: 'create-task', payload: { title, milestoneId: option.id, status: 'planned', priority: 'normal' },
    }, data => data.ok && '已记入「' + option.label + '」 · ' + title)
  }

  async function submit() {
    const line = draft.trim()
    if (!line || lock.current) return
    if (line === '取消') {
      origin.current = null
      setPending(null)
      setDraft('')
      say('已取消。')
      return
    }
    const context = origin.current
    const work = line.match(/^工作事项\s+(\d{4}-\d{2}-\d{2})\s+([^\n]+)\n?([\s\S]*)$/)
    if (context?.privateWork && !work) return say('请保留工作事项、日期和标题。')
    if (!work && sensitive(line)) return say('请勿在对话中输入凭据或私密正文。')
    const text = pending?.context && !line.startsWith('改为') ? pending.context + ' ' + line : line.replace(/^改为/, '')
    origin.current = null
    say(work ? '工作事项 · ' + work[1] : line, true)
    setDraft('')
    await run(async () => {
      if (work) {
        if (work[2].length > 200 || work[3].length > 2000) throw Error('标题限 200 字，说明限 2000 字')
        return save('planning/work-items', { workDate: work[1], title: work[2], details: work[3] },
          data => data.id && '已记入 ' + work[1] + ' 的工作清单。')
      }
      if (/^工作事项/.test(line)) {
        say('请按「工作事项 2026-12-27 标题」输入，说明可另起一行。内容不经过模型。')
        setDraft(line + ' ')
        return
      }
      if (/^X\s*回复/i.test(line)) {
        const match = line.match(/^X\s*回复\s+(\S+)(?:\s+([\s\S]+))?$/i)
        const replyText = match?.[2] || context?.replyText
        if (!match || !replyText) {
          say('请在「X 回复」后面写帖子链接或数字 ID，再空一格写回复内容。')
          setDraft(line + ' ')
          origin.current = context
          return
        }
        const source = match[2] ? 'manual' : context.replySource
        return save('x-replies', { action: 'create', targetUrl: match[1], replyText, source },
          data => data.task && '已保存待确认回复。请在 X 回复任务中核对后发布。')
      }
      if (line.startsWith('人设')) {
        const bot = line.match(/^人设\s+(\S+)\s+(\S+)\s+([\s\S]+)$/)
        if (!bot) {
          setDraft(line + ' ')
          return say('说说昵称、英文标识和语气，例如「人设 阿明 aming 喜欢举例，句子简短」。')
        }
        return save('engagement-bots', { displayName: bot[1], slug: bot[2], voicePrompt: bot[3], enabled: false },
          data => data.bot && '人设已保存，默认停用。')
      }
      if (line.startsWith('横幅 ')) {
        const title = line.slice(3).trim()
        const startAt = Date.now()
        const banner = { name: title, title, enabled: false, startAt, endAt: startAt + 7 * 86400000 }
        return save('festival-banners', { banner }, data => data.ok && '已保存停用草稿。请在节日横幅中核对排期和图片后启用。')
      }
      const rename = line.match(/^(?:把)?订阅\s+(.+?)\s*改名为\s*(.+)$/)
      const change = line.match(/^(删除|上架|下架)订阅\s+(.+)$/) || rename
      if (change) {
        const name = rename ? change[1] : change[2]
        const { feeds } = await request('rss-feeds')
        const matches = feeds.filter(feed => feed.siteName === name || feed.rssUrl === name)
        if (matches.length !== 1) return say('无法唯一定位订阅，请用完整订阅地址代替站名。')
        const { id, siteName, rssUrl } = matches[0]
        const patch = fields => save('rss-feeds', { id, ...fields }, data => data.ok && '订阅已更新。', 'PATCH')
        if (rename) return patch({ siteName: change[2] })
        say('确认' + change[1] + '订阅「' + siteName + '」？\n' + rssUrl)
        setPending({ confirm: () => change[1] === '删除'
          ? save('rss-feeds?id=' + encodeURIComponent(id), null, data => data.ok && '已删除订阅。', 'DELETE')
          : patch({ published: change[1] === '上架' }) })
        return
      }
      const remove = line.match(/^删除短链\s*([\w-]+)$/)
      if (remove) {
        const { items } = await request('short-links?q=' + encodeURIComponent(remove[1]))
        const item = items.find(row => row.code === remove[1])
        if (!item) return say('找不到这个短码。')
        say('删除后链接将失效。确认删除 ' + item.short + ' 吗？')
        setPending({ confirm: () => save('short-links?id=' + item.id, null, data => data.ok && '已删除短链。', 'DELETE') })
        return
      }
      if (/删除|移除|撤销|下架|修改|改名|权限|付款/.test(text)) return say('该操作尚未接入。删除短链请说「删除短链 短码」。')
      const entry = line.match(/^(方向|决策|里程碑|历史事件)[：:\s]+(.+)$/)
      if (entry) {
        const entity = { 方向: 'direction', 决策: 'decision', 里程碑: 'milestone', 历史事件: 'event' }[entry[1]]
        const snapshot = await request('planning?window=month')
        const { buildInitialPlanningForm, buildPlanningPayload, validatePlanningEditor } = await import('../admin/planning/planningUi')
        const create = link => {
          const form = buildInitialPlanningForm(entity, { title: entry[2] }, link, snapshot)
          const error = validatePlanningEditor(entity, form)
          if (error) throw Error(error)
          return save('planning', { action: 'create-' + entity, payload: buildPlanningPayload(entity, form) },
            data => data.ok && '已记录' + entry[1] + ' · ' + entry[2])
        }
        if (entity === 'direction' || entity === 'decision') return create({})
        if (entity === 'milestone' && context?.projectId) return create(context)
        const options = snapshot.projects.map(p => ({ id: p.projectId, label: p.name || p.projectId, link: { projectId: p.projectId } }))
        if (entity === 'event') {
          for (const [key, entityType] of [['directions','direction'], ['milestones','milestone'], ['tasks','task']]) {
            for (const row of snapshot[key]) options.push({ id: entityType + row.id, label: row.title, link: { entityType, entityId: row.id } })
          }
        }
        if (!options.length) return say('没有可以关联的记录。')
        say('把「' + entry[2] + '」关联到哪里？')
        setPending({ options, text, choose: option => create(option.link) })
        return
      }
      const { tool, ...args } = await request('aran', { text, providerId: provider.current })
      if (tool === 'provider') {
        say('选择本次会话使用的 Ollama 服务。选好后请再发送指令。')
        setPending({ options: args.options, choose: option => {
          provider.current = option.id
          setDraft(text)
          say('已选择 ' + option.label)
        } })
        return
      }
      if (tool === 'short') {
        return save('short-links', args, data => data.item?.short && (data.reused ? '已复用 ' : '已生成 ') + data.item.short)
      }
      if (tool === 'rss') {
        say('将公开订阅「' + args.siteName + '」\n' + [args.rssUrl, args.siteUrl, args.category, args.description, '排序 ' + args.sortOrder].filter(Boolean).join('\n'))
        setPending({ confirm: () => save('rss-feeds', args, data => data.ok && '已公开订阅。'), text })
        return
      }
      if (tool === 'task') {
        const options = milestones(await request('planning?window=month'), args.milestone)
        if (!options.length) return say('还没有可用的里程碑，请先在规划树中建立一个。')
        const target = options.find(option => option.id === context?.milestoneId)
        if (target && !args.milestone) return addTask(args.title, target)
        if (options.length === 1 && !args.milestone) return addTask(args.title, options[0])
        say('「' + args.title + '」记在哪个里程碑？')
        setPending({ options, title: args.title, text })
        return
      }
      say(args.question)
      setPending({ context: text })
    })
  }

  const button = 'rounded-full border px-3 py-1.5 text-xs hover:opacity-75'
  return <aside aria-label="阿燃助手" className="fixed bottom-4 right-4 z-[80] text-sm text-[var(--admin-ink)]">
    {!open ? <button onClick={() => setOpen(true)} className="flex items-center gap-2 rounded-full bg-[#234d42] px-4 py-3 font-semibold text-white shadow-lg">
      <IconSparkles size={18} />阿燃
    </button> : <section onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}
      className="flex h-[min(580px,calc(100dvh-2rem))] w-[min(390px,calc(100vw-2rem))] flex-col overflow-hidden rounded-3xl border bg-[var(--admin-surface)] shadow-2xl">
      <header className="flex items-center gap-2 border-b px-4 py-3">
        <IconSparkles size={20} /><strong className="mr-auto">阿燃</strong>
        <button disabled={busy} onClick={() => { origin.current = null; setLog([]); setDraft(''); setPending(null) }}>清空</button>
        <button aria-label="收起阿燃" onClick={() => setOpen(false)}><IconX size={20} /></button>
      </header>
      <div role="log" ref={list} className="flex-1 space-y-3 overflow-y-auto p-4">
        {!log.length && <div className="space-y-3">
          <h2 className="pt-6 text-xl font-semibold">今天想办什么？</h2>
          <p>给我一个网址生成短链，或告诉我要记的事。</p>
          {['生成短链 ', '订阅 ', '待办 ', '方向 ', '里程碑 ', '决策 ', '历史事件 ', 'X 回复 ', '人设 ', '横幅 ', '删除短链 '].map(value => <button key={value} className={button + ' mr-2'} onClick={() => { origin.current = null; setDraft(value); input.current.focus() }}>{value}</button>)}
        </div>}
        {log.map(({ text, mine }, i) => <div key={i} className={'w-fit max-w-[94%] whitespace-pre-wrap break-all rounded-2xl px-3 py-2 ' + (mine ? 'ml-auto bg-[#234d42] text-white' : 'bg-gray-500/10')}>{text}</div>)}
        {pending?.options?.map(option => <button key={option.id} className={button + ' mr-1'} onClick={() => run(() => pending.choose ? pending.choose(option) : addTask(pending.title, option))}>{option.label}</button>)}
        {pending?.confirm && <button className={button + ' mr-2'} onClick={() => run(pending.confirm)}>确认执行</button>}
        {pending?.text && <button className={button} onClick={() => { setDraft(pending.text); setPending(null) }}>改一下</button>}
        {pending && <button className={button} onClick={() => { setPending(null); say('已取消。') }}>取消</button>}
        {busy && <span>处理中…</span>}
      </div>
      <footer className="border-t p-3">
        {origin.current?.replyText && <p className="max-h-24 overflow-auto text-xs">待保存回复 · {origin.current.replyText}</p>}
        <div className="flex items-end gap-2">
          <textarea aria-label="告诉阿燃" ref={input} rows={2} disabled={busy} maxLength={3000} className="min-w-0 flex-1 resize-none rounded-xl bg-gray-500/10 p-3" value={draft} placeholder={origin.current?.replyText || '说说要做的事…'} onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }} />
          <button aria-label="发送" disabled={busy || !draft.trim()} className="rounded-full bg-[#234d42] p-2 text-white disabled:opacity-40" onClick={submit}><IconArrowUp size={18} /></button>
        </div>
        <p className="mb-0 mt-2 text-xs opacity-70">{draft.startsWith('工作事项') ? '工作事项不经过模型' : '指令可交给 Ollama 解析，请勿输入敏感信息。'}</p>
      </footer>
    </section>}
  </aside>
}
