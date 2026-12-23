// /gpt ChatGPT 充值落地页的数据。价格按逍遥世界公开 /api/catalog 核对，改价时同步改 CHECKED_DATE。

export const GPT_PATH = '/gpt'
export const GPT_GO_PATH = '/gpt/go'
export const GPT_REFERRAL_URL = 'https://xiaoyaoshijie.com/r/E14D31'
export const GPT_CHECKED_DATE = '2026-12-23'

export const GPT_METHODS = [
  { name: 'iOS 美区礼品卡', need: '美区 Apple ID、礼品卡', pay: '礼品卡余额', bar: '中', risk: '礼品卡来源不明可能被锁 Apple ID' },
  { name: '虚拟信用卡', need: '海外虚拟卡、账单地址', pay: '外币扣款', bar: '高', risk: '卡段被拒、开卡与充值手续费' },
  { name: '代充卡密', need: '只要 ChatGPT 账号', pay: '支付宝', bar: '低', risk: '第三方渠道，存在风控可能' },
]

export const GPT_PLANS = [
  { title: 'ChatGPT Plus 卡密 · 128 元', body: '付款后在订单页和邮箱领取卡密，到兑换页提交 Session 并确认目标账号，自行完成充值，同一卡密可查进度。' },
  { title: 'ChatGPT Pro · 多档位', body: '提供 Pro 5×、20×、50× 等档位的卡密和直充，开放情况与价格以下单页为准。' },
  { title: '其他订阅', body: 'Gemini、Grok、X Premium 会员充值，以及美区 Apple ID 等账号服务。' },
]

export const GPT_STEPS = [
  '在逍遥世界选择「Plus 卡密」，支付宝付款。',
  '在订单页或邮箱复制卡密。',
  '打开订单里给出的兑换页面，输入卡密并核对套餐。',
  '按兑换页提示获取 Session，确认目标账号后提交。',
  '用同一卡密查询进度，处理中不要重复提交。',
  '完成后登录 ChatGPT，在设置里核对 Plus 订阅。',
]

export const GPT_FAQ = [
  { q: 'GPT 代充多少钱？', a: `截至 ${GPT_CHECKED_DATE}，逍遥世界的 ChatGPT Plus 卡密为 128 元，支付宝付款。Pro 等其他套餐按下单页实时价格为准。` },
  { q: 'GPT 代充需要提供账号密码吗？', a: '不需要。付款后在订单和邮箱领取卡密，到兑换页面按提示提交 Session、确认目标账号后自行充值，可用同一卡密查询进度。' },
  { q: 'GPT 代充会封号吗？', a: '代充属于第三方渠道，不在 OpenAI 官方支付体系内，存在被风控的可能。重要账号建议谨慎，登录时避免共享网络和频繁切换地区。' },
  { q: '代充多久到账？', a: '卡密付款确认后自动发放，兑换提交后在兑换页查询进度。处理中不要重复提交同一卡密，完成后登录 ChatGPT 核对订阅状态。' },
  { q: '国内开通 ChatGPT Plus 有哪些方式？', a: '常见三种：在 iOS 上用美区 Apple ID 加礼品卡订阅；用虚拟信用卡在网页端订阅；通过代充渠道购买卡密或直充。前两种需要自己准备海外账号或卡，代充门槛最低。' },
  { q: '出问题找谁？', a: '售后由逍遥世界负责，请通过原订单联系客服。' },
]
