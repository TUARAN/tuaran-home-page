// 观点帖分发：各平台产品名（非「短文章」泛称）。

import { getDistributionPlatform } from './platforms.js'

export const SHORT_PLATFORM_PRODUCT = {
  juejin: { label: '掘金沸点', shortLabel: '沸点' },
  twitter: { label: 'X 推文', shortLabel: '推文' },
  zhihu: { label: '知乎想法', shortLabel: '想法' },
  weibo: { label: '微博', shortLabel: '微博' },
  toutiao: { label: '头条微头条', shortLabel: '微头条' },
}

export function shortPlatformProduct(id) {
  const key = String(id || '').trim().toLowerCase()
  const custom = SHORT_PLATFORM_PRODUCT[key]
  const base = getDistributionPlatform(key)
  if (custom) return custom
  return {
    label: base?.label || key,
    shortLabel: base?.shortLabel || key,
  }
}

export function shortPlatformRowLabel(id) {
  return shortPlatformProduct(id).label
}