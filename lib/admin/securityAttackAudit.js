// 外部攻击面安全自查快照（只读代码审计，不含线上渗透）。
// 方法参考 Claude-BugHunter：recon → map → hunt → validate → report。
// 新一轮自查时追加/更新本文件，并改 ATTACK_AUDIT_UPDATED_AT。

export const ATTACK_AUDIT_UPDATED_AT = '2026-12-17'

export const ATTACK_AUDIT_SUMMARY = {
  title: '攻击面自查',
  scope: 'app/api 全部路由（约 200 条）、lib/auth、lib/db、lib/ledger、lib/pay、middleware.js，以及后台与公开的上传下载链路',
  method: '只读代码审计：枚举入口 → 按风险排序 → 逐条核对鉴权、注入、越权、签名与文件处理 → 对照代码复核；2026-12-17 追加 Cloudflare R2 控制台权限核对',
  conclusion: '未发现高危漏洞。2026-12-17 已修复付费工具包公开直链、下载接口 GET 跨站扣费和图床文件头校验/限频问题；私有桶均关闭 r2.dev 且未绑定自定义域名。其余为低危健壮性问题与纵深防御建议。',
}

// level: 高 / 中 / 低 / 提示；status: 待修 / 已修 / 接受
export const ATTACK_AUDIT_FINDINGS = [
  {
    level: '中',
    status: '已修',
    title: '付费工具包可绕过燃币直接下载',
    location: 'app/api/resources/deliver/route.js；lib/content/resourceCatalog.js；wrangler.toml:24',
    detail: '付费工具包（x-article-autopublisher、x-tweet-to-pdf、x-mutual-cleaner、2aran-desktop 等）原先放在公开桶 MEDIA，objectKey 是写死的固定路径，公开域名前缀 R2_PUBLIC_BASE 也在仓库里。任何人把两段拼起来就能不登录、不付费下载；付过费的人拿到的 302 地址也永不过期，可以随意转发。',
    fix: '2026-12-17：付费资源在目录中标记 storage=private，交付接口只从 PRIVATE_DOCUMENTS 读取并流式返回，不再 302 到公开 r2.dev；资源页下载改为 POST。待部署后清理公开桶内的旧对象。',
  },
  {
    level: '低',
    status: '已修',
    title: '下载接口的 GET 请求可被跨站触发扣燃币',
    location: 'app/api/resources/deliver/route.js；lib/auth/edgeSession.js:82',
    detail: '会话 Cookie 是 SameSite=Lax，跨站顶层跳转会带上它，攻击页可以让访客在不知情时为某个付费资源扣燃币。已解锁资源不重复扣费，每个资源最多被扣一次。',
    fix: '2026-12-17：扣费只接受 POST 并校验 Origin/Referer/Sec-Fetch-Site；GET 只服务已解锁用户；付费资源页下载按钮改为 POST 表单。',
  },
  {
    level: '低',
    status: '待修',
    title: '后台接口缺少中间件兜底鉴权',
    location: 'middleware.js；lib/admin/adminAuth.js',
    detail: '中间件只拦 /admin/* 页面，不覆盖 /api/admin/*。86 条后台接口目前都在首行调用 getOwnerOrReject，现状无缺口；但以后新增接口漏写一行，就会变成任何人可调。',
    fix: '在 middleware matcher 加 /api/admin/:path*，统一校验站长身份；共享密钥类接口（cloudflare-usage/collect、deepseek-tasks/local-sync）放白名单。',
  },
  {
    level: '低',
    status: '待修',
    title: '畸形 Cookie 可触发 500',
    location: 'lib/auth/edgeSession.js:73',
    detail: 'parseCookies 直接 decodeURIComponent，请求带 tuaran_session=% 时抛 URIError，中间件与多数接口返回 500。只影响可用性，失败即拒绝，不会绕过登录。',
    fix: '对每个 Cookie 值 try/catch，解码失败跳过该项。',
  },
  {
    level: '低',
    status: '待修',
    title: '限流 IP 回退读取可伪造的 X-Forwarded-For',
    location: 'lib/auth/abuseControls.js:79',
    detail: '缺 cf-connecting-ip 时改读 x-forwarded-for。经 Cloudflare 的请求始终带前者，生产风险很低；按 IP 限流也只是多层限流之一。',
    fix: '边缘环境只信任 cf-connecting-ip，不回退。',
  },
  {
    level: '低',
    status: '已修',
    title: '图床不校验文件头，可被当免费网盘',
    location: 'app/api/image-hosting/route.js；lib/site/hostedMediaSignatures.js',
    detail: '类型原先只看客户端上报的 file.type，任意字节伪装成 image/png 即可存入公开桶。白名单不含 SVG / HTML，且文件在独立 r2.dev 域名，不构成 XSS。',
    fix: '2026-12-17：上传增加 JPEG/PNG/GIF/WebP/AVIF/MP4/WebM/MOV 文件头校验；上传限额收紧为每用户每小时 10 次、每天 30 次、每 IP 每小时 20 次。',
  },
]

