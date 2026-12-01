import { buildCheckinRewardOutlook } from '../../../lib/automation/checkinRewards'

export default function CheckinRewardOutlook({
  streak = 0,
  week = [],
  checkedInToday = false,
  dailyBase = 5,
  nextMilestone = null,
}) {
  const outlook = buildCheckinRewardOutlook({
    streak,
    week,
    checkedInToday,
    dailyBase,
    nextMilestone,
  })

  if (!checkedInToday) {
    return (
      <div className="mt-5 rounded-2xl border border-[#e8d9b8] bg-[#fffaf0] p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
        <p className="text-[13px] font-semibold text-[#7a5b1e] dark:text-amber-200">连续签到奖励</p>
        <p className="mt-2 text-[14px] leading-7 text-[var(--site-ink)]">{outlook.ruleLine}</p>
        <p className="mt-2 text-[13px] leading-6 text-[var(--site-muted)]">
          完成今日签到后，会显示明天预计可领的燃币。
        </p>
      </div>
    )
  }

  return (
    <div className="mt-5 rounded-2xl border border-[#e8d9b8] bg-[#fffaf0] p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
      <p className="text-[13px] font-semibold text-[#7a5b1e] dark:text-amber-200">明天再来</p>
      <p className="mt-2 text-[15px] font-medium leading-7 text-[var(--site-ink)]">{outlook.tomorrowLine}</p>
      {outlook.milestoneLabel && outlook.tomorrowBonus === 0 ? (
        <p className="mt-2 text-[13px] leading-6 text-[var(--site-muted)]">{outlook.milestoneLabel}</p>
      ) : null}
      <p className="mt-3 text-[12px] leading-6 text-[var(--site-faint)]">{outlook.ruleLine}</p>
    </div>
  )
}