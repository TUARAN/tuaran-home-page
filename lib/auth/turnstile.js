function turnstileSecret() {
  return String(process.env.TURNSTILE_SECRET_KEY || process.env.TURNSTILE_SECRET || '').trim()
}

export function getTurnstileSiteKey() {
  return String(process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || '').trim()
}

export function isTurnstileConfigured() {
  return Boolean(getTurnstileSiteKey() && turnstileSecret())
}

export function getTurnstileHostnames() {
  const raw =
    process.env.TURNSTILE_HOSTNAMES ||
    '2aran.com,www.2aran.com,localhost,127.0.0.1'
  return new Set(
    raw
      .split(',')
      .map((part) => part.trim().toLowerCase())
      .filter(Boolean)
  )
}

/**
 * 服务端 siteverify。未配置密钥时跳过（本地无 widget）；已配置则校验失败直接拒绝。
 */
export async function verifyTurnstileToken({ token, remoteIp, expectedAction }) {
  if (!isTurnstileConfigured()) {
    return { ok: true, skipped: true }
  }

  const action = String(expectedAction || '').trim()
  const expectedHostnames = getTurnstileHostnames()
  const responseToken = String(token || '').trim()

  if (!action || expectedHostnames.size === 0) {
    return { ok: false, error: 'TURNSTILE_MISCONFIGURED' }
  }
  if (!responseToken || responseToken.length > 2048) {
    return { ok: false, error: 'TURNSTILE_REQUIRED' }
  }

  let result
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      signal: AbortSignal.timeout(10_000),
      body: new URLSearchParams({
        secret: turnstileSecret(),
        response: responseToken,
        remoteip: String(remoteIp || '').trim(),
      }),
    })
    if (!response.ok) {
      return { ok: false, error: 'TURNSTILE_UPSTREAM' }
    }
    result = await response.json()
  } catch {
    return { ok: false, error: 'TURNSTILE_UPSTREAM' }
  }

  const hostname = String(result?.hostname || '')
    .trim()
    .toLowerCase()
  if (
    !result?.success ||
    String(result?.action || '') !== action ||
    !expectedHostnames.has(hostname)
  ) {
    return { ok: false, error: 'TURNSTILE_FAILED', hostname, action: result?.action }
  }

  return { ok: true, hostname, action: result.action }
}