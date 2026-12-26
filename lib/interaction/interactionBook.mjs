export const BOOK_URL = 'https://x.2aran.com/theory'

// Fragments never reach the server. Keep old plugin help links working in the browser.
export function legacyDocsTarget(hash = '') {
  const id = hash.replace(/^#/, '')
  const aliases = { comments: 'agent-comments', frequency: 'agent-frequency', 'part-1': 'practice', 'part-2': 'tasks', 'part-3': 'risk', 'part-4': 'appendices' }
  return `${BOOK_URL}#${aliases[id] || id || 'quick-start'}`
}

const methodItems = [
  { id: 'framework', label: '第一章 走向互动之前' },
  { id: 'care', label: '1.1 三层台阶', depth: 1 },
  { id: 'opening', label: '1.2 打开接触', depth: 1 },
  { id: 'mechanism', label: '第二章 互动怎样形成反馈' },
  { id: 'edge', label: '2.1 理解边界', depth: 1 },
  { id: 'express', label: '2.2 真诚互动', depth: 1 },
  { id: 'revise', label: '2.3 带走一次修正', depth: 1 },
  { id: 'quality', label: '第三章 判断互动的质量' },
  { id: 'sources', label: '3.1 信息来源', depth: 1 },
  { id: 'frequency', label: '3.2 次数与持续性', depth: 1 },
  { id: 'depth', label: '3.3 深度与对象', depth: 1 },
  { id: 'value', label: '3.4 内容价值', depth: 1 },
  { id: 'boundaries', label: '第四章 边界与局限' },
  { id: 'choice', label: '4.1 自愿与退出', depth: 1 },
  { id: 'limit-reading', label: '4.2 逼近极限', depth: 1 },
  { id: 'scope', label: '4.3 适用范围', depth: 1 },
]

const practiceStartItems = [
  { id: 'start', label: '第五章 开始使用' },
  { id: 'quick-start', label: '5.1 快速开始', depth: 1 },
  { id: 'multi-platform-strategy', label: '5.2 多平台大互动', depth: 1 },
  { id: 'platform-data-board', label: '5.2.1 全平台数据看板', depth: 2 },
  { id: 'action-taxonomy', label: '5.3 七类动作', depth: 1 },
  { id: 'flow', label: '第六章 运行与任务窗口' },
  { id: 'system-architecture', label: '系统结构', depth: 1 },
  { id: 'system-architecture-v5', label: 'Harness 结构', depth: 2 },
  { id: 'task-window-plan', label: '面板与排班', depth: 1 },
  { id: 'states', label: '第七章 状态和按钮速查' },
]

const practiceRuleItems = [
  { id: 'tasks', label: '第八章 各平台任务规则' },
  { id: 'x-tasks', label: 'X · 十九项', depth: 1 },
  { id: 'task-shelf', label: '任务货架', depth: 2 },
  { id: 'agent-comments', label: '评论管理', depth: 2 },
  { id: 'likes', label: '点赞管理', depth: 2 },
  { id: 'mutual-rules', label: '关注管理', depth: 2 },
  { id: 'poster', label: '发帖', depth: 2 },
  { id: 'community-share', label: '社群', depth: 2 },
  { id: 'community-copy', label: '社群问安', depth: 2 },
  { id: 'clean', label: '清理', depth: 2 },
  { id: 'juejin-tasks', label: '掘金 · 七项', depth: 1 },
  { id: 'xhs-tasks', label: '小红书 · 三项', depth: 1 },
  { id: 'csdn-tasks', label: 'CSDN · 三项', depth: 1 },
  { id: 'github-tasks', label: 'GitHub · 两项', depth: 1 },
  { id: 'schedule-order', label: '第九章 排班排序' },
  { id: 'agent-frequency', label: '第十章 频率与设置' },
  { id: 'agent-rules', label: '第十一章 智能体规则' },
  { id: 'agent-principles', label: '原则与优先级', depth: 1 },
  { id: 'agent-persona-memory', label: '账号人格与记忆', depth: 1 },
  { id: 'agent-context', label: '上下文与压缩', depth: 1 },
  { id: 'agent-collaboration', label: '协同规则', depth: 1 },
  { id: 'risk', label: '第十二章 风控与异常恢复' },
  { id: 'rules', label: '第十三章 平台边界与官方来源' },
]

const productionItems = [
  { id: 'content-generation', label: '第十四章 内容生成' },
  { id: 'generation-sources', label: '14.1 选题与来源', depth: 1 },
  { id: 'generation-translate', label: '14.2 转译与首发', depth: 1 },
  { id: 'generation-grokbot', label: '14.3 Grokbot 与观察槽', depth: 1 },
  { id: 'content-distribution', label: '第十五章 内容分发' },
  { id: 'distribution-skill', label: '15.1 东尼分发 Skill', depth: 1 },
  { id: 'distribution-console', label: '15.2 自动分发任务台', depth: 1 },
  { id: 'distribution-rules', label: '15.3 回报、重试与复盘', depth: 1 },
  { id: 'distribution-platforms', label: '15.4 平台与内容形态', depth: 1 },
  { id: 'content-operations', label: '第十六章 内容运营' },
  { id: 'operations-agents', label: '16.1 大互动智能体', depth: 1 },
  { id: 'operations-calendar', label: '16.2 日历与圆桌', depth: 1 },
  { id: 'operations-rhythm', label: '16.3 频率与恢复', depth: 1 },
  { id: 'content-consumption', label: '第十七章 内容消费' },
  { id: 'consumption-entry', label: '17.1 阅读入口', depth: 1 },
  { id: 'consumption-feedback', label: '17.2 评论、燃币与 PV', depth: 1 },
  { id: 'consumption-conversion', label: '17.3 从阅读到订阅', depth: 1 },
  { id: 'content-loop', label: '第十八章 闭环' },
  { id: 'loop-ledger', label: '18.1 台账与回执', depth: 1 },
  { id: 'loop-harness', label: '18.2 各 harness 执行状况', depth: 1 },
  { id: 'loop-retro', label: '18.3 复盘如何回流', depth: 1 },
  { id: 'content-iteration', label: '第十九章 迭代' },
  { id: 'iteration-version', label: '19.1 版本与手册', depth: 1 },
  { id: 'iteration-experiment', label: '19.2 一次只改一个变量', depth: 1 },
  { id: 'iteration-gaps', label: '19.3 当前缺口与下一步', depth: 1 },
  { id: 'grokbot', label: '第二十章 Grokbot 秘籍' },
]

const reviewItems = [
  { id: 'maintenance', label: '第二十一章 效果与自迭代' },
  { id: 'outcome-loop', label: '21.1 每周效果回看', depth: 1 },
  { id: 'growth-review', label: '第二十二章 万粉后的停滞与再出发（阶段记录）' },
  { id: 'executor-review', label: '第二十三章 发文章交给浏览器，互动留在插件（阶段记录）' },
  { id: 'executor-why', label: '23.1 插件发文为什么不稳', depth: 1 },
  { id: 'executor-split', label: '23.2 两种执行者的分工', depth: 1 },
  { id: 'executor-unify', label: '23.3 归一到哪一层', depth: 1 },
  { id: 'executor-boundary', label: '23.4 边界与待验证', depth: 1 },
]

const appendixItems = [
  { id: 'history', label: '附录 A 版本演进与迁移' },
  { id: 'releases', label: '附录 B 周总结' },
  { id: 'ops-journal', label: '附录 C 运营纪事' },
  { id: 'archive', label: '附录 D X 原帖归档' },
]

const practiceGroups = [
  { id: 'practice-start', heading: '入门与运行', items: practiceStartItems },
  { id: 'practice-rules', heading: '任务与规则', items: practiceRuleItems },
  { id: 'production', heading: '内容生产线', items: productionItems },
]

export const BOOK_GROUPS = [
  { heading: '序与卷首', badge: '序', items: [{ id: 'foreword', label: '从一次交流开始' }, { id: 'plates', label: '卷首图版' }] },
  {
    id: 'method', badge: '一', part: '一', title: '方法论', heading: '第一篇 · 方法论',
    description: '先判断交流是否有价值，再决定用什么工具、投入多少精力。',
    items: methodItems,
  },
  {
    id: 'practice', badge: '二', part: '二', title: '实践', heading: '第二篇 · 实践',
    description: '把方法落到工具、任务、排班与内容生产线；频率与恢复以当前插件规则为准。',
    groups: practiceGroups,
    items: practiceGroups.flatMap((group) => group.items),
  },
  {
    id: 'review', badge: '三', part: '三', title: '复盘', heading: '第三篇 · 复盘',
    description: '分别看原创、评论、净增粉与运行稳定性；保留样本量、观察窗口和下一次修改的依据。',
    items: reviewItems,
  },
  {
    id: 'appendices', badge: '附', title: '版本与原始记录', heading: '附录 · 版本与原始记录',
    description: '历史版本与阶段观察供追溯；执行规则以实践篇的现行说明为准。',
    items: appendixItems,
  },
]

export const BOOK_ITEMS = BOOK_GROUPS.flatMap((group) => group.items)
export const BOOK_CHAPTER_COUNT = BOOK_ITEMS.filter((item) => /^第.+章/.test(item.label)).length
export const BOOK_APPENDIX_COUNT = BOOK_ITEMS.filter((item) => /^附录 [A-Z] /.test(item.label)).length
