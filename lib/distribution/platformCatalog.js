// 分发控制台的四种内容形态，以及各自的平台清单。
// 清单按产品设计列全。已支持的平台写 playbookId，并且要落在 SUPPORTED_PLAYBOOK_IDS 里。
// 这份文件会被介绍页打进浏览器，不要从这里引用 playbooks.js，免得把整本手册打进去。
// 测试会核对 SUPPORTED_PLAYBOOK_IDS 和手册 id 一致。

const SUPPORTED_PLAYBOOK_IDS = {
  article: new Set(['juejin', 'zhihu', 'twitter', 'weibo', 'csdn', 'xiaohongshu', 'toutiao', '51cto', 'segmentfault', 'wechat', 'douyin-article']),
  short: new Set(['juejin', 'twitter', 'zhihu', 'weibo', 'toutiao']),
  ebook: new Set(),
  opensource: new Set(),
}

function platform(id, label, playbookId = '') {
  return playbookId ? { id, label, playbookId } : { id, label, playbookId: '' }
}

const CATALOG_SOURCE = [
  {
    id: 'short',
    label: '观点',
    verb: '分发观点',
    summary: '即时观点、图文短内容、社区专栏和私域社群。',
    groups: [
      {
        id: 'instant',
        label: '即时观点',
        platforms: [
          platform('weibo', '微博', 'weibo'),
          platform('jike', '即刻'),
          platform('twitter', 'X', 'twitter'),
          platform('zhihu', '知乎-写想法', 'zhihu'),
          platform('juejin', '掘金沸点', 'juejin'),
          platform('maimai', '脉脉'),
          platform('xueqiu', '雪球'),
          platform('bsky', 'Bsky'),
          platform('threads', 'Threads'),
        ],
      },
      {
        id: 'image-note',
        label: '图文短内容',
        platforms: [
          platform('xiaohongshu', '小红书'),
          platform('douyin-image', '抖音(图文)'),
          platform('channels-image', '视频号(图文)'),
          platform('kuaishou-image', '快手(图文)'),
          platform('bilibili', 'B站'),
          platform('instagram', 'Instagram'),
          platform('pinterest', 'Pinterest'),
          platform('facebook', 'Facebook'),
        ],
      },
      {
        id: 'community',
        label: '社区与专栏',
        platforms: [
          platform('zsxq', '知识星球'),
          platform('wechat-image', '微信公众号(图文)'),
          platform('baijiahao', '百家号'),
          platform('douban', '豆瓣'),
          platform('xiaoheihe', '小黑盒'),
          platform('dedao', '得到'),
          platform('toutiao', '微头条', 'toutiao'),
          platform('linkedin', 'LinkedIn'),
          platform('substack', 'Substack'),
          platform('reddit', 'Reddit'),
        ],
      },
      {
        id: 'private',
        label: '私域社群',
        platforms: [
          platform('private-im', '飞书/企微/钉钉社群'),
        ],
      },
    ],
  },
  {
    id: 'article',
    label: '文章',
    verb: '分发文章',
    summary: '媒体、博客、云与开发者社区。',
    groups: [
      {
        id: 'media',
        label: '媒体',
        platforms: [
          platform('wechat', '微信公众号', 'wechat'),
          platform('zhihu', '知乎', 'zhihu'),
          platform('netease', '网易号'),
          platform('weibo', '微博头条', 'weibo'),
          platform('sspai', '少数派'),
          platform('douyin-article', '抖音文章', 'douyin-article'),
          platform('douban', '豆瓣'),
          platform('toutiao', '今日头条', 'toutiao'),
          platform('baijiahao', '百家号'),
          platform('sohu', '搜狐号'),
          platform('bilibili-column', 'B站专栏'),
          platform('twitter', 'Twitter Articles', 'twitter'),
          platform('xiaohongshu', '小红书', 'xiaohongshu'),
        ],
      },
      {
        id: 'blog',
        label: '博客',
        platforms: [
          platform('csdn', 'CSDN', 'csdn'),
          platform('juejin', '掘金', 'juejin'),
          platform('51cto', '51CTO', '51cto'),
          platform('oschina', '开源中国'),
          platform('jianshu', '简书'),
          platform('cnblogs', '博客园'),
          platform('medium', 'Medium'),
          platform('segmentfault', '思否', 'segmentfault'),
          platform('infoq', 'InfoQ'),
        ],
      },
      {
        id: 'cloud',
        label: '云与开发者',
        platforms: [
          platform('tencent-cloud', '腾讯云开发者社区'),
          platform('huawei-cloud-blog', '华为云开发者博客'),
          platform('baidu-qianfan', '百度云千帆'),
          platform('modelscope', 'ModelScope 魔搭'),
          platform('aliyun-dev', '阿里云开发者社区'),
          platform('huawei-dev', '华为开发者文章'),
          platform('alipay-open', '支付宝开放平台'),
          platform('volcengine', '火山引擎开发者社区'),
          platform('elecfans', '电子发烧友'),
        ],
      },
    ],
  },
  {
    id: 'ebook',
    label: '电子书',
    verb: '分发电子书',
    summary: '知识付费与小册、网文小说、电子书长尾。',
    groups: [
      {
        id: 'paid',
        label: '知识付费 / 小册',
        platforms: [
          platform('xiaobot', '小报童'),
          platform('zsxq', '知识星球'),
          platform('juejin-book', '掘金小册'),
          platform('zhihu-yanxuan', '知乎盐选'),
          platform('dedao', '得到'),
          platform('geektime', '极客时间'),
        ],
      },
      {
        id: 'webnovel',
        label: '网文小说',
        platforms: [
          platform('qidian', '起点中文网'),
          platform('fanqie', '番茄小说'),
          platform('qimao', '七猫小说'),
          platform('jjwxc', '晋江文学城'),
          platform('zongheng', '纵横中文网'),
          platform('ciweimao', '刺猬猫'),
        ],
      },
      {
        id: 'longtail',
        label: '电子书长尾',
        platforms: [
          platform('weread', '微信读书'),
          platform('publisher', '传统出版社'),
        ],
      },
    ],
  },
  {
    id: 'opensource',
    label: '开源项目',
    verb: '分发开源项目',
    summary: '开源发布、开发者社区、社交扩散、云与技术生态。',
    groups: [
      {
        id: 'release',
        label: '开源发布',
        platforms: [
          platform('github', 'GitHub'),
          platform('gitee', 'Gitee'),
          platform('gitcode', 'GitCode'),
          platform('gitlab', 'GitLab'),
          platform('producthunt', 'Product Hunt'),
          platform('show-hn', 'Show HN'),
        ],
      },
      {
        id: 'dev-community',
        label: '开发者社区',
        platforms: [
          platform('juejin', '掘金'),
          platform('csdn', 'CSDN'),
          platform('v2ex', 'V2EX'),
          platform('oschina', '开源中国'),
          platform('segmentfault', '思否'),
          platform('infoq', 'InfoQ'),
          platform('devto', 'DEV'),
          platform('medium', 'Medium'),
        ],
      },
      {
        id: 'social',
        label: '社交扩散',
        platforms: [
          platform('weibo', '微博'),
          platform('twitter', 'X'),
          platform('jike', '即刻'),
          platform('reddit', 'Reddit'),
          platform('linkedin', 'LinkedIn'),
          platform('bsky', 'Bsky'),
        ],
      },
      {
        id: 'cloud-eco',
        label: '云与技术生态',
        platforms: [
          platform('tencent-cloud', '腾讯云开发者社区'),
          platform('aliyun-dev', '阿里云开发者社区'),
          platform('huawei-cloud-blog', '华为云开发者博客'),
          platform('huawei-dev', '华为开发者文章'),
          platform('modelscope', 'ModelScope 魔搭'),
          platform('volcengine', '火山引擎开发者社区'),
        ],
      },
    ],
  },
]

