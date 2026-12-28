import { blank, valid } from './plan.mjs'

// Explicit mappings only. Never pass report text or private notes to an executor.
const specs = [
  ['0-1', '文章草稿恢复', '实现文章草稿恢复与并发保护', '复现断网、关页重进、双标签冲突。复用编辑器存储，按账号和文章隔离草稿；远端版本变化时不得静默覆盖。验证失败重试和保存成功后清理。'],
  ['1-2', '评论键一致性', '统一多入口评论归属并补历史回归', '从内容注册表取真实样本，核对文章、资源和调研的评论读取与提交键。复现不一致后修正映射，测试旧链接、重名与跨类型隔离，不改线上评论。'],
  ['1-3', '移动端无障碍检查', '修复移动导航键盘与焦点行为', '验证打开后焦点、Tab 循环、Escape 关闭、返回触发器以及切换路由后的滚动恢复。修正可复现的缺陷，补键盘交互测试。'],
  ['0-4', '订阅台账提醒', '实现七日续费清单与到期排序', '读取已有订阅记录，按北京时间计算到期日和未来七天清单。排除停用与自动失效项目，覆盖跨年、月底、闰日、缺日期和同日排序，不外发提醒。'],
  ['0-5', '站点内容导出', '实现可离线验证的内容导出工具', '提供只读导出命令、文件清单、校验和及回读验证。用合成数据覆盖缺图、重复文件名、断点续跑和损坏检测，隔离私有字段，不连接生产库。'],
  ['1-1', 'Edge 依赖复核', '增加 Edge 依赖边界自动检查', '从 Edge 入口追踪本地静态导入和再导出，报告不兼容依赖及完整引用链。测试别名、循环、无害字符串和仅服务端路由，附误报边界。'],
  ['1-4', '构建耗时拆解', '实现构建分段计时与失败定位', '复用构建脚本记录阶段耗时、退出状态和失败阶段，保留原始退出码。用本地夹具覆盖中断、失败、缺数据和重复运行，输出可比较的摘要。'],
  ['5-2', '离线档案搜索', '交付断网可用的档案检索原型', '用合成文档交付可直接打开的离线搜索工具。实现中文检索、路径筛选和片段高亮，验证特殊字符、空结果、重复标题和大批量记录，不打包私人资料。'],
]

export function followups(data, now = Date.now()) {
  const tasks = new Map(data.tasks.map(t => [t.id, t]))
  const cards = []
  for (const [key, name, title, goal] of specs) {
    const source = tasks.get('starter-' + key)
    const id = 'implementation-' + key
    if (!source || source.title !== name || !['待验收', '已完成'].includes(source.stage) || !source.result.trim()) continue
    if (tasks.has(id) || data.tasks.some(t => t.title.trim() === title)) continue
    const card = {
      ...blank(), id, title, created: now, group: source.group, size: '大', priority: 3, stage: '已准备',
      goal: `先核对「${name}」的现有成果与最新代码，已实现则只补缺失验证。${goal} 交付可运行代码、复现步骤和测试结果；标明未验证项，不以方案稿代替实现。`,
    }
    if (!valid({ ...data, tasks: [...data.tasks, ...cards, card] })) break
    cards.push(card)
  }
  return cards
}
