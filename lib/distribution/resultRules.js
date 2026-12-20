// 分发回报的服务端校验（#717）：成功态必须给成稿或收稿回执链接，未成功的平台要自主重试后才能收尾。
// 规则来自各平台手册「成功标志」里写明的“勿填”链接；手册更新时同步这里。

// 计入「成功」的结果；draft 不算，目标是每个平台一次发成。
export const SUCCESS_RESULT_STATUSES = ['published', 'reviewing']

// 「本轮不执行」（#897）：窗口计划不跑、手册未写、平台停发等。不算失败、不要求重试，
// 收尾时从完成率分母里剔除；但必须在 notes 写明原因。
export const SKIPPED_RESULT_STATUS = 'skipped'

// 未成功的平台至少回报这么多次（首次 + 自主重试）才允许收尾。
export const MIN_ATTEMPTS_BEFORE_GIVE_UP = 2

export function isSkippedResult(result) {
  return result?.status === SKIPPED_RESULT_STATUS
}

export function assertSkipReason({ status, notes }) {
  if (status === SKIPPED_RESULT_STATUS && !String(notes || '').trim()) throw new RangeError('SKIP_REASON_REQUIRED')
}

// 本轮实际执行的平台：剔除回报为「跳过」的平台（#897）。
export function executedPlatformIds(platformIds, results) {
  const skipped = new Set(results.filter(isSkippedResult).map((result) => result.platformId))
  return platformIds.filter((id) => !skipped.has(id))
}

// 收尾状态：跳过的平台不计入；其余全部成功为 done，一个都没有为 failed，其余为 partial。
// 全部平台都跳过说明这一单本轮没有执行，记为 cancelled。
export function summarizeJobStatus(platformIds, results) {
  const executed = executedPlatformIds(platformIds, results)
  if (platformIds.length && !executed.length) return 'cancelled'
  const succeeded = new Set(results.filter((result) => SUCCESS_RESULT_STATUSES.includes(result.status)).map((result) => result.platformId))
  const count = executed.filter((id) => succeeded.has(id)).length
  if (count === executed.length) return 'done'
  return count === 0 ? 'failed' : 'partial'
}

// 所有平台通用：编辑器、草稿、写作入口都不是成稿。
const COMMON_NON_FINAL = [
  { re: /\/edit(?:[/?#]|$)/i, label: '编辑页 /edit' },
  { re: /\/drafts?(?:[/?#]|$)/i, label: '草稿页 /draft' },
  { re: /#\/draft\//i, label: '草稿页 #/draft/' },
  { re: /\/compose(?:[/?#]|$)/i, label: '撰写页 /compose' },
]

// 各平台手册点名的非成稿链接。
export const PLATFORM_NON_FINAL_URLS = {
  juejin: [
    { re: /juejin\.cn\/editor\//i, label: '掘金编辑器' },
    { re: /juejin\.cn\/creator(?:[/?#]|$)/i, label: '掘金创作者后台' },
  ],
  csdn: [
    { re: /editor\.csdn\.net/i, label: 'CSDN 编辑器' },
    { re: /mp\.csdn\.net\/mp_blog\/manage/i, label: 'CSDN 管理列表' },
  ],
  twitter: [{ re: /x\.com\/(?:i\/)?articles?(?:[/?#]|$)/i, label: 'X Articles 编辑区' }],
  zhihu: [{ re: /zhuanlan\.zhihu\.com\/write/i, label: '知乎写作页' }],
  toutiao: [
    { re: /mp\.toutiao\.com\/profile_v4\/graphic\/publish/i, label: '头条图文编辑页' },
    { re: /mp\.toutiao\.com\/profile_v4\/weitoutiao\/publish/i, label: '微头条编辑页' },
  ],
  '51cto': [
    { re: /blog\.51cto\.com\/blogger\/(?:draft|publish)/i, label: '51CTO 草稿 / 发布页' },
  ],
  segmentfault: [
    { re: /segmentfault\.com\/write(?:[/?#]|$)/i, label: '思否撰写页' },
    { re: /segmentfault\.com\/howtowrite/i, label: '思否写文须知' },
  ],
  wechat: [
    { re: /mp\.weixin\.qq\.com\/cgi-bin\/appmsg/i, label: '公众号编辑页 / 草稿列表' },
    { re: /mp\.weixin\.qq\.com\/cgi-bin\/home/i, label: '公众号首页' },
    { re: /tempkey=/i, label: '公众号临时预览' },
  ],
  weibo: [{ re: /card\.weibo\.com\/article\/v5\/editor/i, label: '微博文章编辑器' }],
  xiaohongshu: [{ re: /creator\.xiaohongshu\.com\/publish\//i, label: '小红书发布流程页' }],
  'douyin-article': [
    { re: /creator\.douyin\.com\/creator-micro\/content\/(?:upload|post)(?:[/?#]|$)/i, label: '抖音文章编辑页' },
    { re: /creator\.douyin\.com\/creator-micro\/home/i, label: '抖音创作者中心首页' },
  ],
}

export function nonFinalUrlReason(platformId, url) {
  const value = String(url || '')
  if (!value) return ''
  const hit = [...(PLATFORM_NON_FINAL_URLS[platformId] || []), ...COMMON_NON_FINAL].find((rule) => rule.re.test(value))
  return hit ? hit.label : ''
}

// 报 published / reviewing 时必须带 http(s) 成稿链，且不能是编辑器、草稿或后台首页。
export function assertResultUrl({ platformId, status, articleUrl }) {
  if (!SUCCESS_RESULT_STATUSES.includes(status)) return
  if (!/^https?:\/\//i.test(String(articleUrl || ''))) throw new RangeError('ARTICLE_URL_REQUIRED')
  const reason = nonFinalUrlReason(platformId, articleUrl)
  if (reason) throw new RangeError(`NON_FINAL_ARTICLE_URL:${reason}`)
}

// 收尾前检查：每个平台都要回报，未成功的平台要已经自主重试过；跳过的平台不要求重试。
export function finishBlockers(platformIds, results) {
  const byPlatform = new Map(results.map((result) => [result.platformId, result]))
  const unreported = platformIds.filter((id) => !byPlatform.has(id))
  const needRetry = platformIds.filter((id) => {
    const result = byPlatform.get(id)
    return result
      && !SUCCESS_RESULT_STATUSES.includes(result.status)
      && !isSkippedResult(result)
      && (Number(result.attempts) || 1) < MIN_ATTEMPTS_BEFORE_GIVE_UP
  })
  return { unreported, needRetry }
}
