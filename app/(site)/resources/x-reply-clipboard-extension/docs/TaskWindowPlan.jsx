'use client'

import Image from 'next/image'
import { useState } from 'react'

/** 真实面板截图按版本归档；数组首项为默认展示的最新版。旧版文件保留，勿覆盖删除。 */
const PANEL_SHOT_VERSIONS = [
  {
    version: '6.2.1',
    label: 'v6.2.1',
    capturedAt: '2027-01-02',
    shots: [
      {
        id: 'pool',
        step: '01',
        label: '统一任务池',
        src: '/images/x-reply-clipboard-extension/panel-v6.2.1-pool.webp',
        width: 916,
        height: 1464,
        title: '从七类动作找任务',
        caption: '顶部的 21 项只算 X。展开统一任务池，能看到各平台共 36 项互动任务，另有 1 项账号维护。按动作、平台或账号筛选只改变显示范围。',
      },
      {
        id: 'strategy',
        step: '02',
        label: '账号策略',
        src: '/images/x-reply-clipboard-extension/panel-v6.2.1-strategy.webp',
        width: 916,
        height: 1464,
        title: '展开「对话」，对照评论策略',
        caption: '筛选「对话」和 X，展开「评论」。两项任务的基础优先级都是 8，账号偏好都加了 4 分。等待时长不同，动态分也会不同。',
      },
      {
        id: 'task',
        step: '03',
        label: '任务详情',
        src: '/images/x-reply-clipboard-extension/panel-v6.2.1-task.webp',
        width: 916,
        height: 1464,
        title: '查看任务进度和当日数据',
        caption: '收起任务池，按日期查确认成功的次数。点任务卡的「查看」就能展开当前状态，再点「查看规则」跳到对应章节。',
      },
    ],
  },
  {
    version: '4.15.60',
    label: 'v4.15.60',
    capturedAt: '2026-11-16',
    shots: [
      {
        id: 'schedule-desk',
        step: '01',
        label: '排班台',
        src: '/images/x-reply-clipboard-extension/panel-v4.15.60-schedule.webp',
        width: 1450,
        height: 1640,
        title: '排班台双栏',
        caption:
          'v4.15.60 · 2026-11-16 实拍。左侧已排班、右侧未排班；勾选或拖拽调整。截图中的冷却原因和勾选是示例账号当时状态。',
      },
      {
        id: 'task-rounds',
        step: '02',
        label: '任务详情',
        src: '/images/x-reply-clipboard-extension/panel-v4.15.60-task.webp',
        width: 798,
        height: 888,
        title: '评论大V 任务详情',
        caption:
          'v4.15.60 · 2026-11-16 实拍。返回首页、速度表、@Grok 与启停。截图所选慢档是默认档；停止中按钮只反映拍摄瞬间。',
      },
    ],
  },
  {
    version: '4.3.24',
    label: 'v4.3.24',
    capturedAt: '2026-11-02',
    shots: [
      {
        id: 'schedule-desk',
        step: '01',
        label: '排班台',
        src: '/images/x-reply-clipboard-extension/panel-v4.3.24-schedule.webp',
        width: 720,
        height: 1450,
        title: '排班台与等待原因',
        caption:
          'v4.3.24 · 2026-11-02 实拍。顶部分类统计、任务明细、当前与候选任务；冷却原因和排班状态分开显示。截图中的勾选和速度是示例账号设置。',
      },
      {
        id: 'task-rounds',
        step: '02',
        label: '任务详情',
        src: '/images/x-reply-clipboard-extension/panel-v4.3.24-task.webp',
        width: 720,
        height: 1520,
        title: '评论首页任务详情',
        caption:
          'v4.3.24 · 2026-11-02 实拍。返回排班台、暂停当前任务、速度表、边界测试与不限速选项。截图底部的优先级和时段已经从当前任务页去掉。截图所选超快档不代表默认档。',
      },
    ],
  },
]

