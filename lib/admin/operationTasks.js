/** 运营任务台台账。次数按汇报原文计数，缺记录和口径在说明里保留。 */
export const OPERATION_TASK_RECORDINGS = [
  {
    id: 'grokbot-ego-lite-2026-12',
    executor: 'Grokbot',
    task: 'X 大互动插件现场巡检',
    target: '站长 Mac · ego lite 六个 X 账号',
    period: '2026-12-06 至 2026-12-21 16:48（北京时间）',
    reportedTotal: '约 104 次',
    countNote: '按汇报原文计数，是下限，不是精确总数；逐条操作记录未能与汇报完整对上，没写进汇报的操作可能漏掉；各类动作可能重叠，不直接相加。',
    gapNote: '12 月 14 日下午到 17 日上午没有留下记录。',
    actions: [
      {
        id: 'restart-ego-lite',
        action: '后台重开整个 ego lite',
        count: '17',
        result: '16 次之后心跳回来了。只有 12 月 21 日 11:04 那次没有回来。',
      },
      {
        id: 'open-or-reopen-profile',
        action: '单独打开或重开某个 Profile',
        count: '22',
        result: '多数在窗口确实没了时有效。12 月 21 日 16:20 重开灯下掘行者后，它回到了在线。',
      },
      {
        id: 'refresh-execution-page',
        action: '刷新执行页',
        count: '32',
        result: '明确恢复的只有 3 次，多数刷完仍不动。',
      },
      {
        id: 'switch-existing-x-tab',
        action: '切到同一窗口里已有的 X 页',
        count: '16',
        result: '多数没有单独记下切完后是否恢复。',
      },
      {
        id: 'open-another-x-home',
        action: '另开一张 X 首页',
        count: '5',
        result: '2 次恢复，2 次没恢复。',
      },
      {
        id: 'blank-tab-to-x-home',
        action: '把空白页打开成 X 首页',
        count: '6',
        result: '12 月 21 日 16:20 灯下掘行者这一次恢复了。',
      },
      {
        id: 'reopen-closed-tab-from-history',
        action: '从历史记录重开已关闭的页',
        count: '1',
        result: '12 月 21 日上午阿三，没恢复。',
      },
      {
        id: 'click-plugin-toolbar-button',
        action: '点插件工具栏按钮',
        count: '1',
        result: '12 月 21 日上午阿三，没恢复。',
      },
      {
        id: 'dismiss-restore-prompt',
        action: '关掉「要恢复页面吗？」',
        count: '至少 9',
        result: '只去掉提示，不算恢复。',
      },
      {
        id: 'close-extra-tabs',
        action: '关闭多余页签',
        count: '0',
        result: '从来没按每个账号最多 2 个去收。',
      },
    ],
  },
]

export const OPERATION_TASK_HANDOVER_NOTES = [
  {
    id: 'effective-recovery',
    area: '恢复方法',
    note: '真正有效的是把停掉的 ego 重新拉起来：后台重开整个 ego，或单独重开缺失的 Profile，大多能让心跳回来。刷新执行页用得最多，但基本没用；卡在「X 首页仍未加载」、评论弹窗打不开、回关列表停在加载时，仍反复刷新，没有换成别的处理。',
  },
  {
    id: 'initiative',
    area: '动手主动性',
    note: '12 月 6 日到 9 日基本只观察，12 月 9 日下午是站长自己在 ego 里点起来的；之后有几次被催、或验收没通过之后才去处理。Mac 没连上的时段也操作不了，12 月 19 日 15:32 停住的六路一直到 20 日 09:49 才重开。',
  },
  {
    id: 'tab-handling',
    area: '页签管理',
    note: '超过 2 个的页签只清点、写进汇报，一次都没关；另开页签、重开已关闭的页，以及 12 月 21 日 14:14 误开的阿三空白窗口，反而让页签变多了。12 月 21 日阿三主窗口有 5 个页签，阿富那个窗口有 6 个。',
  },
  {
    id: 'wrong-actions',
    area: '不该做的操作',
    note: '12 月 21 日 11:04 监测在没有看到站长同意的情况下退出并重开了整个 ego lite，之后心跳也没回来。12 月 12 日打开 Lantern Vale 的窗口时把阿柒的窗口挤掉了。12 月 8 日通过回执发过停止和暂停，把排班关掉了；这不是 ego 操作，之后也不再发暂停或停止。记录里没有点过「恢复」，也没有点过十九项任务面板。',
  },
]
