import { EMAIL_AUTH_FRIENDLY_COPY } from '../../../lib/auth/emailVerificationGate'

const boxClassName =
  'rounded-xl border border-[#e0dcd4] bg-[#faf6f0] px-4 py-3.5 text-sm leading-relaxed text-[#5a584f] dark:border-[#3a4249] dark:bg-[#1a2229] dark:text-[#b8c0c4]'

export function EmailAuthUnifiedNotice() {
  return (
    <div className={boxClassName}>
      <p className="m-0 font-semibold text-[#3f3e39] dark:text-[#e8ebe6]">一个按钮就够</p>
      <p className="mb-0 mt-1.5">{EMAIL_AUTH_FRIENDLY_COPY.unifiedLead}</p>
      <p className="mb-0 mt-2 text-xs text-[#7a7870] dark:text-[#949da1]">{EMAIL_AUTH_FRIENDLY_COPY.pendingReminder}</p>
    </div>
  )
}

/** @deprecated 使用 EmailAuthUnifiedNotice */
export function EmailAuthRegisterNotice() {
  return <EmailAuthUnifiedNotice />
}

/** @deprecated 使用 EmailAuthUnifiedNotice */
export function EmailAuthLoginNotice() {
  return <EmailAuthUnifiedNotice />
}