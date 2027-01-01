import { interactionAgentHandles } from '../../interaction/agentPool.js'
import { registeredHandle } from './monitorPublic.js'

// 站长已公开的运营账号。主账号复用公开联系渠道，其他账号取自 2027-01-01 的展示名单。
// 新设备和新用户的心跳不能自动把账号加入产品页。
const extraHandles = {
  juejin: ['1549656962134619'],
  csdn: ['anthony1453'],
  zhihu: ['c713c11cc0a78319d77fb47a1382e7d8'],
  toutiao: ['ciygyjo0gblovxloq2ifo15hvnvf8uasjrsewkd_'],
}

export function showcaseAccounts(platform) {
  const handles = platform === 'x'
    ? interactionAgentHandles()
    : [registeredHandle(platform), ...(extraHandles[platform] || [])]
  return [...new Set(handles.filter(Boolean).map(handle => handle.toLowerCase()))]
}
