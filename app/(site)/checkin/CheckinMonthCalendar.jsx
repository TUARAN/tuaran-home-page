const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六']

function DayCell({ item }) {
  const shortDay = item.day?.slice(8) || ''
  const reward = item.totalReward

  if (item.state === 'missed') {
    return (
      <div className="flex flex-col items-center gap-1 py-1 text-center">
        <span className="text-[10px] text-[var(--site-faint)]">{shortDay}</span>
        <span className="flex h-9 w-9 items-center justify-center text-[12px] text-[var(--site-faint)]">·</span>
      </div>
    )
  }

  const isClaimed = item.state === 'claimed'
  const ringClass = isClaimed
    ? 'border-solid border-[#c9a23a] bg-[#fff6de] text-[#7a5b1e] dark:border-amber-500 dark:bg-amber-950/40 dark:text-amber-100'
    : 'border-dashed border-[#d4ba73] bg-transparent text-[#9a7b32] dark:border-amber-700/80 dark:text-amber-300/90'

  return (
    <div
      className={`flex flex-col items-center gap-1 rounded-lg py-1 text-center ${item.isToday ? 'bg-[#fbf3df] dark:bg-amber-950/30' : ''}`}
      title={item.madeUp ? '补签' : undefined}
    >
      <span className="text-[10px] text-[var(--site-muted)]">{shortDay}</span>
      <span
        className={`flex h-9 w-9 flex-col items-center justify-center rounded-full border-2 text-[10px] font-semibold leading-tight ${ringClass}`}
      >
        <span>{reward || '—'}</span>
      </span>
    </div>
  )
}

export default function CheckinMonthCalendar({ month = null }) {
  if (!month?.days?.length) return null

  const { year, month: monthNum, leadBlanks = 0, days, dailyBase } = month
  const blanks = Array.from({ length: leadBlanks }, (_, index) => `blank-${index}`)

  return (
    <div className="mt-6 rounded-xl border border-[var(--site-line)] bg-[var(--site-panel)] p-4">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--site-muted)]">
          签到日历 · {year} 年 {monthNum} 月
        </p>
        <p className="text-[10px] text-[var(--site-faint)]">
          <span className="mr-3 inline-flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-solid border-[#c9a23a]" />
            已领（实线）
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-dashed border-[#d4ba73]" />
            预计（虚线，含每日 {dailyBase}）
          </span>
        </p>
      </div>
      <div className="mb-2 grid grid-cols-7 gap-1 text-center text-[10px] text-[var(--site-muted)]">
        {WEEKDAY.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {blanks.map((key) => (
          <div key={key} aria-hidden />
        ))}
        {days.map((item) => (
          <DayCell key={item.day} item={item} />
        ))}
      </div>
    </div>
  )
}