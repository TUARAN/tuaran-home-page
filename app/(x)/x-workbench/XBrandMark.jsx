export default function XBrandMark({ className = '' }) {
  return (
    <span className={className} aria-hidden="true">
      <svg viewBox="0 0 40 40" fill="none">
        <path
          d="M12 14h8.6a5.6 5.6 0 0 1 0 11.2h-3.2"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M28 26h-8.6a5.6 5.6 0 0 1 0-11.2h3.2"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity=".78"
        />
        <circle cx="12" cy="14" r="2.4" fill="currentColor" />
        <circle cx="28" cy="26" r="2.4" fill="currentColor" />
      </svg>
    </span>
  )
}
