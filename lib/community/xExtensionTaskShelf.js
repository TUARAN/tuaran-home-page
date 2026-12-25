/** Task shelf for the X extension docs and derived bundles.

One record per task. The running extension still ships every task.
A derived plugin is this bundle, not a second copy of the scheduler.
*/

import taxonomy from '../../tools/x-reply-clipboard-extension/actionTaxonomy.js'

export const X_EXTENSION_SHARED_MODULES = Object.freeze([
  'actionTaxonomy.js',
  'background.js',
  'content.js',
  'content.css',
  'receipt.js',
])

/** 七类动作里 X 有任务的几类，类别正本是插件的 actionTaxonomy.js。 */
export const X_EXTENSION_TASK_GROUPS = Object.freeze(taxonomy.CATEGORIES
  .filter(({ id }) => Object.values(taxonomy.TASKS.x).includes(id))
  .map(({ id, label }) => Object.freeze({ id, label })))

const TASKS = [
  { id: 'notifications', label: '评论回复', shelf: 'listed', queueDefault: true, modules: ['loop.js'], summary: '只处理所选时间内的通知，默认 24 小时。扫完就把页签交回队列。' },
  { id: 'reply-dm', label: '回复私信', shelf: 'listed', queueDefault: false, modules: ['directMessages.js'], summary: '检查列表前 10 个个人会话，把最近最多 8 条文字交给当前模型，自动回复问候和简单问题；可能标记已读。默认不进队列，每轮结束后等待 10 分钟再次排班。' },
  { id: 'timeline', label: '评论首页', shelf: 'listed', queueDefault: true, modules: ['loop.js'], summary: '在首页推荐流里评论。按轮次和条数做完这一次，再回到队尾。' },
  { id: 'kol', label: '评论大V', shelf: 'listed', queueDefault: true, modules: ['loop.js', 'kolRoster.js', 'leaderboard.js'], summary: '每次换五个新人：榜单 → 发现 → 内置组。慢、中、快、超快分别最多 3、5、7、11 条。' },
  { id: 'poster-premium', label: '发布文字图片帖', shelf: 'listed', queueDefault: false, modules: ['poster.js'], summary: '每条都是文字卡片。一天 1、3、5 或 10 条，默认 3 条，只在对应钟点的 15 分钟内入队。错过的档位不补发。默认不进队列。' },
  { id: 'poster', label: '发布热点帖', shelf: 'listed', queueDefault: false, modules: ['poster.js'], summary: '确认发出一条后让出页签，再按速度档等待下一条。默认不进队列。' },
  { id: 'poster-en', label: '发布英文帖', shelf: 'listed', queueDefault: false, modules: ['poster.js'], summary: '英文市场：Hacker News、BBC 等英文源改写为纯英文短帖。不用知乎/头条。' },
  { id: 'poster-x', label: '发布X主题帖', shelf: 'listed', queueDefault: false, modules: ['poster.js'], summary: '调试中。默认不进队列。每次确认一条后让位。' },
  { id: 'poster-mutual', label: '发布互关帖', shelf: 'listed', queueDefault: false, modules: ['poster.js'], summary: '交朋友短帖；默认不进队列。' },
  { id: 'article', label: '写文章', shelf: 'listed', queueDefault: false, modules: ['articleDraft.js'], summary: '写成一篇中文文章放进 X 草稿，不点发布。默认不进队列。' },
  { id: 'site-forward', label: '转发站长帖', shelf: 'listed', queueDefault: false, modules: ['siteForward.js'], summary: '当天 14:00 后把一篇站内文章发成 X Article。当天发过就不再入队。' },
  { id: 'community-share', label: '分发社群帖', shelf: 'listed', queueDefault: false, modules: ['communityShare.js'], summary: '把当前账号最新帖子发给可点击的群聊。默认不进队列。' },
  { id: 'community-copy', label: '发送社群问候', shelf: 'listed', queueDefault: false, modules: ['communityCopy.js', 'communityShare.js', 'poster.js', 'draftFill.js'], summary: '北京时间 08:00 早安、12:00 午安、22:00 晚安，各档开放 15 分钟。问候帖会分享到可用群聊。错过不补。默认不进队列。' },
  { id: 'prune-posts', label: '清理低质帖', shelf: 'listed', queueDefault: false, modules: ['prunePosts.js'], summary: '按天数和阅读清理自己的帖子。默认不进队列，约每周一次。' },
  { id: 'prune-replies', label: '清理差评论', shelf: 'listed', queueDefault: false, modules: ['prunePosts.js'], summary: '只删发布满 30 天且没有互动的自己评论。默认不进队列。' },
  { id: 'likes-posts', label: '点赞帖子', shelf: 'listed', queueDefault: true, modules: ['autoLike.js'], summary: '短轮点赞帖子，做完这一轮就回到队尾。' },
  { id: 'likes-replies', label: '点赞评论', shelf: 'listed', queueDefault: true, modules: ['autoLike.js'], summary: '短轮点赞评论，和点赞帖子分开计数。' },
  { id: 'mutual-followBack', label: '回关粉丝', shelf: 'listed', queueDefault: true, modules: ['mutual.js'], summary: '和关注候选同频。一次回关 5、10 或 15 人，默认 15 人。看到速度限制就结束本次。' },
  { id: 'mutual-targetFollow', label: '关注候选', shelf: 'listed', queueDefault: true, modules: ['mutual.js', 'leaderboard.js'], summary: '每次换五个新人。一次关注 5、10 或 15 人，默认 15 人。看到速度限制就结束本次。' },
  { id: 'mutual-searchFollow', label: '搜索互关', shelf: 'listed', queueDefault: true, modules: ['mutual.js'], summary: '搜索 #互关 标签推文，从作者里挑未关注账号，每轮最多关注 15 人；达到上限或列表看完后交回队列。' },
  { id: 'mutual-unfollow', label: '清理未回关', shelf: 'listed', queueDefault: false, modules: ['mutual.js'], summary: '只处理确认没有回关的人。默认不进队列，约每周一次。' },
  { id: 'mutual-unfollowNonSc', label: '清理非简中', shelf: 'listed', queueDefault: false, modules: ['mutual.js'], summary: '只处理名字或简介没有简体字的账号。和清理未回关分开，默认不进队列。' },
]

