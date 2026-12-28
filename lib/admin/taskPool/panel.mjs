import { followups } from './followups.mjs'
import { blank, valid, schedule, prompt, groups, models, stages, effort } from './plan.mjs'
import { theme } from './theme.mjs'

const esc = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const options = (items, value) =>
  items.map((s) => '<option ' + (s === value ? 'selected' : '') + '>' + esc(s) + '</option>').join('')
const time = (n) =>
  new Date(n).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
const pct = (t) => t.size + ' · 约 ' + effort[t.size] + '%'
const priority = ['', '低', '中', '高']

export function deliveries(tasks) {
  const review = tasks.filter(t => t.stage === '待验收' && t.result.trim())
  const ready = tasks.filter(t => t.stage === '已准备')
  const running = tasks.filter(t => t.stage === '执行中')
  const linked = [], reports = []
  for (const t of review) {
    const url = t.result.match(/https:\/\/github\.com\/TUARAN\/tuaran-home-page\/pull\/[0-9]+\b/i)?.[0]
    if (url) linked.push({ ...t, url })
    else reports.push(t)
  }
  return { review, ready, running, linked, reports, authorized: ready.filter(t => t.auto).length }
}

export function deliveryText(tasks) {
  return deliveries(tasks).review.map(t => [t.title, t.group + ' · ' + t.stage, t.result].join('\n')).join('\n\n————\n\n')
}

