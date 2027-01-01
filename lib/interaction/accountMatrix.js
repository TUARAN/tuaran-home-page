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
    focus: '技术作者 · 独立站长', project: 'interaction',
    bio: '矿工阿三，挖代码，也挖评论区。写技术书，做个人站，正在造大互动智能体。你在评论里追问的那一句，可能就是我下一篇的标题。',
  },
  {
    platform: 'x', handle: 'TuaranX', market: 'zh', name: '阿富算小账',
    focus: '两人生活 · 订阅账单', project: 'recharge',
    bio: '两个人过日子，房租好分，谁忘了关自动续费最难说。聊感情，也算小账。在东尼智充社做 ChatGPT 直充，先帮你算算值不值得续。',
  },
  {
    platform: 'x', handle: 'tuaran003', market: 'zh', name: '十三号搭子',
    focus: '创作者交友 · 联合选题', project: 'alliance',
    bio: '交朋友有个笨办法，先一起写点东西。我在博主联盟攒局。你有半篇草稿，我有半个选题，凑一桌？',
  },
  {
    platform: 'x', handle: 'DrBenjamin81269', market: 'zh', name: '阿灯又报错了',
    focus: '编程学习 · AI 工具实测', project: 'recharge',
    bio: '自学 AI 和 Web3，擅长把十分钟的教程敲成一晚上。报错和解法一起贴。学生预算怎么选 ChatGPT 套餐？我在东尼智充社算给你看。',
  },
  {
    platform: 'x', handle: 'DrBenjamin5102', market: 'zh', name: '阿柒看稿',
    focus: '创作者合作 · 产品评测', project: 'alliance',
    bio: '接评测先问一句，缺点也能写吗？在博主联盟帮技术博主和产品团队碰头。带上产品、预算和交稿日，省下三轮「在吗」。',
  },
  {
    platform: 'x', handle: 'mHCncHeboklldif', market: 'en', name: 'Lantern After Hours',
    focus: 'English · Culture & creators', project: 'alliance',
    bio: "I collect jokes that get lost in translation. Talking pop culture and writing across languages with Blogger Alliance. What's funny where you live?",
  },
  {
    platform: 'juejin', handle: '1521379823340792', name: '掘金安东尼', keepName: true,
    focus: '技术写作 · 前端与智能体', project: 'interaction',
    bio: '《程序员成长手记》作者，前端出身的 Agent 工程师。拿自己的站和大互动智能体做实验。文章里贴代码，评论区收作业，翻车了写续集。',
  },
  {
    platform: 'juejin', handle: '1549656962134619', name: '代码AI弗森', keepName: true,
    focus: '编程入门 · 模型对比', project: 'recharge',
    bio: '学生党，练变向，也练编程。同一道题丢给两个模型，谁能过测试就贴谁的代码。跟东尼智充社一起算，这个月的会员费花得值不值。',
  },
  {
    platform: 'xhs', handle: '68b313f9000000001901d07e', name: '掘金安东尼', keepName: true,
    focus: '创作日常 · 接稿经验', project: 'alliance',
    bio: '白天写代码，晚上改第八版标题。\n在博主联盟聊接稿、报价和改稿。\n产品方说「简单发一下」，我一般先问这单要改几次。',
  },
  {
    platform: 'csdn', handle: 'aifs2025', name: '代码AI弗森', keepName: true,
    focus: 'AI 编程 · 故障复现', project: 'interaction',
    bio: 'AI 写完就说「已修复」，我负责再跑一遍。拿大互动智能体拆真实 bug，贴报错、复现步骤和最后管用的那几行代码。',
  },
  {
    platform: 'csdn', handle: 'anthony1453', name: '掘金安东尼', keepName: true,
    focus: 'Agent 工程 · 技术评测', project: 'alliance',
    bio: 'Agent 工程师，写过《AI大模型的底层逻辑》。专拆从 Demo 到上线那段没人写进 README 的路。在博主联盟接技术评测，欢迎带可运行的项目来。',
  },
  {
    platform: 'zhihu', handle: 'c713c11cc0a78319d77fb47a1382e7d8', name: '立方算过了',
    focus: '工具选择 · 订阅答疑', project: 'recharge',
    bio: 'AI 会员值不值？按次算给你看。东尼智充社推广。',
  },
  {
    platform: 'toutiao', handle: 'ciygyjo0gblovxloq2ifo15hvnvf8uasjrsewkd_', name: '安东尼翻评论',
    focus: '读者来信 · 工具实操', project: 'interaction',
    bio: '程序员，爱翻评论区。用大互动智能体找出大家反复问的事，自己动手试一遍。你说卡在第三步，我就从第三步开始讲。',
  },
  {
    platform: 'github', handle: 'TUARAN', name: '涂阿燃 · Aran Tu',
    focus: '开源开发 · 浏览器扩展', project: 'interaction',
    bio: 'Agent 工程师，写 Chrome 扩展，维护大互动智能体。喜欢能跑的最小示例。要是 README 里的第三步跑不通，欢迎把报错贴进 Issue。',
  },
].map(row => Object.freeze(row)))

export function accountIdentity(platform, handle) {
  const key = String(handle || '').trim().replace(/^@+/, '').toLowerCase()
  return ACCOUNT_MATRIX.find(row => row.platform === platform && row.handle.toLowerCase() === key) || null
}
