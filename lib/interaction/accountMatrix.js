// 站长公开账号的对外文案。身份只按平台和账号 ID 匹配，昵称不参与登录、排班或资料采集。
// keepName 标识沿用的昵称。简介可独立复制，主页链接单独填写。
export const ACCOUNT_PROJECTS = Object.freeze({
  interaction: { label: '大互动智能体', href: 'https://x.2aran.com/extension', action: '看插件怎么用' },
  alliance: { label: '博主联盟', href: 'https://blogger-alliance.cn/', action: '聊内容合作' },
  recharge: { label: '东尼智充社', href: 'https://gptplus.2aran.com/', action: '看直充套餐（推广）' },
})

export const ACCOUNT_MATRIX = Object.freeze([
  {
    platform: 'x', handle: 'tarsixseveneig1', market: 'zh', name: '矿工阿三', keepName: true,
    focus: '技术作家 · 独立站长', project: 'interaction',
    bio: '我就爱翻朋友的关注列表。翻着翻着，挖到你这儿来了。⛏️\n《大互动理论》是我提的，大互动智能体也是我做的。走出矿洞，一起浇朋友！',
  },
  {
    platform: 'x', handle: 'TuaranX', market: 'zh', name: '阿富算小账',
    focus: '两性生活 · 消费观察', project: 'recharge',
    bio: '房租可以 AA。下雨天绕路去接你，多出来那六公里怎么算？\n阿富，聊两个人过日子那点账。ChatGPT 直充找我，东尼智充社。',
  },
  {
    platform: 'x', handle: 'tuaran003', market: 'zh', name: '十三号搭子',
    focus: '交朋友 · 牵线搭桥', project: 'alliance',
    bio: '「你俩居然还不认识？」\n这句话说完，微信里通常会多一个三人群。\n博主联盟，攒局的十三。',
  },
  {
    platform: 'x', handle: 'DrBenjamin81269', market: 'zh', name: '阿灯又报错了',
    focus: '学生 · 自学 AI 和 Web3', project: 'recharge',
    bio: '老师说这一步大家都会，他就跳过了。\n我还在这一步。\n自学 AI 和 Web3，拿学生预算试模型。东尼智充社 · ChatGPT 直充',
  },
  {
    platform: 'x', handle: 'DrBenjamin5102', market: 'zh', name: '阿柒看稿',
    focus: '技术评测 · 约稿', project: 'alliance',
    bio: '错别字随便改。把「不好用」改成「有一定学习成本」，我不同意。\n博主联盟约稿找阿柒。产品、预算、交稿日，私信见。',
  },
  {
    platform: 'x', handle: 'mHCncHeboklldif', market: 'en', name: 'Lantern After Hours',
    focus: 'English · Pop culture', project: 'alliance',
    bio: 'I’m the friend who pauses the movie to explain the joke the subtitles missed. Send me one from home.\nBlogger Alliance · Culture & collabs',
  },
  {
    platform: 'juejin', handle: '1521379823340792', name: '掘金安东尼', keepName: true,
    focus: '前端工程师 · 技术作者', project: 'interaction',
    bio: '《程序员成长手记》作者，老前端。看见「发送成功」，习惯去 Network 里数一数到底发了几次。最近在做大互动智能体。',
  },
  {
    platform: 'juejin', handle: '1549656962134619', name: '代码AI弗森', keepName: true,
    focus: '学生 · 编程与模型实测', project: 'recharge',
    bio: '艾弗森晃过乔丹，AI 晃过我。\n还在上学，拿同一道题给几个模型做。谁过了隐藏用例，下个月就续谁。东尼智充社 · AI 会员实测',
  },
  {
    platform: 'xhs', handle: '68b313f9000000001901d07e', name: '掘金安东尼', keepName: true,
    focus: '程序员 · 技术博主接单', project: 'alliance',
    bio: '写过两本书，最难下笔的还是那句\n「您好，上个月的尾款……」\n在博主联盟，和同行聊报价、改稿、催款。',
  },
  {
    platform: 'csdn', handle: 'aifs2025', name: '代码AI弗森', keepName: true,
    focus: 'AI 编程 · Chrome 扩展', project: 'interaction',
    bio: '代码是 AI 写的，值班的是我。\n大互动智能体排障笔记。报错原文一字不改，方便下一个倒霉蛋搜到。',
  },
  {
    platform: 'csdn', handle: 'anthony1453', name: '掘金安东尼', keepName: true,
    focus: 'Agent 工程师 · 技术评测', project: 'alliance',
    bio: '《AI大模型的底层逻辑》作者。看 Agent 下单买冰箱，我就惦记一件事。超时重试，明天会不会送来两台？\n在博主联盟做技术评测，欢迎拿产品来试。',
  },
  {
    platform: 'zhihu', handle: 'c713c11cc0a78319d77fb47a1382e7d8', name: '立方算过了',
    focus: 'AI 订阅 · 消费决策', project: 'recharge',
    bio: 'AI 会员年付七折？先数数去年用了几个月。东尼智充社推广',
  },
  {
    platform: 'toutiao', handle: 'ciygyjo0gblovxloq2ifo15hvnvf8uasjrsewkd_', name: '安东尼翻评论',
    focus: '程序员 · 各行各业的见闻', project: 'interaction',
    bio: '我看头条爱往下翻。翻到一句「我就在这个厂上班」，才舍不得划走。\n我是安东尼，写代码的。做大互动智能体，想多认识几位行家。',
  },
  {
    platform: 'github', handle: 'TUARAN', name: '涂阿燃 · Aran Tu',
    focus: 'Open source · Browser extensions', project: 'interaction',
    bio: 'Building 大互动智能体, a Chrome extension for conversations across platforms. Send me a failing test and you’ve got my full attention.',
  },
].map(row => Object.freeze(row)))

export function accountIdentity(platform, handle) {
  const key = String(handle || '').trim().replace(/^@+/, '').toLowerCase()
  return ACCOUNT_MATRIX.find(row => row.platform === platform && row.handle.toLowerCase() === key) || null
}
