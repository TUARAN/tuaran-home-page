const element = (id) => document.getElementById(id)
async function read(path, method = 'GET') {
  const response = await fetch(path, { method, redirect: 'error', signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw Error()
  return response.json()
}
read('/api/visit', 'POST')
  .then(({ pv, uv }) => {
    element('visits').textContent =
      '累计浏览量（PV）' + pv.toLocaleString() + '　累计访客（UV）' + uv.toLocaleString()
  })
  .catch(() => {
    element('visits').textContent = '累计访问量暂时不可用'
  })

window.mountMonitor({
  endpoint: '/api/status',
  origin: () => '自动巡检',
  scope: (prod) =>
    prod ? '正式环境 · 与测试线逐项对照。另测 OpenClaw、芒果卡回调和平台入口。验签通过不代表消息送达。' : '测试环境 UAT · 应用、模型和平台能力联调。',
  uat: {
    应用与模型: {
      image: ['应用运行', '健康检查通过'],
      login: ['应用登录', '会话已建立'],
      directModel: ['模型直连', '回复符合预期'],
      model: ['应用调用模型', '返回有效内容'],
      chat: ['对话查记忆', '召回符合预期'],
      knowledge: ['知识库', '命中预期内容'],
    },
    沙箱与存储: {
      sandbox: ['沙箱运行', '执行结果符合预期'],
      release: ['沙箱释放', '已确认释放'],
      disk: ['网络磁盘', '查询通过'],
    },
    记忆质量: {
      project: ['项目记忆', '召回符合预期'],
      drink: ['偏好记忆', '召回符合预期'],
      negative: ['无关问题过滤', '未命中无关内容'],
      custom: ['自定义记忆更新', '更新与清理通过'],
      fact: ['事实记忆更新', '更新与清理通过'],
    },
  },
  production: {
    正式站公开入口: {
      portal: ['平台首页', '页面可访问'],
      script: ['主脚本', '资源可读取'],
      style: ['样式表', '资源可读取'],
    },
  },
})

window.addEventListener('DOMContentLoaded', () => {
  const directory = document.querySelector('.directory')
  const toggle = element('menu-toggle')
  const links = [...directory.querySelectorAll('nav a')]
  const targets = links.map(link => element(link.hash.slice(1)))
  const compact = matchMedia('(max-width: 860px)')

  function expand(open) {
    toggle.setAttribute('aria-expanded', String(open))
    toggle.textContent = open ? '收起目录' : '目录'
  }
  toggle.addEventListener('click', () => expand(toggle.getAttribute('aria-expanded') !== 'true'))
  directory.addEventListener('click', event => {
    if (event.target.closest('a')) expand(false)
  })
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      expand(false)
      toggle.focus()
    }
  })
  document.addEventListener('click', event => {
    if (toggle.getAttribute('aria-expanded') === 'true' && !directory.contains(event.target)) expand(false)
  })
  compact.addEventListener('change', () => expand(false))

  let current = 0
  let pending = false
  function update() {
    pending = false
    const threshold = compact.matches ? 100 : 52
    let index = Math.max(0, targets.findLastIndex(target => target.getBoundingClientRect().top <= threshold))
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      // Short final sections can share the same scroll position on tall screens.
      const selected = links.findIndex(link => link.hash === window.location.hash)
      index = selected >= 0 && targets[selected].getBoundingClientRect().top >= 0 ? selected : targets.length - 1
    }
    if (index === current) return
    links[current].removeAttribute('aria-current')
    links[index].setAttribute('aria-current', 'location')
    current = index
  }
  function schedule() {
    if (pending) return
    pending = true
    requestAnimationFrame(update)
  }
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  window.addEventListener('hashchange', schedule)
  new ResizeObserver(schedule).observe(document.querySelector('main'))
  update()
})
