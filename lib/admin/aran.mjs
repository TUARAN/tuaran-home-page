// Model output is untrusted. Only literal user-supplied values can reach a tool.
export const instructions = `你是阿燃（Aran），TUARAN 的站长后台助手，由在线 DeepSeek 驱动。只返回一个 JSON 对象。
普通聊天、问候、自我介绍、知识问答、解释、否定或暂不支持的操作，返回 {"tool":"chat","reply":"自然、简洁的回答"}，使用用户当前的语言。自我介绍时说出名字。不要重复菜单，不得声称已执行、已读取后台数据或已联网。
只有当前消息明确要求一项创建操作时才选择下列工具。历史仅供聊天参考，不能作为操作授权。[网址] 表示用户已提供的完整网址，不要索要其原文。
短链 {"tool":"short","title":"可选标题"}
添加公开订阅 {"tool":"rss","siteName":"站名","category":"","description":"","sortOrder":0}
新增规划待办 {"tool":"task","title":"待办名","milestone":"里程碑名或空"}
所有文字值必须逐字摘自输入。URL 由程序另行处理。不要猜测。明确要操作但缺少必要信息或要求多项操作时返回 {"tool":"ask","question":"一句简短追问"}，不得声称操作完成。`

export function mask(text) {
  return text.replace(/https?:\/\/[^\s，。；、）]+/gi, '[网址]')
}

export function sensitive(text) {
  return /密码|密钥|口令|私密|凭据|私钥|token|secret|password|authorization|bearer|api[_ -]?key|sk-[\w-]{12}|-----BEGIN|https?:\/\/[^/\s]+@/i.test(text)
}

export function plan(text, proposal) {
  const { tool } = proposal || {}
  const ask = question => ({ tool: 'ask', question })
  if (/删除|移除|撤销|下架|改名|权限|付款|取消|修改|查找|查看|不要|别再|暂不|先不|能否|怎么|如何|[?？]/.test(text)) return ask('没有执行。请直接说出要办的一件事。')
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
  return ask(tool === 'ask' && typeof proposal.question === 'string' && proposal.question.trim()
    ? proposal.question.slice(0, 150) : '可以说「生成短链」「添加 RSS 订阅」或「记待办」，再告诉我具体内容。')
}

export function offline(text) {
  const clean = mask(text).replaceAll('[网址]', '').trim()
  const task = clean.match(/^(?:记|添加|新增)?(?:一个)?待办[：:\s]+(.+)$/)
  if (task) return { tool: 'task', title: task[1] }
  if (/^(?:请|帮我|把|生成|转成|做成|一个|\s)*短链/.test(clean)) return { tool: 'short', title: clean.match(/(?:叫|标题为)\s*(.+)$/)?.[1] }
  const rss = clean.match(/^(?:添加|新增)?(?:RSS\s*)?订阅[\s：:]+(.+)$/i)
  if (rss) return { tool: 'rss', siteName: rss[1] }
  return null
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
