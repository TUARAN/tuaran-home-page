// 多模态译文助手文章质量评分维度正本。改维度时新增版本条目，旧稿仍按写入时的 rubric_version 展示。
// 页面按 id 渲染分值与理由，label / hint 从本文件读取，不把维度结构写进 JSX。

export const ARTICLE_QUALITY_RUBRIC_V2027_01_01 = {
  version: '2027-01-01',
  updatedAt: '2027-01-01T23:06:00+08:00',
  confirmedNote: '站长 2027-01-01 23:06（北京时间）确认「先这样」',
  scale: 100,
  pointsPerDimension: 20,
  dimensions: [
    {
      id: 'zh_naturalness',
      label: '中文感',
      hint: '读起来像中文写成的，没有机翻腔、公文腔和词典直译。',
    },
    {
      id: 'web_vibe',
      label: '网感',
      hint: '有当下中文互联网的语感和节奏，可以口语，但不油、不硬蹭梗。',
    },
    {
      id: 'readable_pro',
      label: '易读与专业',
      hint: '好读，术语仍然准确，先把意思说成人话，再带上术语。',
    },
    {
      id: 'de_ai_flavor',
      label: '去除 AI 味',
      hint: '少套话、少拔高、少一段段一样长的报告腔，并避开「不是 X，而是 Y」这类站内禁语。',
    },
    {
      id: 'personal_voice',
      label: '个人风格',
      hint: '能看出是一个具体的人在写。转译稿不把原作者改成另一种声口；这一项看中文叙述像不像本站的人在讲，以及编者简评里有没有自己的位置。',
    },
  ],
}

/** @type {Record<string, typeof ARTICLE_QUALITY_RUBRIC_V2027_01_01>} */
export const ARTICLE_QUALITY_RUBRIC_REGISTRY = {
  [ARTICLE_QUALITY_RUBRIC_V2027_01_01.version]: ARTICLE_QUALITY_RUBRIC_V2027_01_01,
}

export const ACTIVE_ARTICLE_QUALITY_RUBRIC = ARTICLE_QUALITY_RUBRIC_V2027_01_01

export function getArticleQualityRubric(version) {
  const key = String(version || '').trim()
  if (key && ARTICLE_QUALITY_RUBRIC_REGISTRY[key]) return ARTICLE_QUALITY_RUBRIC_REGISTRY[key]
  return null
}

export function listArticleQualityRubrics() {
  return Object.values(ARTICLE_QUALITY_RUBRIC_REGISTRY)
}