function decorateShape(shape) {
  const books = SUPPORTED_PLAYBOOK_IDS[shape.id] || new Set()
  const groups = shape.groups.map((group) => ({
    ...group,
    platforms: group.platforms.map((item) => ({
      ...item,
      supported: Boolean(item.playbookId && books.has(item.playbookId)),
    })),
  }))
  const platforms = groups.flatMap((group) => group.platforms)
  return {
    ...shape,
    groups,
    platforms,
    supported: platforms.filter((item) => item.supported).length,
    total: platforms.length,
  }
}

export const DISTRIBUTION_CATALOG = CATALOG_SOURCE.map(decorateShape)

const CATALOG_BY_ID = new Map(DISTRIBUTION_CATALOG.map((shape) => [shape.id, shape]))

const EXPECTED_TOTALS = { short: 28, article: 31, ebook: 14, opensource: 26 }

for (const shape of DISTRIBUTION_CATALOG) {
  const ids = shape.platforms.map((item) => item.id)
  if (new Set(ids).size !== ids.length) throw new Error(`distribution catalog duplicate id in ${shape.id}`)
  if (shape.total !== EXPECTED_TOTALS[shape.id]) {
    throw new Error(`distribution catalog ${shape.id} total ${shape.total}, expected ${EXPECTED_TOTALS[shape.id]}`)
  }
  const books = SUPPORTED_PLAYBOOK_IDS[shape.id] || new Set()
  const supportedIds = shape.platforms.filter((item) => item.supported).map((item) => item.playbookId)
  for (const id of books) {
    if (!supportedIds.includes(id)) throw new Error(`distribution catalog missing playbook ${shape.id}:${id}`)
  }
  for (const id of supportedIds) {
    if (!books.has(id)) throw new Error(`distribution catalog supported without playbook ${shape.id}:${id}`)
  }
}

export function listDistributionCatalogShapes() {
  return DISTRIBUTION_CATALOG
}

export function getDistributionCatalogShape(shapeId) {
  return CATALOG_BY_ID.get(String(shapeId || '').trim().toLowerCase()) || null
}

export function distributionCatalogShapeLabel(shapeId) {
  return getDistributionCatalogShape(shapeId)?.label || ''
}

export function distributionCatalogStats(shapeId) {
  const shape = getDistributionCatalogShape(shapeId)
  if (!shape) return { supported: 0, total: 0, label: '', verb: '' }
  return { supported: shape.supported, total: shape.total, label: shape.label, verb: shape.verb }
}

export function supportedCatalogPlaybookIds(shapeId) {
  const shape = getDistributionCatalogShape(shapeId)
  if (!shape) return []
  return shape.platforms.filter((item) => item.supported).map((item) => item.playbookId)
}

export function distributionCatalogCanCreate(shapeId) {
  return shapeId === 'article' || shapeId === 'short'
}