export default function TaskWindowPlan() {
  const [versionIndex, setVersionIndex] = useState(0)
  const [selected, setSelected] = useState(0)
  const version = PANEL_SHOT_VERSIONS[versionIndex]
  const activeShot = version.shots[selected]
  const latest = versionIndex === 0

  return (
    <figure
      className="m-0 overflow-hidden rounded-2xl border border-[var(--site-line)] bg-[var(--site-panel)]"
      aria-labelledby="task-window-plan-title"
    >
      <figcaption className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--site-line)] px-4 py-3 md:px-5">
        <div>
          <h3 id="task-window-plan-title" className="m-0 text-[15px] font-semibold text-[var(--site-ink)]">
            {latest ? '图 6-2 · v6 插件看板' : '旧版面板长什么样'}
          </h3>
          <p className="m-0 mt-1 text-xs text-[var(--site-muted)]">
            真实面板 · {version.capturedAt} 实拍{latest ? ' · 本地测试版，账号已脱敏' : ' · 历史版本'}
          </p>
        </div>
        <select
          aria-label="面板截图版本"
          className="cursor-pointer rounded-lg border border-[var(--site-line)] bg-[var(--site-panel)] px-2 py-1.5 text-xs font-medium text-[var(--site-ink)] focus-visible:outline-[var(--site-green)]"
          value={versionIndex}
          onChange={(event) => {
            setVersionIndex(Number(event.target.value))
            setSelected(0)
          }}
        >
          {PANEL_SHOT_VERSIONS.map((item, index) => (
            <option key={item.version} value={index}>
              {item.label}{index === 0 ? ' · 最新实拍' : ' · 历史'}
            </option>
          ))}
        </select>
      </figcaption>

      <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.16fr)]">
        <div className="min-w-0 p-3 md:self-center md:p-5">
          <p className="m-0 mb-3 hidden text-sm font-medium text-[var(--site-ink)] md:block">
            {latest ? '在插件底部点「看板」' : '旧版操作对照'}
          </p>
          <div className="flex gap-1.5 md:flex-col md:gap-3" role="group" aria-label="面板截图">
            {version.shots.map((shot, index) => (
              <button
                key={shot.id}
                type="button"
                aria-pressed={selected === index}
                onClick={() => setSelected(index)}
                className={`min-w-0 flex-1 rounded-xl border px-1 py-2 text-center transition-colors focus-visible:outline-[var(--site-green)] md:p-3 md:text-left ${
                  selected === index
                    ? 'border-[var(--site-green)] bg-[color-mix(in_srgb,var(--site-green)_7%,var(--site-panel))]'
                    : 'border-[var(--site-line)] hover:border-[var(--site-green)]'
                }`}
              >
                <span className="flex flex-col items-center gap-1 md:flex-row md:gap-2">
                  <span className="font-mono text-[11px] font-semibold text-[var(--site-green)]">{shot.step}</span>
                  <strong className="text-xs text-[var(--site-ink)] md:text-sm">{shot.label}</strong>
                </span>
                <span className="mt-1.5 hidden text-[13px] leading-6 text-[var(--site-muted)] md:block">{shot.caption}</span>
              </button>
            ))}
          </div>
          <p aria-live="polite" className="m-0 mt-3 text-[13px] leading-6 text-[var(--site-muted)] md:hidden">{activeShot.caption}</p>
          <p className="m-0 mt-4 hidden text-xs leading-5 text-[var(--site-faint)] md:block">
            {latest ? '切换实拍查看细节，排班规则见' : '旧版勾选和拖拽仅供对照。现行规则见'}<a className="underline underline-offset-2" href="#tasks">第八章</a>。
          </p>
        </div>

        <div className="flex min-w-0 items-center justify-center bg-[color-mix(in_srgb,var(--site-green)_6%,var(--site-panel))] p-3 md:p-5">
          <a
            href={activeShot.src}
            target="_blank"
            rel="noopener noreferrer"
            className="block w-full max-w-[420px] cursor-zoom-in overflow-hidden rounded-xl border border-[var(--site-line)] shadow-md"
            aria-label={`在新标签页放大${activeShot.title}截图`}
          >
            <Image
              src={activeShot.src}
              alt={`${version.label} · ${activeShot.title}`}
              width={activeShot.width}
              height={activeShot.height}
              unoptimized
              className="block h-auto w-full"
            />
          </a>
        </div>
      </div>
      <p className="m-0 border-t border-[var(--site-line)] px-4 py-2.5 text-xs leading-5 text-[var(--site-muted)] md:px-5">
        点击截图可查看原图。截图按版本号归档，次数和状态仅代表拍摄当时的记录。
      </p>
    </figure>
  )
}
