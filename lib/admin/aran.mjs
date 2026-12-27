// Model output is untrusted. Only literal user-supplied values can reach a tool.
export const instructions = `你是站长助手阿燃。只返回一个 JSON 对象，不使用 Markdown。仅处理明确的单一写入指令。
短链 {"tool":"short","title":"可选标题"}
添加公开订阅 {"tool":"rss","siteName":"站名","category":"","description":"","sortOrder":0}
新增规划待办 {"tool":"task","title":"待办名","milestone":"里程碑名或空"}
所有文字值必须逐字摘自输入。URL 由程序另行处理。不要猜测。遇到提问、否定、多个操作、不支持或缺少必要文字时返回 {"tool":"ask","question":"一句简短追问"}，不得声称操作完成。`

export function mask(text) {
  return text.replace(/https?:\/\/[^\s，。；、）]+/gi, '[网址]')
}

export function sensitive(text) {
  return /密码|密钥|口令|私密|凭据|私钥|token|secret|password|authorization|bearer|api[_ -]?key|sk-[\w-]{12}|-----BEGIN|https?:\/\/[^/\s]+@/i.test(text)
}

export function plan(text, proposal) {
  const { tool } = proposal || {}
  const ask = question => ({ tool: 'ask', question })
  if (/删除|取消|修改|查找|查看|不要|别再|暂不|先不|能否|怎么|如何|[?？]/.test(text)) return ask('没有执行。请直接说出要办的一件事。')
  const literal = key => {
    const value = proposal[key]
    if (value == null || value === '') return ''
    if (typeof value !== 'string' || !text.includes(value)) throw Error('请用原话说明名称。')
    return value.trim()
  }
  if (tool === 'task' && /待办|任务/.test(text)) {
    const title = literal('title')
    if (title) return { tool, title, milestone: literal('milestone') }
  }
  const urls = text.match(/https?:\/\/[^\s，。；、）]+/gi) || []
  if (tool === 'short' && /短链|缩短/.test(text)) {
    if (urls.length !== 1) return ask('请给我一个要缩短的完整网址。')
    return { tool, url: urls[0], title: literal('title') }
  }
  if (tool === 'rss' && /订阅|rss/i.test(text)) {
    const siteName = literal('siteName')
    if (!siteName || !urls.length || urls.length > 2) return ask('请告诉我站名和订阅地址，官网地址可放在第二个。')
    const sortOrder = Number(proposal.sortOrder || 0)
    if (!Number.isSafeInteger(sortOrder) || (sortOrder && !text.includes(String(sortOrder)))) return ask('排序值是多少？')
    return { tool, siteName, rssUrl: urls[0], siteUrl: urls[1] || '', category: literal('category'), description: literal('description'), sortOrder }
  }
  return ask(tool === 'ask' && typeof proposal.question === 'string' && /[?？]$/.test(proposal.question)
    ? proposal.question.slice(0, 150) : '可以说「生成短链」「添加 RSS 订阅」或「记待办」，再告诉我具体内容。')
}

export function offline(text) {
  const clean = mask(text).replaceAll('[网址]', '').trim()
  const task = clean.match(/^(?:记|添加|新增)?(?:一个)?待办[：:\s]+(.+)$/)
  if (task) return { tool: 'task', title: task[1] }
  if (/^(?:请|帮我|把|生成|转成|做成|一个|\s)*短链/.test(clean)) return { tool: 'short', title: clean.match(/(?:叫|标题为)\s*(.+)$/)?.[1] }
  const rss = clean.match(/^(?:添加|新增)?(?:RSS\s*)?订阅[\s：:]+(.+)$/i)
  if (rss) return { tool: 'rss', siteName: rss[1] }
  return { tool: 'ask', question: '模型暂时不可用。可以说「短链 网址」「订阅 站名 网址」或「待办 内容」。要办哪件事？' }
}

export function milestones(snapshot, name) {
  const active = snapshot.milestones.filter(item => !['completed','archived','cancelled'].includes(item.status))
  const matches = active.filter(item => item.title === name)
  return (matches.length ? matches : active).map(item => ({
    id: item.id,
    label: [snapshot.projects.find(p => p.projectId === item.projectId)?.name || item.projectId, item.title].join(' · '),
  }))
}

export function shareSettings(line) {
  const match = line.trim().match(/^(.*?)(?:[，,\s]*(?:有效期?|保留|开放)?\s*(\d+)\s*天)?$/)
  if (!match) throw Error('请用一行说明分享标题和有效天数。')
  const title = match[1].replace(/^(?:标题为|叫|标题[：:])\s*/, '').trim()
  const days = match[2] ? Number(match[2]) : null
  if (days !== null && (days < 1 || days > 3650)) throw Error('有效期需在 1 到 3650 天之间。')
  return { title, days }
}
