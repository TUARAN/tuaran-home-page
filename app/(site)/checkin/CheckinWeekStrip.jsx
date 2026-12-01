const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六']

function weekdayLabel(dayKey) {
  const ts = Date.parse(`${dayKey}T12:00:00Z`)
  if (!Number.isFinite(ts)) return ''
  return WEEKDAY[new Date(ts).getUTCDay()]
}

export default function CheckinWeekStrip({ week = [] }) {
  if (!week?.length) return null

  return (
    <div className="mt-6 rounded-xl border border-[var(--site-line)] bg-[var(--site-panel)] p-4">
      <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--site-muted)]">近 7 日签到记录</p>
      <div className="grid grid-cols-7 gap-1.5">
        {week.map((item) => {
          const label = weekdayLabel(item.day)
          const shortDay = item.day?.slice(5) || ''
          const checked = item.checked
          const isToday = item.today
          return (
            <div
              key={item.day}
              className={`flex flex-col items-center gap-1 rounded-lg px-1 py-2 text-center ${
                isToday ? 'bg-[#fbf3df] dark:bg-amber-950/30' : ''
              }`}
            >
              <span className="text-[10px] text-[var(--site-muted)]">{label}</span>
              <span
                className={`text-[13px] font-semibold ${
                  checked ? 'text-[#7a5b1e] dark:text-amber-200' : 'text-[var(--site-faint)]'
                }`}
                title={item.madeUp ? '补签' : undefined}
              >
                {checked ? '🔥' : '·'}
              </span>
              <span className="text-[9px] text-[var(--site-faint)]">{shortDay}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}