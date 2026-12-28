export function search(rows, query, folder = '') {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter(row => {
    if (folder && !row.path.startsWith(folder + '/')) return false
    const text = [row.title, row.path, row.summary, row.body].join('\n').toLowerCase()
    return terms.every(term => text.includes(term))
  })
}

function reader(rows, find) {
  const $ = id => document.getElementById(id)
  const folders = new Set(rows.map(row => row.path.split('/')[0]))
  for (const folder of folders) $('folder').add(new Option(folder, folder))
  function render() {
    const query = $('query').value
    const results = find(rows, query, $('folder').value)
    $('count').textContent = results.length ? results.length + ' 份记录' : '没有匹配项，试试缩短关键词或切换目录。'
    $('list').replaceChildren()
    const term = query.trim().split(/\s+/)[0].toLowerCase()
    let offset = 0
    function append() {
      for (const row of results.slice(offset, offset + 40)) {
        const details = document.createElement('details')
        const label = document.createElement('summary')
        const body = document.createElement('pre')
        label.textContent = row.title + ' · ' + row.path
        const excerpt = document.createElement('p')
        const text = [row.summary, row.body].filter(Boolean).join('\n')
        const i = text.toLowerCase().indexOf(term)
        if (term && i >= 0) {
          const mark = document.createElement('mark')
          mark.textContent = text.slice(i, i + term.length)
          excerpt.append(text.slice(Math.max(0, i - 45), i), mark, text.slice(i + term.length, i + term.length + 80))
        } else excerpt.textContent = text.slice(0, 120)
        body.textContent = text || '仅有目录记录'
        details.append(label, body)
        $('list').append(excerpt, details)
      }
      offset += 40
      $('more').hidden = offset >= results.length
    }
    $('more').onclick = append
    append()
  }
  $('query').oninput = $('folder').onchange = render
  render()
}

export function offlinePage(rows) {
  const data = JSON.stringify(rows).replaceAll('<', '\\u003c')
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<title>离线资料检索</title>
<style>body{max-width:780px;margin:4vh auto;padding:0 18px;color:#183335;background:#fbfaf5;font:16px/1.7 system-ui}input,select,button{font:inherit;padding:8px;border:1px solid #809493;border-radius:6px;max-width:100%;box-sizing:border-box}input{width:65%}p{color:#506566;font-size:14px;margin-bottom:4px}details{border-bottom:1px solid #ccc;padding-bottom:12px;overflow-wrap:anywhere}summary{cursor:pointer;font-weight:600}pre{white-space:pre-wrap;font:inherit}mark{background:#ffe28e}</style>
<h1>离线资料检索</h1><input type="search" id="query" aria-label="搜索资料" placeholder="输入关键词，空格分隔"><select id="folder" aria-label="目录"><option value="">全部目录</option></select>
<p id="count" role="status"></p><main id="list"></main><button id="more" hidden>再显示 40 条</button>
<script>(${reader.toString()})(${data},${search.toString()})</script></html>`
}
