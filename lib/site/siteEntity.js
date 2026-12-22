// 站点实体唯一定义（GEO「实体与身份」层）：Person / WebSite 只在站点外壳定义一次，
// 文章、调研、富页面的 author / publisher 用 @id 引用，避免各页各写一套 sameAs。

export const SITE_URL = 'https://2aran.com'
export const PERSON_ID = `${SITE_URL}/#person`
export const WEBSITE_ID = `${SITE_URL}/#website`
export const PERSON_NAME = '涂阿燃'
export const PERSON_ALTERNATE_NAMES = ['TUARAN', 'tuaran', '掘金安东尼', '安东尼404', '2aran.com']

/** author / publisher 引用：带 name 便于不解析 @id 的抓取方读出作者。 */
export function personRef() {
  return { '@type': 'Person', '@id': PERSON_ID, name: PERSON_NAME, url: SITE_URL }
}

export function buildSiteEntityGraph({ sameAs = [], description = '', headline = '' } = {}) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person',
        '@id': PERSON_ID,
        name: PERSON_NAME,
        alternateName: PERSON_ALTERNATE_NAMES,
        url: SITE_URL,
        ...(headline ? { headline } : {}),
        ...(description ? { description } : {}),
        sameAs,
      },
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        name: '涂阿燃的网络日志',
        url: SITE_URL,
        inLanguage: 'zh-CN',
        publisher: { '@id': PERSON_ID },
      },
    ],
  }
}
