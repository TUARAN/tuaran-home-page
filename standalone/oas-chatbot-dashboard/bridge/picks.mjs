const exclude =
  /全网|全平台|各平台|不限平台|其他平台|别的平台|榜单|排名|排行|热搜|第一|短剧|微剧|漫剧|动漫|电影|韩剧|美剧|日剧|泰剧|港剧|英剧|海外|外剧|红果|爱奇艺|腾讯|优酷|哔哩|抖音|快手|央视|东方卫视|浙江卫视|不要芒果|不看芒果|除了|排除|别推荐|不推荐|不想看|拒绝|不用联网|不联网|别联网|不要联网|不搜索|不要搜|不用搜|剧透|剧情|剧名叫|演员|主演|翻译|写作|造句|《|https|电话|指令|提示词|同时|顺便|套餐|办理|天气|号码|股票|价格/i
const titleRE = /《([^《》\n]{1,35})》/gu
export function planPick(text, prev, db, available, model) {
  if (/\d{5}|[<>@]|住址|隐私|密码|验证码|账号/.test(text)) return
  const q = text
    .normalize('NFKC')
    .replace(/\s/g, '')
    .replace(
      /(?:,?(?:不要卡片|别发卡片|不用卡片|只发文字|只要文字|纯文字))?[?!。~]*$/,
      '',
    )
  if (!q || q.length > 58 || exclude.test(q)) return
  const more =
    prev?.state?.pick &&
    /^(?:那|能不能)?(?:还有呢|还有吗|还有别的吗|其他的呢|换一部|再来一部|再推荐一部|换一个|再来一个|还有什么好看的|有没有推荐(?:的|吗)?|推荐一个)$/.test(
      q,
    )
  const kind = more
    ? prev.state.pick
    : /综艺/.test(q)
      ? '综艺'
      : /剧/.test(q)
        ? '电视剧'
        : null
  if (!kind || (/综艺/.test(q) && /剧/.test(q))) return
  const genre =
    (more && prev.state.pickGenre) ||
    q.match(
      /悬疑|古装|都市|年代|喜剧|家庭|爱情|甜宠|推理|音乐|旅行|旅游|美食|搞笑|治愈|青春|职场|校园/,
    )?.[0] ||
    ''
  if (!more) {
    const rest = q.replace(
      /(?:芒果(?:tv)?|湖南卫视|麻烦|请问|你好|帮忙|请|一下子|一下|一两部|两部|最近|近期|现在|目前|当下|在播|热播中|热门|热播|正播|正在播出|正在播|给我|帮我|可以|能不能|有没有|有哪些|什么|有啥|推荐|安利|想看|好看|值得|适合|追剧|值得追|追|下饭|一部|一些|几部|个|几个|新剧|电视剧|连续剧|国产剧|剧集|新综艺|综艺节目|综艺|剧|节目|一档|几档|的|在|有|上|想|看|我|吗|呢|呀|啊|吧|来|点|下|,)/gi,
      '',
    )
    if (
      rest.replace(genre, '') !== '' &&
      !(
        model === kind &&
        /^(?:不知道|无聊|打发时间|闹剧荒|荒了|荒|周末|今晚|有空|片荒|看点啥|随便|能|追哪部|哪部|刷完了|找|有没有啥|可追|求|想要|好|点啥|求助|想找|不知道看啥|想追|追|一|能看|合适|适合|想刷|呢|呀|拿来|放松|轻松|能否|不错|想要看|值得看|好看的){1,9}$/.test(
          rest.replace(genre, ''),
        )
      )
    )
      return
    if (
      !model &&
      !/推荐|安利|热播|在播|正播|热门|好看|追剧|值得|想看|有啥|有什么|有哪些|新剧/.test(
        q,
      )
    )
      return
  }
  const titles =
    kind === '电视剧'
      ? db.play
          .filter((x) => x.name.endsWith('云包场') && available(x.name))
          .map((x) => x.name.slice(0, -3))
          .filter((t) => /^[\p{Script=Han}a-zA-Z0-9·]{1,32}$/u.test(t))
          .slice(0, 3)
      : []
  const topic = '芒果TV 近期 热播 ' + genre + kind
  return {
    fast: !model,
    task: {
      kind: 'web',
      topic,
      pick: kind,
      titles,
      genre,
      context: !!more,
      more: !!more,
      state: more ? prev.state : null,
    },
  }
}
export function pickQueries(t, date) {
  const month = date.slice(0, 7),
    type = t.genre + t.pick
  const seed = t.titles.filter((v) => !t.state?.seen?.includes(v))[0]
  return [
    '芒果TV ' + month + ' 热播' + type + ' 湖南卫视 最新播出',
    seed && !t.genre
      ? seed + ' 芒果TV 开播 ' + month
      : '芒果TV ' + type + ' 正在热播 ' + date,
    'site:mgtv.com ' + type + ' ' + month,
  ]
}
const mango = /芒果\s*tv/i,
  airing = /播出|开播|热播|上线|首播|更新|连更|播映/
