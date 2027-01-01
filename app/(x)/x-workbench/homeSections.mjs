// 大互动智能体首页只保留两段：平台总览（兼平台选择）与当前平台详情。
export const HOME_SECTIONS = Object.freeze([
  Object.freeze({ id: 'platform-overview', label: '平台总览' }),
  Object.freeze({ id: 'platform-detail', label: '当前平台' }),
])

export function homeSections() {
  return HOME_SECTIONS
}
