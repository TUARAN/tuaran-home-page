// 公开导航：产品入口 + 读本。运营工具在登录后的 /x-workbench/ops。
// short 用在顶栏（品牌已是 X大互动，不再逐项重复「大互动」）；label 用在页头与上一页 / 下一页。
// 顶栏只露出每个分组的首个入口；读本内的二级入口在 XPage 的读本导航里切换。
export const WORKBENCH_MENU_GROUPS = [
  {
    id: 'product',
    label: '产品',
    items: [
      { id: 'agents', label: '大互动智能体', short: '智能体', href: '/x-workbench#agents' },
    ],
  },
  {
    id: 'reading',
    label: '读本',
    items: [
      { id: 'theory', label: '大互动理论', short: '大互动理论', href: '/theory' },
      { id: 'grokbot', label: 'Grokbot 秘籍', short: 'Grokbot 秘籍', href: '/grokbot', nested: true },
    ],
  },
]

export const READING_SECTION_TABS = WORKBENCH_MENU_GROUPS.find((group) => group.id === 'reading').items
export const WORKBENCH_MENU_ITEMS = WORKBENCH_MENU_GROUPS.flatMap((group) => group.items.map((item) => ({ ...item, group: group.label })))

const PAGE_SEQUENCE = [
  { ...WORKBENCH_MENU_GROUPS[0].items[0], group: WORKBENCH_MENU_GROUPS[0] },
  { ...WORKBENCH_MENU_GROUPS[1].items[0], group: WORKBENCH_MENU_GROUPS[1] },
  { ...WORKBENCH_MENU_GROUPS[1].items[1], group: WORKBENCH_MENU_GROUPS[1] },
]

// 当前页所属分组，以及按导航顺序的上一页 / 下一页。智能体页的 active 是 /x-workbench。
// 圆桌已并入智能体页的日历区域；独立 /roundtable 页仍归在产品分组。
export function xPageNeighbors(active) {
  const key = active === '/calendar' ? '/roundtable' : active === '/docs' ? '/theory' : active === '/x-workbench' ? '/x-workbench#agents' : active
  if (key === '/roundtable') {
    return {
      group: WORKBENCH_MENU_GROUPS[0],
      prev: null,
      next: PAGE_SEQUENCE[1] || null,
    }
  }
  const index = PAGE_SEQUENCE.findIndex((item) => item.href === key)
  if (index < 0) return { group: null, prev: null, next: null }
  return {
    group: PAGE_SEQUENCE[index].group,
    prev: PAGE_SEQUENCE[index - 1] || null,
    next: PAGE_SEQUENCE[index + 1] || null,
  }
}
