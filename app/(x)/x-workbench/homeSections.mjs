// 大互动智能体首页的栏目，侧边目录按这个顺序列出。
// xOnly 的栏目目前只有 X 有数据，切到其他平台时目录随页面一起收起。
export const HOME_SECTIONS = Object.freeze([
  Object.freeze({ id: 'promo', label: '应用介绍' }),
  Object.freeze({ id: 'platforms', label: '平台现场' }),
  Object.freeze({ id: 'agents', label: '账号现场', xOnly: true }),
  Object.freeze({ id: 'accounts', label: '账号现场', nonXOnly: true }),
  Object.freeze({ id: 'monitor', label: '插件现场' }),
  Object.freeze({ id: 'interactions', label: '互动现场' }),
  Object.freeze({ id: 'roundtable', label: '圆桌', xOnly: true }),
])

export function homeSections(platform) {
  return HOME_SECTIONS.filter((section) => (section.xOnly ? platform === 'x' : section.nonXOnly ? platform !== 'x' : true))
}
