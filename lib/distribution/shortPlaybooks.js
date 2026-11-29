// 短文形态平台手册（platformId + mode=short）。与 DISTRIBUTION_PLAYBOOKS 长文手册并列。

export const DISTRIBUTION_SHORT_PLAYBOOKS = {
  juejin: {
    verifiedAt: '2026-11-29',
    mode: 'short',
    entry: 'https://juejin.cn/pin',
    login: '页面弹出登录框，或右上角出现「登录」按钮，就是未登录。',
    steps: [
      '打开沸点发布入口（首页侧栏「沸点」→ 输入框，或任务入口 URL）。确认编辑器为空；已有内容时按安全规则先问站长。',
      '任务 `variants.juejin.text` 整段填入沸点输入框（contenteditable / textarea）；用 `input` 事件回读字数，不要用 `innerHTML` 捷径。',
      '含 `#话题` 时从任务 tags 就近生成，回车点选联想；图片类 media 若有则走编辑器上传，纯文本任务可跳过。',
      '点「发布」前核对正文与任务一致；发布后按「核对」在沸点流或个人主页查匹配片段（无独立标题时用正文前 20 字匹配）。',
    ],
    snippets: [
      {
        label: '写入沸点（evaluate 单对象）',
        code: "const el = document.querySelector('[contenteditable=\"true\"], textarea');\nif (el) {\n  const text = body;\n  if (el.isContentEditable) el.textContent = text;\n  else el.value = text;\n  el.dispatchEvent(new Event('input', { bubbles: true }));\n}",
      },
    ],
    verify:
      '在 https://juejin.cn/pin 或个人沸点列表按正文前 20–40 字匹配；编辑器页未点发布不能记 published。',
    success:
      '沸点详情 URL 形如 `https://juejin.cn/pin/<id>` 或在列表中可打开的沸点链；`articleUrl` 填该读者链。',
  },
  twitter: {
    verifiedAt: '2026-11-29',
    mode: 'short',
    entry: 'https://x.com/compose/post',
    login: '跳到 x.com/i/flow/login 或出现「Sign in」，就是未登录。',
    steps: [
      '打开发推编辑器。使用 `variants.twitter.text`（须 ≤280 字含可选原文链）；超长时任务已截断，不要再改写。',
      '聚焦发帖框后 `page.keyboard.type` 或粘贴纯文本；Premium 长帖不在本手册范围，先问站长。',
      '核对字数环/预览与任务一致后点「Post」。',
    ],
    snippets: [],
    verify:
      '发布后跳转 `https://x.com/<账号>/status/<id>` 或在个人时间线见到该段文字。',
    success:
      '任务台 `articleUrl` 填 `/status/<id>` 完整链；勿把 `/compose/post` 当已发布。',
  },
  zhihu: {
    verifiedAt: '2026-11-29',
    mode: 'short',
    entry: 'https://www.zhihu.com/',
    login: '跳到 www.zhihu.com/signin，就是未登录。',
    steps: [
      '首页或创作入口打开「写想法」。编辑器空白时填入 `variants.zhihu.text`。',
      '想法不支持长文 blockquote 作者介绍；勿粘 `authorIntroHtml`。',
      '可配图：media 有图时上传第一张；纯文字任务跳过。',
      '点「发布想法」，等待跳转或列表出现。',
    ],
    snippets: [],
    verify: '在个人主页「想法」列表按正文片段匹配；仍在编辑页不算 published。',
    success: '想法详情链 `https://www.zhihu.com/pin/<id>` 或列表给出的公开 URL。',
  },
  weibo: {
    verifiedAt: '2026-11-29',
    mode: 'short',
    entry: 'https://weibo.com/',
    login: '跳到登录页或发文要求登录，就是未登录。',
    steps: [
      '首页「说说你的新鲜事」或等价发帖框。填入 `variants.weibo.text`。',
      '外链图需上传到微博图床；任务 media 有图时下载后走上传，不要用未转存外链。',
      '点「发送」后按核对查个人主页时间线。',
    ],
    snippets: [],
    verify: '个人主页时间线出现该正文片段；草稿箱仅有则为 draft。',
    success: '微博详情 `https://weibo.com/<uid>/<mid>` 或前台可见 permalink。',
  },
  toutiao: {
    verifiedAt: '2026-11-29',
    mode: 'short',
    entry: 'https://mp.toutiao.com/profile_v4/weitoutiao/publish',
    login: '跳到 mp.toutiao.com/auth/page/login，就是未登录。',
    steps: [
      '微头条发布页。标题可不填；正文用 `variants.toutiao.text`（任务已按约 500 字裁剪）。',
      '勿勾选同步成长文；与长文「头条图文」任务互斥。',
      '点发布后在微头条列表查「审核中」或已发布。',
    ],
    snippets: [],
    verify: '在 mp 微头条管理列表按正文片段匹配；仅草稿箱为 draft。',
    success: '列表中的微头条预览链或 `https://www.toutiao.com/w/<id>/` 类读者链。',
  },
}

export const DISTRIBUTION_SHORT_AGENT_PLATFORM_IDS = Object.keys(DISTRIBUTION_SHORT_PLAYBOOKS)