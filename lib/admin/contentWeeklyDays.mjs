export const CONTENT_WEEKLY_DAY_OPTIONS = [1, 7, 30, 90]

/** 解析数据统计页 ?days= 参数，非法或缺省为近 7 天 */
export function parseContentWeeklyDays(requested) {
  if (requested === 'all') return 'all'
  if (requested == null || requested === '') return 7
  const n = Number(requested)
  return CONTENT_WEEKLY_DAY_OPTIONS.includes(n) ? n : 7
}