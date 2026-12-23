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
        result: '16 次恢复在线，12 月 21 日 11:04 那次未恢复。',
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

export const OPERATION_TASK_T3_STRATEGY = {
  updated: '2026-12-23（北京时间）',
  summary: '08–20 点每小时巡检 · 12:00/21:00 表现 · 21:00 台账汇总',
  notes: [
    {
      id: 'schedule',
      area: '巡检节奏',
      note: '每天 08:00–20:00 每小时做现场异常监测（08、09、10、11、13、14、15、16、17、18、19、20），12:00 与 21:00 做半天表现汇报；发现异常或做了恢复才汇报，没有变化不发消息。',
    },
    {
      id: 'prewarning',
      area: '前置预警',
      note: '每轮先比对站点最新版本、四平台设备版本和页面提示；发现版本落后、页面提示发现本地新版本或正在加载更新、状态超过约 3 分钟未更新、页面空白或无插件面板，立即在后台重载该 Profile 插件并刷新或恢复对应平台执行页一次，不等掉线、不等站长提醒；随后复核版本、账号和状态。',
    },
    {
      id: 'scope',
      area: '平台范围',
      note: 'X 六个账号（Profile 1–6）；掘金、小红书、CSDN 按站点设备与页面实际登录账号核对，四平台都查都统计，未接入或无法确认写未核到，旧实例只记录。',
    },
    {
      id: 'recovery',
      area: '恢复与页签',
      note: '先查 ego lite 进程、Profile 窗口和页面；ego lite 未运行才后台打开，现役离线且 Profile 未打开才单独后台重开，不退出或重开整个 ego（站长明确同意除外）。执行页停滞最多刷新一次并复核站点；每账号每平台最多保留 1 个长期执行页，站长工作页不关不改，确认非工作页后清理重复、历史遗留和空白页。',
    },
    {
      id: 'boundaries',
      area: '安全边界',
      note: '不点插件任务面板或恢复，不发暂停或停止，不解绑或撤销配对，不输出或索要密钥、Token、口令，不串号不跨账号；主号回复、发帖、取关归 X助手；插件缺陷记录到已有 issue #858，本地 main 整改不提交不推送。',
    },
    {
      id: 'ledger',
      area: '每日同步',
      note: '每轮只暂存本轮亲手完成或尝试过的现场操作，21:00 发布当天汇总到后台运营台账（北京时间）；检查、状态快照、自然恢复和半日报告旧动作不计入，当天没有现场操作不写。',
    },
  ],
}

export const OPERATION_TASK_HANDOVER_NOTES = [
  {
    id: 'effective-recovery',
    area: '恢复方法',
    note: '真正有效的是把停掉的 ego 重新拉起来：后台重开整个 ego，或单独重开缺失的 Profile，大多能恢复在线。刷新执行页用得最多，但基本没用；卡在「X 首页仍未加载」、评论弹窗打不开、回关列表停在加载时，仍反复刷新，没有换成别的处理。',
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
    note: '12 月 21 日 11:04 监测在没有看到站长同意的情况下退出并重开了整个 ego lite，之后仍未恢复在线。12 月 12 日打开 Lantern Vale 的窗口时把阿柒的窗口挤掉了。12 月 8 日通过回执发过停止和暂停，把排班关掉了；这不是 ego 操作，之后也不再发暂停或停止。记录里没有点过「恢复」，也没有点过十九项任务面板。',
  },
]
