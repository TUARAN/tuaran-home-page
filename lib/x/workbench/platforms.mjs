/** x.2aran 工作台平台切换（先选平台，再看账号状态）。 */
export const WORKBENCH_PLATFORMS = Object.freeze([
  Object.freeze({
    id: 'x',
    label: 'X',
    monitorPlatform: 'x',
    intro: '智能体池插件日报与动作效果。',
    observePath: '/observe',
    profilePrefix: 'https://x.com/',
  }),
  Object.freeze({
    id: 'juejin',
    label: '掘金',
    monitorPlatform: 'juejin',
    intro: '大互动插件在掘金的签到、沸点与草稿；现场状态来自插件回执。',
    observePath: null,
    profilePrefix: 'https://juejin.cn/user/',
    beta: true,
  }),
  Object.freeze({
    id: 'xhs',
    label: '小红书',
    monitorPlatform: 'xhs',
    intro: '统一大互动插件在小红书的评论推荐页、发布笔记与调整笔记可见；现场状态来自插件回执。',
    observePath: null,
    profilePrefix: 'https://www.xiaohongshu.com/user/profile/',
    beta: true,
  }),
  Object.freeze({
    id: 'csdn',
    label: 'CSDN',
    monitorPlatform: 'csdn',
    intro: '统一大互动插件在 CSDN 的群发粉丝私信；现场状态来自插件回执。',
    observePath: null,
    profilePrefix: 'https://blog.csdn.net/',
    beta: true,
  }),
  Object.freeze({
    id: 'zhihu',
    label: '知乎',
    monitorPlatform: 'zhihu',
    intro: '统一大互动插件在知乎的点赞、评论与关注；现场状态来自插件回执。',
    observePath: null,
    profilePrefix: 'https://www.zhihu.com/people/',
    beta: true,
  }),
  Object.freeze({
    id: 'toutiao',
    label: '今日头条',
    monitorPlatform: 'toutiao',
    intro: '统一大互动插件在今日头条的点赞、评论与关注；现场状态来自插件回执。',
    observePath: null,
    profilePrefix: 'https://www.toutiao.com/c/user/token/',
    beta: true,
  }),
  Object.freeze({
    id: 'github',
    label: 'GitHub',
    monitorPlatform: 'github',
    intro: '在 GitHub 打开大互动插件，查看 Star 和创建 Issue 的执行记录。',
    observePath: null,
    profilePrefix: 'https://github.com/',
    beta: true,
  }),
])

export function workbenchPlatform(id) {
  return WORKBENCH_PLATFORMS.find((item) => item.id === id) || WORKBENCH_PLATFORMS[0]
}

export function isWorkbenchPlatform(id) {
  return WORKBENCH_PLATFORMS.some((item) => item.id === id)
}