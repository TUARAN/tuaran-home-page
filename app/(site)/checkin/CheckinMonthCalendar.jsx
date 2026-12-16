const WEEKDAY = ['日', '一', '二', '三', '四', '五', '六']

const RING_RADIUS = 15
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS
const RING_SEGMENTS = 10
const RING_PERIOD = RING_CIRCUMFERENCE / RING_SEGMENTS
const RING_DASH = Number((RING_PERIOD * 0.62).toFixed(3))
const RING_GAP = Number((RING_PERIOD - RING_DASH).toFixed(3))
const RING_DASH_ARRAY = `${RING_DASH} ${RING_GAP}`
const RING_SOLID_ARRAY = `${RING_CIRCUMFERENCE.toFixed(3)} 0`

const RING_STYLE = `
@keyframes checkin-ring-close {
  from { stroke-dasharray: ${RING_DASH_ARRAY}; fill-opacity: 0; }
  to { stroke-dasharray: ${RING_SOLID_ARRAY}; fill-opacity: 1; }
}
@keyframes checkin-ring-pop {
  0% { transform: scale(0.88); }
  62% { transform: scale(1.07); }
  100% { transform: scale(1); }
}
.checkin-ring-close {
  stroke-dasharray: ${RING_SOLID_ARRAY};
  fill-opacity: 1;
  animation: checkin-ring-close 720ms cubic-bezier(0.22, 1, 0.36, 1);
}
.checkin-ring-pop {
  transform-origin: center;
  animation: checkin-ring-pop 720ms cubic-bezier(0.22, 1, 0.36, 1);
}
@media (prefers-reduced-motion: reduce) {
  .checkin-ring-close,
  .checkin-ring-pop {
    animation: none;
  }
}
`

function RingSwatch({ dashed = false }) {
  return (
    <svg viewBox="0 0 36 36" className="inline-block h-3 w-3" aria-hidden>
      <circle
        cx="18"
        cy="18"
        r={RING_RADIUS}
        fill="none"
        strokeWidth="4"
        className={dashed ? 'stroke-[#d4ba73] dark:stroke-amber-700/80' : 'stroke-[#c9a23a] dark:stroke-amber-500'}
        strokeDasharray={dashed ? RING_DASH_ARRAY : undefined}
      />
    </svg>
  )
}

function RewardRing({ claimed, celebrate }) {
  return (
    <svg viewBox="0 0 36 36" className="absolute inset-0 h-9 w-9" aria-hidden>
      <circle
        cx="18"
        cy="18"
        r={RING_RADIUS}
        strokeWidth="2"
        strokeLinecap="butt"
        className={
          claimed
            ? `fill-[#fff6de] stroke-[#c9a23a] dark:fill-amber-950/40 dark:stroke-amber-500 ${celebrate ? 'checkin-ring-close' : ''}`
            : 'fill-transparent stroke-[#d4ba73] dark:stroke-amber-700/80'
        }
        strokeDasharray={celebrate ? undefined : claimed ? RING_SOLID_ARRAY : RING_DASH_ARRAY}
      />
    </svg>
  )
}

function DayCell({ item, celebrateToday = false }) {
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
  const celebrate = Boolean(celebrateToday && isClaimed && item.isToday)
  const tone = isClaimed
    ? 'text-[#7a5b1e] dark:text-amber-100'
    : 'text-[#9a7b32] dark:text-amber-300/90'

  return (
    <div
      className={`flex flex-col items-center gap-1 rounded-lg py-1 text-center ${item.isToday ? 'bg-[#fbf3df] dark:bg-amber-950/30' : ''}`}
      title={item.madeUp ? '补签' : undefined}
    >
      <span className="text-[10px] text-[var(--site-muted)]">{shortDay}</span>
      <span className={`relative flex h-9 w-9 items-center justify-center ${tone} ${celebrate ? 'checkin-ring-pop' : ''}`}>
        <RewardRing claimed={isClaimed} celebrate={celebrate} />
        <span className="relative text-[10px] font-semibold leading-none transition-colors duration-700">{reward || '—'}</span>
      </span>
    </div>
  )
}

export default function CheckinMonthCalendar({ month = null, celebrateToday = false }) {
  if (!month?.days?.length) return null

  const { year, month: monthNum, leadBlanks = 0, days, dailyBase } = month
  const blanks = Array.from({ length: leadBlanks }, (_, index) => `blank-${index}`)

  return (
    <div className="mt-6 rounded-xl border border-[var(--site-line)] bg-[var(--site-panel)] p-4">
      <style>{RING_STYLE}</style>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--site-muted)]">
          签到日历 · {year} 年 {monthNum} 月
        </p>
        <p className="text-[10px] text-[var(--site-faint)]">
          <span className="mr-3 inline-flex items-center gap-1">
            <RingSwatch />
            已领（实线）
          </span>
          <span className="inline-flex items-center gap-1">
            <RingSwatch dashed />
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
          <DayCell key={item.day} item={item} celebrateToday={celebrateToday} />
        ))}
      </div>
    </div>
  )
}
