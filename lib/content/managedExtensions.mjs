import { X_REPLY_EXTENSION_PACKAGE } from '../generated/xReplyExtensionPackage.js'
import { SYNCBLOG_EXTENSION_PACKAGE } from '../generated/syncblogExtensionPackage.js'
export const BROWSER_EXTENSION_ARCHIVED = Object.freeze({
  error: 'BROWSER_EXTENSION_ARCHIVED',
  message: '浏览器插件已归档。多平台发文请用东尼分发 Skill；X 互动请用 X 站工作台。',
})

export const MANAGED_EXTENSIONS = Object.freeze({
  x: { id: 'x', title: 'X 大互动智能体', resourceKey: 'resource:x-reply-clipboard-extension', href: 'https://x.2aran.com/extension', docs: 'https://x.2aran.com/theory#quick-start', release: X_REPLY_EXTENSION_PACKAGE },
  'ai-distributor': { id: 'ai-distributor', title: 'AI 分发大师（已停用）', resourceKey: 'resource:syncblog-publisher', href: '/tools/aran-distributor', docs: '/tools/syncblog-publisher/docs', release: SYNCBLOG_EXTENSION_PACKAGE },
})
export const privateExtensionReleaseForKey = key => Object.values(MANAGED_EXTENSIONS).find(item => item.release.objectKey === key)?.release
export const isManagedExtensionResource = key => Object.values(MANAGED_EXTENSIONS).some(item => item.resourceKey === key)
