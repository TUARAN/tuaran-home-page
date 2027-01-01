/**
 * 大互动共享账号池。日历、插件日报聚合、公开首页智能体卡片都从这里取账号；
 * 账号名称与市场从 accountMatrix.js 读取，保留原来的 X 账号池接口。
 */

import { ACCOUNT_MATRIX } from './accountMatrix.js'
import { INTERACTION_MARKET_EN, INTERACTION_MARKET_ZH, normalizeInteractionMarket } from './marketProfile.js'

export { INTERACTION_MARKET_EN, INTERACTION_MARKET_ZH, normalizeInteractionMarket }

function marketPool(market) {
  return Object.freeze(ACCOUNT_MATRIX
    .filter(row => row.platform === 'x' && row.market === market)
    .map(({ name, handle, market }) => ({ name, handle, market })))
}

export const X_INTERACTION_AGENT_POOL = marketPool(INTERACTION_MARKET_ZH)
export const X_INTERACTION_AGENT_POOL_EN = marketPool(INTERACTION_MARKET_EN)

export function interactionAgentCatalog() {
  return [...X_INTERACTION_AGENT_POOL, ...X_INTERACTION_AGENT_POOL_EN]
}

export function interactionAgentHandles(market) {
  const list = market ? interactionAgentCatalog().filter((entry) => entry.market === market) : interactionAgentCatalog()
  return list.map((entry) => entry.handle)
}

export function normalizeAgentHandle(value) {
  return String(value || '').replace(/^@+/, '').trim()
}

export function findInteractionAgent(handle) {
  const key = normalizeAgentHandle(handle).toLowerCase()
  if (!key) return null
  return interactionAgentCatalog().find((entry) => entry.handle.toLowerCase() === key) || null
}

export function interactionMarketForHandle(handle) {
  return findInteractionAgent(handle)?.market || null
}

export function isEnglishInteractionAgent(handle) {
  return interactionMarketForHandle(handle) === INTERACTION_MARKET_EN
}

export function isChineseInteractionAgent(handle) {
  const market = interactionMarketForHandle(handle)
  return market === INTERACTION_MARKET_ZH || market == null
}