export const X_EXTENSION_TASK_SHELF = Object.freeze(TASKS.map((task) => Object.freeze({ ...task, group: taxonomy.categoryOf('x', task.id).id })))

export function taskShelfById(id, shelf = X_EXTENSION_TASK_SHELF) {
  return shelf.find((task) => task.id === id) || null
}

export function listedShelfTasks(shelf = X_EXTENSION_TASK_SHELF) {
  return shelf.filter((task) => task.shelf === 'listed')
}

export function deriveTaskBundle(selectedIds, shelf = X_EXTENSION_TASK_SHELF) {
  const ids = [...new Set((selectedIds || []).map((id) => String(id || '').trim()).filter(Boolean))]
  const missing = ids.filter((id) => !taskShelfById(id, shelf))
  const unlisted = ids.filter((id) => taskShelfById(id, shelf)?.shelf !== 'listed')
  if (!ids.length || missing.length || unlisted.length) {
    return { ok: false, missing, unlisted, bundle: null }
  }
  const tasks = ids.map((id) => taskShelfById(id, shelf))
  const modules = [...new Set(tasks.flatMap((task) => task.modules))].sort()
  return {
    ok: true,
    missing: [],
    unlisted: [],
    bundle: {
      kind: 'x-extension-task-bundle',
      tasks: tasks.map((task) => task.id),
      modules,
      shared: [...X_EXTENSION_SHARED_MODULES],
    },
  }
}
