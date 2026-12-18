/**
 * 解压 offers.compact.json 行向量。
 * 行字段顺序与 scripts/transit/build-snapshot.mjs 保持一致。
 */

export function unpackOfferRow(row, dictionary) {
  const [
    siteSlug,
    model,
    vendor,
    groupIndex,
    labelIndex,
    billing,
    currency,
    multiplier,
    input,
    output,
    cacheRead,
    cacheWrite,
    sourceIndex,
    observedAt,
  ] = row
  return {
    siteSlug,
    model,
    vendor,
    group: dictionary.groups[groupIndex] ?? '',
    channelNatureLabel: dictionary.labels[labelIndex] ?? '',
    billing,
    currency,
    multiplier,
    input,
    output,
    cacheRead,
    cacheWrite,
    source: dictionary.sources[sourceIndex] ?? '',
    observedAt,
  }
}

export function unpackOffers(dictionary) {
  if (!dictionary?.rows?.length) return []
  return dictionary.rows.map((row) => unpackOfferRow(row, dictionary))
}