// 视频版本按制作顺序固定编号，独立于插件版本和推荐顺序。
export const PROMO_FILMS = [
  {
    date: '2027-01-02', filmVersion: 3, model: 'GPT-6.3 Astra', version: '6.2.0', duration: '56 秒',
    title: '从一条评论到一次询价', featured: true,
    description: '摄影师获客、作品推广与平台创作者收益 · 情景演示',
    file: 'creator-20270102.mp4', poster: 'creator-20270102.jpg',
  },
  {
    date: '2027-01-01', filmVersion: 2, model: 'GPT-6.3 Astra', version: '5.53.6', duration: '56 秒',
    title: '从一次对话，写出下一篇',
    description: '七平台 · 普通话女声解说 · 中文字幕 · 功能示意',
    file: 'codex-20270101.mp4', poster: 'codex-20270101.jpg',
  },
  {
    date: '2026-12-23', filmVersion: 1, model: 'Opus 5.6', version: '5.46.0', duration: '50 秒',
    title: '五个平台，一套动作语言',
    description: '五平台 · 配乐动画 · 无旁白',
    file: 'big-interaction-agent-1080p.mp4', poster: 'poster.jpg',
  },
]

export const FEATURED_FILM_INDEX = Math.max(0, PROMO_FILMS.findIndex(item => item.featured))
export const PROMO_COVER = {
  url: 'https://x.2aran.com/resources/big-interaction-promo/' + PROMO_FILMS[FEATURED_FILM_INDEX].poster,
  width: 1920,
  height: 1080,
  alt: PROMO_FILMS[FEATURED_FILM_INDEX].title,
}