export function deliveryPanel(tasks) {
  const { review, ready, running, linked, reports, authorized } = deliveries(tasks)
  const item = t => `<details class="delivery"><summary>${esc(t.title)}</summary>
    ${t.url ? `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">打开代码 PR</a>` : ''}
    <pre>${esc(t.result)}</pre>
    <button data-id="${esc(t.id)}" data-do="edit">处理验收</button></details>`
  return `<section class="deliveries" aria-label="交付清单">
    <div class="flex"><h2>待验收 · ${review.length}</h2>
    ${review.length ? '<button data-do="download-results">下载全部待验收正文</button>' : ''}</div>
    <p>标记执行中 ${running.length} · 已准备 ${ready.length} · 其中已授权自动执行 ${authorized}</p>
    <small>卡片状态不代表后台进程在线。已准备的任务尚未开始。</small>
    ${linked.length ? `<h3>附代码链接 · ${linked.length}</h3>${linked.map(item).join('')}` : ''}
    ${reports.length ? `<details><summary>报告与其他成果 · ${reports.length}</summary>${reports.map(item).join('')}</details>` : ''}
    </section>`
}

export function mount(host, local = false, onTasks) {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' })
  const $ = (s) => root.querySelector(s)
  let data,
    device,
    preview = false,
    stage = '全部',
    group = '全部分类',
    query = '',
    day = '',
    board = false,
    busy = false,
    disposed = false,
    timer
  root.innerHTML =
    '<style>' +
    theme +
    '</style><main>正在读取任务池…</main><dialog></dialog><div id="notice" role="status"></div>'
  function note(s) {
    clearTimeout(timer)
    $('#notice').textContent = s
    timer = setTimeout(() => ($('#notice').textContent = ''), 5000)
  }
  async function request(next) {
    if (busy || disposed) return
    busy = true
    try {
      const key = 'tony.pool.preview.v1'
      if (preview && next) {
        const current = JSON.parse(localStorage.getItem(key))
        if ((current?.revision ?? 0) !== next.revision) throw Error('已有更新，请刷新后重试')
        if (!valid(next)) throw Error('任务格式错误')
        localStorage.setItem(key, JSON.stringify({ ...next, revision: next.revision + 1 }))
      }
      const res = await fetch('/api/admin/task-pool', {
        method: next && !preview ? 'POST' : 'GET',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Tony-Pool': '1' },
        body: next && !preview ? JSON.stringify(next) : undefined,
      })
      let body = await res.json()
      if (!res.ok) throw Error(body.error || '保存失败，请检查登录状态')
      if (disposed) return
      preview = !local && body.preview === true
      if (preview) {
        body = JSON.parse(localStorage.getItem(key)) || body
        delete body.preview
        if (!valid(body)) throw Error('本机预览数据异常')
      }
      device = local ? body.device : { live: body.live || [] }
      delete body.live
      delete body.device
      const added = data && body.tasks.length > data.tasks.length
      data = body
      onTasks?.(body.tasks, (id, target, day) => {
        if (!id) return edit({ ...blank(), model: data.model, day })
        const task = data.tasks.find((x) => x.id === id)
        if (task) edit(target ? { ...task, stage: target, auto: false } : task)
      })
      if (next) {
        $('dialog').close()
        if (added && next.tasks[0]?.stage === '收集箱' && $('#idea')) $('#idea').value = ''
      }
      render()
      if (next) note('已保存')
    } catch (e) {
      if (disposed) return
      if (!data) $('main').textContent = e.message + '，请刷新页面重试'
      else if ($('dialog').open) $('#err').textContent = e.message
      else note(e.message)
    } finally {
      busy = false
    }
  }
  function save(t) {
    const tasks = data.tasks.some((x) => x.id === t.id)
      ? data.tasks.map((x) => (x.id === t.id ? t : x))
      : [t, ...data.tasks]
    if (!valid({ ...data, tasks })) return note('请核对任务与验收要求')
    request({ ...data, tasks })
  }
  function render() {
    const plan = schedule(data, device?.live)
    const w = plan.windows
    const next = plan.queue[0]
    const cards = data.model === 'Codex' ? followups(data) : []
    const idea = $('#idea')?.value || ''
    $('main').innerHTML =
      `<header><div><h1>${local ? '东尼任务池' : '任务储备'}</h1><small>${local ? '本机独立存储 · 自动执行' + (device.auto ? '已开启' : '已关闭') : preview ? '开发预览 · 仅当前浏览器保存' : '站长私有 · 云端保存 · 人工派发'}</small></div>
      <div class="flex">${local ? '<button data-do="auto">' + (device.auto ? '关闭自动调度' : '开启自动调度') + '</button>' : ''}<button data-do="reload">刷新</button><button data-do="export">导出</button><button data-do="import">导入任务</button><button data-do="add" class="primary">＋ 新任务</button></div></header>
      ${deliveryPanel(data.tasks)}
      <div class="grid"><section><div class="flex"><select aria-label="调度模型" id="model" style="color:#203435">${options(models, data.model)}</select><button style="color:#203435" data-do="quota">额度设置</button></div>
      <strong>${w.length ? Math.min(...w.map((x) => x.left)) + '%' : '—'}</strong> 剩余　/　保留 ${data.reserve}%
      <meter value="${w.length ? Math.min(...w.map((x) => x.left)) : 0}" max="100" aria-label="最少剩余额度"></meter>
      <small>${w.length ? plan.source + ' · ' + time(w[0].at) + '<br>' + w.map((x) => (x.minutes ? x.minutes / 60 + ' 小时窗口 · ' : '') + x.left + '% 剩余 · ' + time(x.reset) + ' 重置').join('<br>') : '尚无额度记录，请填写余量和下次重置时间。'}</small></section>
      <section><div class="flex"><h2>下一项建议</h2><small>${plan.reason}</small></div>
      ${next ? `<h2 style="margin:12px 0 4px">${esc(next.title)}</h2><p>${esc(next.goal)}</p><div class="flex" style="margin-top:12px"><button class="primary" data-do="start" data-id="${next.id}">手动开始</button><button data-do="copy" data-id="${next.id}">复制指令</button><small>预计可排 ${plan.queue.length} 项 · ${pct(next)}</small></div>` : '<p style="margin-top:14px">可先收集想法、补充验收条件，或切换模型查看排期。</p>'}</section></div>
      ${cards.length ? `<details><summary>可从报告继续开发 · ${cards.length} 项</summary><ul>${cards.map(t => `<li>${esc(t.title)}</li>`).join('')}</ul><button data-do="followups">加入已准备</button> <small>保留报告，不自动执行</small></details>` : ''}
      <div class="flex"><input id="idea" maxlength="160" placeholder="记下想法，回车存入收集箱" aria-label="想法" value="${esc(idea)}"><button data-do="quick">收集</button></div>
      <nav>${['全部', ...stages, '本轮排期'].map((s) => `<button aria-pressed="${s === stage}" data-stage="${s}">${s} ${s === '全部' ? data.tasks.length : s === '本轮排期' ? plan.queue.length : data.tasks.filter((t) => t.stage === s).length}</button>`).join('')}</nav>
      <div class="flex" style="margin-bottom:12px"><input id="search" aria-label="搜索" placeholder="搜索标题、要求、模型或成果" value="${esc(query)}">${local ? `<label class="flex">计划日<input aria-label="按计划日筛选" id="day" type="date" value="${day}"></label><button data-do="board">${board ? '列表' : '任务看板'}</button>` : ''}<select id="group" aria-label="分类">${options(['全部分类', ...groups], group)}</select></div>
      <article></article><footer>小、中、大任务暂估消耗 2、6、14 个百分点。排期仅供参考，实际用量可能更高。手动开始只更新状态。导入仅添加新任务，不覆盖同 ID 任务或授权自动执行。任务以当前任务池为准。</footer>`
    if (local)
      $('#day').onchange = (e) => {
        day = e.target.value
        list()
      }
    $('#model').onchange = (e) => request({ ...data, model: e.target.value })
    $('#group').onchange = (e) => {
      group = e.target.value
      list()
    }
    $('#search').oninput = (e) => {
      query = e.target.value
      list()
    }
    $('#idea').onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) quick()
    }
    list()
  }
  function list() {
    const items = stage === '本轮排期' ? schedule(data, device?.live).queue : data.tasks
    const filtered = items.filter(
      (t) =>
        (stage === '全部' || stage === '本轮排期' || stage === t.stage) &&
        (group === '全部分类' || t.group === group) &&
        (!day || day === t.day) &&
        [t.title, t.goal, t.result, t.model].join(' ').toLowerCase().includes(query.trim().toLowerCase()),
    )
    const row = (
      t,
    ) => `<div class="row"><div class="task"><small>${t.day ? t.day + ' · ' : ''}${t.group}　/　${t.stage}　·　${priority[t.priority]}优先级　·　${t.model}　·　${pct(t)}${t.auto ? '　·　已授权' : ''}</small><br><b>${esc(t.title)}</b><p>${esc(t.goal.slice(0, 150))}</p></div>
      <div class="actions" data-id="${t.id}"><button data-do="edit">${t.result ? '查看成果' : '编辑'}</button><button data-do="copy">复制指令</button>${t.stage === '已准备' ? '<button data-do="start">手动开始</button>' : ''}</div></div>`
    const groups = [
      ['待办', ['收集箱', '已准备']],
      ['处理中', ['执行中', '暂停']],
      ['验收与完成', ['待验收', '已完成']],
    ]
    $('article').innerHTML = board
      ? '<div class="board">' +
        groups
          .map(([name, states]) => {
            const col = filtered.filter((t) => states.includes(t.stage))
            return '<div><h2>' + name + ' · ' + col.length + '</h2>' + col.map(row).join('') + '</div>'
          })
          .join('') +
        '</div>'
      : filtered.map(row).join('') || '没有符合条件的任务。'
  }
  function quick() {
    const title = $('#idea').value.trim()
    if (!title) return
    day = ''
    stage = '收集箱'
    query = ''
    group = '全部分类'
    save({ ...blank(), id: crypto.randomUUID(), title, model: data.model })
  }
  function modal(title, fields, submit) {
    const d = $('dialog')
    d.innerHTML = `<form><h2>${title}</h2>${fields}<p id="err" role="alert" style="color:#ac3328"></p><div class="actions"><button type="button" data-do="cancel">取消</button><button class="primary">保存</button></div></form>`
    $('form').onsubmit = (e) => {
      e.preventDefault()
      submit(Object.fromEntries(new FormData(e.target)))
    }
    d.showModal()
  }
  function edit(t) {
    const select = (name, label, items, value) =>
      `<label>${label}<select name="${name}">${options(items, value)}</select></label>`
    modal(
      t.title ? '任务详情' : '新任务',
      `
      <label>标题<input name="title" maxlength="160" required value="${esc(t.title)}"></label>
      <div class="two">${select('stage', '阶段', stages, t.stage)}${select('group', '分类', groups, t.group)}
      ${select('model', '模型', models, t.model)}${select('size', '预计消耗', Object.keys(effort), t.size)}
      ${select('priority', '优先级', priority.slice(1), priority[t.priority])}</div>
      <label>计划开始日（北京时间，可选）<input name="day" type="date" value="${esc(t.day || '')}"></label>
      <label>指令、资料与验收标准<textarea name="goal" rows="4" maxlength="3000">${esc(t.goal)}</textarea></label>
      <label>成果、链接或暂停原因<textarea name="result" rows="4" maxlength="16000">${esc(t.result)}</textarea></label>
      ${local ? '<label class="flex"><input type="checkbox" name="auto" ' + (t.auto ? 'checked' : '') + '>允许本机 Codex 自动执行一次（仅已准备）</label><small>会将指令交给 Codex，可能消耗额度。仅授权可只读完成的公开代码与写作任务。还需开启顶部自动调度。</small>' : ''}`,
      (form) => {
        const task = {
          ...t,
          ...form,
          id: t.id || crypto.randomUUID(),
          priority: priority.indexOf(form.priority),
          auto: !!form.auto && form.stage === '已准备' && form.model === 'Codex',
        }
        if (!task.title.trim() || (['已准备', '执行中'].includes(task.stage) && !task.goal.trim()))
          return ($('#err').textContent = '请补充标题与验收要求')
        if (['待验收', '已完成'].includes(task.stage) && !task.result.trim())
          return ($('#err').textContent = '请先记录成果或交付链接')
        save(task)
      },
    )
  }
  function settings() {
    const live = data.model === 'Codex' && device?.live?.length
    const m = data.manual[data.model]
    modal(
      data.model + ' 额度设置',
      `<label>全局保留比例 %<input type="number" name="reserve" min="10" max="90" required value="${data.reserve}"></label>
      ${live ? '<p>使用 Codex 设备快照，两小时后过期。</p>' : `<label>当前剩余 %<input name="left" type="number" min="0" max="100" required value="${m?.left ?? ''}"></label><label>下次重置（本地时间）<input name="reset" type="datetime-local" required></label><small>手动记录仅用于推荐，两小时后需更新。</small>`}`,
      (f) => {
        const manual = { ...data.manual }
        if (!live) {
          const reset = new Date(f.reset).getTime()
          if (!(reset > Date.now())) return ($('#err').textContent = '请选择将来的时间')
          manual[data.model] = { left: Number(f.left), reset, at: Date.now() }
        }
        request({ ...data, reserve: Number(f.reserve), manual })
      },
    )
  }
  function loadFile() {
    const file = document.createElement('input')
    file.type = 'file'
    file.accept = '.json'
    file.onchange = async () => {
      try {
        if (file.files[0].size > 1500000) throw Error()
        const imported = JSON.parse(await file.files[0].text())
        if (!valid(imported)) throw Error()
        const ids = new Set(data.tasks.map((t) => t.id))
        const add = imported.tasks
          .filter((t) => !ids.has(t.id))
          .map((t) => ({ ...t, auto: false, stage: t.stage === '执行中' ? '暂停' : t.stage }))
        if (!add.length) return note('没有新任务')
        const next = { ...data, tasks: [...add, ...data.tasks] }
        if (!valid(next)) throw Error()
        if (confirm('添加 ' + add.length + ' 个新任务？')) request(next)
      } catch {
        note('文件格式错误或超过任务上限')
      }
    }
    file.click()
  }
  const click = async (e) => {
    const b = e.target.closest('button')
    if (!b || busy) return
    if (b.dataset.stage) {
      stage = b.dataset.stage
      render()
      return
    }
    const t = data.tasks.find((x) => x.id === b.closest('[data-id]')?.dataset.id)
    switch (b.dataset.do) {
      case 'followups': {
        const cards = followups(data)
        if (cards.length) await request({ ...data, tasks: [...cards, ...data.tasks] })
        break
      }
      case 'board':
        board = !board
        render()
        break
      case 'cancel':
        $('dialog').close()
        break
      case 'auto':
        if (
          !device.auto &&
          !confirm(
            '允许本机只读执行已单独授权的 Codex 任务？每次一项，间隔至少 30 分钟，需要新的额度快照。将消耗实际额度，保留线不能保证单次任务不超支。',
          )
        )
          break
        request({ ...data, toggleAuto: !device.auto })
        break
      case 'reload':
        request()
        break
      case 'add':
        edit({ ...blank(), day, model: data.model })
        break
      case 'quick':
        quick()
        break
      case 'quota':
        settings()
        break
      case 'edit':
        edit(t)
        break
      case 'start':
        save({ ...t, stage: '执行中', auto: false })
        break
      case 'copy':
        try {
          await navigator.clipboard.writeText(prompt(t))
          note('指令已复制')
        } catch {
          window.prompt('复制任务指令', prompt(t))
        }
        break
      case 'import':
        loadFile()
        break
      case 'download-results': {
        const link = document.createElement('a')
        link.download = '东尼任务池-待验收-' + Date.now() + '.txt'
        link.href = URL.createObjectURL(new Blob([deliveryText(data.tasks)], { type: 'text/plain;charset=utf-8' }))
        link.click()
        setTimeout(() => URL.revokeObjectURL(link.href), 1000)
        break
      }
      case 'export': {
        const a = document.createElement('a')
        a.download = '东尼任务池-' + Date.now() + '.json'
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      }
    }
  }
  root.addEventListener('click', click)
  request()
  const refresh = setInterval(() => {
    if (!$('dialog').open && !$('.deliveries details[open]') && !root.activeElement && !$('#idea')?.value) request()
  }, 60000)
  return () => {
    disposed = true
    clearInterval(refresh)
    clearTimeout(timer)
    root.removeEventListener('click', click)
    root.replaceChildren()
  }
}