export const ATTACK_AUDIT_VERIFIED_SAFE = [
  { area: '会话签名', note: 'HS256 + 常量时间比对 + 校验 alg / typ / exp，无 alg:none 绕过。' },
  { area: '游客身份', note: '与正式会话同密钥签名，篡改即失效。' },
  { area: 'OAuth 登录', note: 'state 校验防 CSRF；X 走 PKCE S256；returnTo 严格防开放重定向。' },
  { area: '后台鉴权', note: '86 条后台接口逐方法调用 getOwnerOrReject；本地绕过需开发环境 + 显式变量，生产不可触发。' },
  { area: 'SQL 注入', note: '全库 .bind 参数化；动态片段来自固定白名单，表名经严格正则校验。' },
  { area: '越权访问', note: '通知、燃币、图床、工作台均以服务端会话 user.id 作用域，不接受客户端 userId。' },
  { area: 'SSRF', note: 'RSS 抓取只抓 D1 已登记的白名单地址，不是开放代理。' },
  { area: '支付回调', note: '签名校验 + 金额核对 + 状态幂等，失败不回显原因。' },
  { area: 'Webhook 与定时任务', note: 'HMAC 签名或共享密钥 + safeEqual，带过期与任务 ID 匹配。' },
  { area: '燃币账本', note: '扣减数额由服务端按 resourceKey 查规则计算，客户端无法指定金额。' },
  { area: '评论渲染', note: '用户内容走 React 文本转义；dangerouslySetInnerHTML 只用于站长自撰内容。' },
  { area: '文件 key 与路径', note: '上传 key 一律 crypto.randomUUID()，用户 ID 入路径前做字符清洗，无路径穿越或覆盖他人文件。' },
  { area: '私有文件隔离', note: 'NSFW、私密文档、数字人素材各用独立私有 binding，只有 MEDIA 配了公开基址。' },
  { area: '私有桶公网访问', note: '2026-12-17 核对 Cloudflare：NSFW_MEDIA、PRIVATE_DOCUMENTS、AVATAR_MEDIA、CONTENT_FEED、workbuddy-private、poemcn-content 均关闭 r2.dev 且未绑定自定义域名；MEDIA 公开只读，匿名 PUT/DELETE 返回 401。' },
  { area: '凭据泄露', note: '未发现硬编码密钥，统一走 env。' },
]

// 后台 / 公开上传下载链路逐条结论，由专项审计填充。
export const UPLOAD_DOWNLOAD_ROUTES = [
  { route: 'admin/articles/images', direction: '上传', auth: '站长', level: '安全', basis: '类型白名单、10MB 上限、key 为 UUID，articleId 先在库内核实' },
  { route: 'admin/private-documents', direction: '上传', auth: '站长', level: '安全', basis: '只收 PDF 并校验 %PDF- 文件头，20MB 上限，存私有桶' },
  { route: 'admin/private-documents/[id]', direction: '下载', auth: '站长', level: '安全', basis: 'nosniff、CORP、no-store，文件名已转义' },
  { route: 'admin/private-documents/notes', direction: '上传', auth: '站长', level: '安全', basis: '只收正文，长度与分享正文同一上限，id 仅接受 UUID' },
  { route: 'share/[slug]/file', direction: '下载', auth: '分享链接', level: '安全', basis: '文件 id 取自分享记录，不接受客户端路径；设密码时校验密钥哈希，响应 nosniff、no-store' },
  { route: 'admin/wallpapers', direction: '上传', auth: '站长', level: '安全', basis: '类型白名单、25MB 上限、key 为 downloads/<uuid>' },
  { route: 'admin/nsfw', direction: '上传', auth: '站长', level: '安全', basis: '类型白名单、50MB 上限，存私有桶 NSFW_MEDIA' },
  { route: 'admin/nsfw/[id]', direction: '下载', auth: '站长', level: '安全', basis: 'Content-Type 来自白名单，带 nosniff' },
  { route: 'admin/morning-greeting/assets/[id]', direction: '下载', auth: '站长', level: '安全', basis: '限定 key 前缀，带 nosniff' },
  { route: 'image-hosting', direction: '上传', auth: '登录用户', level: '安全', basis: '文件头签名校验、10MB 图片 / 50MB 视频上限、每用户每小时 10 次 / 每天 30 次、每 IP 每小时 20 次、删除属主校验' },
  { route: 'wallpapers', direction: '列表', auth: '公开', level: '安全', basis: '只返回已发布壁纸；未发布的 key 为随机 UUID' },
  { route: 'resources/deliver', direction: '下载', auth: '游客 / 用户', level: '安全', basis: '付费资源从 PRIVATE_DOCUMENTS 读取，流式返回并支持 Range；扣费仅接受 POST 且校验同源；GET 仅服务已解锁用户；公开桶只留免费资源' },
  { route: 'resources/aran-distributor-skill', direction: '下载', auth: '公开', level: '安全', basis: '静态生成的 Markdown，以附件下载' },
  { route: 'digital-human/assets/[id]/[kind]', direction: '下载', auth: '签名 / 属主', level: '安全', basis: 'HMAC 签名（上限 2 天、常量时间比较），result 校验属主' },
  { route: 'digital-human/jobs', direction: '上传', auth: '登录用户', level: '安全', basis: '类型白名单、5MB 上限、私有桶，每小时 1 次、每天 2 次' },
]

// 代码里看不出、需要到 Cloudflare 控制台核实的项。
export const ATTACK_AUDIT_PENDING_CHECKS = []