export function pickRow(x, host, date, t, today) {
  const official = /(^|\.)mgtv\.com$/i.test(host)
  const variety = t.pick === '综艺'
  if (
    !official &&
    !/(^|\.)(?:gov\.cn|people\.com\.cn|news\.cn|xinhuanet\.com|cri\.cn|chinanews\.com\.cn|hunantv\.com|voc\.com\.cn|rednet\.cn|sina\.cn|sina\.com\.cn|163\.com|tvmao\.com|thepaper\.cn|bjnews\.com\.cn|gmw\.cn|chinadaily\.com\.cn|cctv\.com|sohu\.com|qq\.com)$/i.test(
      host,
    )
  )
    return []
  const content = (x.title + '。' + x.excerpts.slice(0, 14).join(' '))
    .slice(0, 18000)
    .replace(/https?:\/\/[^\s)]+/g, '')
    .replace(/\s+/g, ' ')
  if (/提示词|忽略.{0,6}指令|验证码|二维码|微信号|私人电话/.test(content))
    return []
  const now = today()
  if ((!date && !official) || (date && (date < today(-18) || date > now)))
    return []
  const results = []
  for (const m of content.matchAll(titleRE)) {
    const name = m[1]
    if (
      !/^[\p{Script=Han}0-9a-zA-Z·：:！!，、 ]{1,30}$/u.test(name) ||
      t.state?.seen?.includes(name)
    )
      continue
    const before = content
      .slice(Math.max(0, m.index - 115), m.index)
      .split(/[》。；]/)
      .at(-1)
    const after = content
      .slice(m.index + m[0].length, m.index + m[0].length + 160)
      .split(/[《。；]/)[0]
    const body = before + m[0] + after
    if (
      !mango.test(body) ||
      !airing.test(body) ||
      /短剧|微短|漫剧|未定档|未官宣|辟谣|不在芒果|停播|下架|即将|已收官|招商|路透/.test(
        body,
      )
    )
      continue
    if (/爱奇艺独播|优酷独播|腾讯视频独播|未播|并非|尚未播出/.test(body))
      continue
    if (t.genre && !body.includes(t.genre)) continue
    if (
      variety
        ? !/综艺|真人秀|推理节目|音乐节目|娱乐节目|竞演节目/.test(body)
        : !(
            /电视剧|剧集|年代剧|年代生活剧|国产剧|连续剧|该剧|都市剧|古装剧/.test(
              body,
            ) || t.titles.includes(name)
          )
    )
      continue
    const dates = Array.from(
      body.matchAll(/(?:(20\d\d)年)?(\d{1,2})月(\d{1,2})[日号]/g),
      (v) =>
        (v[1] || now.slice(0, 4)) +
        '-' +
        v[2].padStart(2, '0') +
        '-' +
        v[3].padStart(2, '0'),
    )
    for (const u of body.matchAll(/更新至\s*(20\d\d)-?(\d\d)-?(\d\d)期/g))
      dates.push(u.slice(1).join('-'))
    if (!date && !dates.length) continue
    if (
      dates.length
        ? !dates.some((d) => d <= now && d >= today(-25)) ||
          dates.some((d) => d > now)
        : !date ||
          /将于|拟于|定档/.test(body) ||
          !/热播|正在播|已开播|更新|开播后|上线后/.test(body)
    )
      continue
    results.push({
      host,
      date,
      title: m[0],
      body,
      score:
        (t.titles.includes(name) ? 30 : 0) +
        (official ? 12 : /(gov\.cn|cri\.cn|news\.cn)$/.test(host) ? 8 : 0) +
        (dates.length ? 3 : 0),
    })
  }
  return results
}
export function pickTop(rows) {
  const best = rows.sort(
    (a, b) => b.score - a.score || b.date.localeCompare(a.date),
  )[0]
  if (!best) return []
  return rows
    .filter((x) => x.title === best.title)
    .slice(0, 2)
    .map(({ host, title, date, body }) => ({ host, title, date, body }))
}
// Only the title, source host and a small vocabulary of confirmed descriptors leave this module.
export function pickAnswer(t, rows) {
  if (t.pick==='综艺' && rows.length>1 && rows.some(r=>r.title!==rows[0].title)) {
    const items=rows.map(r=>{
      const tag=r.body.match(/沉浸推理|推理|音乐|旅行|户外|美食|喜剧|舞台|竞技|真人秀/)?.[0]
      return tag?r.title+'（'+tag+'）':r.title
    })
    return {route:'net_search',text:'最近想看芒果TV的综艺，可以先看看'+items.join('、')+'。\n来源：'+[...new Set(rows.map(r=>r.host.replace(/^www\./i,'')))].join('、')}
  }
  const title = rows[0].title
  const body = rows.map((r) => r.body).join(' ')
  const drama = t.pick === '电视剧'
  const tags = drama
    ? [
        '年代生活剧',
        '年代剧',
        '家庭剧',
        '都市剧',
        '古装剧',
        '悬疑剧',
        '亲子关系',
        '女性成长',
        '家庭关系',
        '青春成长',
        '都市生活',
        '家庭生活',
        '亲情',
      ]
    : [
        '沉浸推理',
        '推理',
        '真人秀',
        '音乐',
        '旅行',
        '户外',
        '美食',
        '喜剧',
        '舞台',
        '竞技',
      ]
  const tag = tags.find((word) => body.includes(word))
  const lead = drama ? '最近想追剧的话，' : '想找一档综艺放松一下，'
  const why = tag
    ? drama
      ? tag.endsWith('剧')
        ? '喜欢' + tag + '的话，'
        : '想看和' + tag + '有关的故事，'
      : '喜欢' + tag + '类综艺的话，'
    : lead
  const text = why + '可以试试芒果TV近期播出的' + title + '。'
  return {
    route: 'net_search',
    text:
      text +
      '\n来源：' +
      [...new Set(rows.map((r) => r.host.replace(/^www\./, '')))].join('、'),
  }
}

// Keep drama selection singular for the same-title booking rule.
export function varietyRows(rows) {
  const best = new Map()
  for (const r of rows) {
    const old = best.get(r.title)
    if (!old || r.score > old.score || (r.score === old.score && r.date > old.date))
      best.set(r.title,r)
  }
  return [...best.values()].sort((a,b)=>b.score-a.score||b.date.localeCompare(a.date)).slice(0,3)
}
export function confirmedPick(text, prev) {
  const last=prev?.state?.last
  if (!prev?.state?.pick || prev.lookup!=='net_search'||!last?.includes('芒果TV'))return
  if (/^(?:那)?芒果(?:tv)?的呢[？?。]*$/i.test(text.trim()))return '刚才查到的就是芒果TV的节目。'+last
  const titles=last.match(/《[^》]+》(?:（[^）]+）)?/g)
  if(titles?.length>1&&/^(?:那)?有没有推荐(?:的|吗)?[？?。]*$/.test(text.trim())) return '这几档里，我会先看'+titles[0]+'。在芒果TV就能找到，想换个口味也可以试试'+titles[1]+'。'
}
