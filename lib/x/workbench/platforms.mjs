/** x.2aran 工作台平台切换（先选平台，再看账号状态）。 */
export const WORKBENCH_PLATFORMS = Object.freeze([
  Object.freeze({
    id: 'x',
    label: 'X',
    monitorPlatform: 'x',
    intro: '查看我在 X 上的评论回复、发帖和关注记录。',
    observePath: '/observe',
    profilePrefix: 'https://x.com/',
  }),
  Object.freeze({
    id: 'juejin',
    label: '掘金',
    monitorPlatform: 'juejin',
    intro: '查看我在掘金发沸点、写文章草稿和评论文章的次数。',
    observePath: null,
    profilePrefix: 'https://juejin.cn/user/',
    beta: true,
  }),
  Object.freeze({
    id: 'xhs',
    label: '小红书',
    monitorPlatform: 'xhs',
    intro: '跟踪笔记发布、评论和可见范围的调整。',
    observePath: null,
    profilePrefix: 'https://www.xiaohongshu.com/user/profile/',
    beta: true,
  }),
  Object.freeze({
    id: 'csdn',
    label: 'CSDN',
    monitorPlatform: 'csdn',
    intro: '查看文章点赞、评论、关注博主和粉丝私信的记录。',
    observePath: null,
    profilePrefix: 'https://blog.csdn.net/',
    beta: true,
  }),
  Object.freeze({
    id: 'zhihu',
    label: '知乎',
    monitorPlatform: 'zhihu',
    intro: '查看我对回答和文章的点赞、评论及关注记录。',
    observePath: null,
    profilePrefix: 'https://www.zhihu.com/people/',
    beta: true,
  }),
  Object.freeze({
    id: 'toutiao',
    label: '今日头条',
    monitorPlatform: 'toutiao',
    intro: '查看我与头条作者的互动和关注记录。',
    observePath: null,
    profilePrefix: 'https://www.toutiao.com/c/user/token/',
    beta: true,
  }),
  Object.freeze({
    id: 'github',
    label: 'GitHub',
    monitorPlatform: 'github',
    intro: '查看我在开源项目中点 Star、提 Issue 的记录。',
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