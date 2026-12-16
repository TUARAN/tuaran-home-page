/** Hostname without port, lowercased. */
export function normalizeHostname(host) {
  return String(host || '').split(':')[0].toLowerCase()
}

/** Cloudflare Pages previews for the public `tuaran` project (`*.tuaran.pages.dev`). */
export function isTuaranPublicPagesPreviewHost(host) {
  const h = normalizeHostname(host)
  return h === 'tuaran.pages.dev' || h.endsWith('.tuaran.pages.dev')
}

/** Cloudflare Pages previews for the `tuaran-admin-git` project. */
export function isTuaranAdminPagesPreviewHost(host) {
  const h = normalizeHostname(host)
  return h === 'tuaran-admin-git.pages.dev' || h.endsWith('.tuaran-admin-git.pages.dev')
}

/** Official tuaran Pages preview deployments that must use host-only session cookies. */
export function isTuaranOfficialPreviewHost(host) {
  return isTuaranPublicPagesPreviewHost(host) || isTuaranAdminPagesPreviewHost(host)
}