// 热榜标题里的中文人名抽取：通用词典 + 规则，不维护逐平台明星名单。
// 1) 先命中公开人物词典（中文姓名 + 常见音译外国人名，长词优先）；
// 2) 再对剩余片段按姓氏、复姓、名字用字、非人名尾字、语境线索做规则识别。
// 产出用于「热度人物」聚合，宁可漏掉少数生僻名，也不把机构、地名、普通词语当成人名。

const SINGLE_SURNAMES = new Set(
  '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤常康牛樊兰殷颜倪鲁葛伍辛练房狄霍焦温骆裴缪简饶解时齐麦纪舒屈项祝左詹关章凌毕单季游阳容农甘岑卫闵庞卞姬冉栾隋粟冼燕冀浦尚封储原楚佟阎巫巩池商鲍佘虞车窦'.split(
    '',
  ),
)

const COMPOUND_SURNAMES = [
  '欧阳',
  '上官',
  '司马',
  '东方',
  '诸葛',
  '独孤',
  '南宫',
  '慕容',
  '宇文',
  '长孙',
  '皇甫',
  '令狐',
  '轩辕',
  '尉迟',
  '公孙',
  '端木',
  '司徒',
  '司空',
  '夏侯',
  '太史',
]

// 常见名字用字（用于校验候选的后一两个字确实像名字，而不是动词或普通词）。
const GIVEN_CHARS = new Set(
  '伟芳娜敏静丽强磊洋艳勇军杰娟涛明超秀霞平刚桂英华玉兰红辉鹏飞鑫波斌宇浩凯欣怡婷雪琳晶颖倩璐妍婉雅琪瑶璇蓓蕾薇蓉菲萌芸茜晴洁慧巧美佳嘉思雨露梦诗涵萱诺依然茹蕊蔚蓝青春梅菊竹松柏枫桐楠榕槿樱梓悦馨宁安琦琅环佩珊瑚瑞珏琛璟瑾璋璨玥睿哲博文武彬毅坚猛壮威震霆云龙虎彪鹰鹤鸿雁燕雀鸽海江河湖溪泉源渊泽润澈澄澜浪潮汐沅湘渝潇洒熏煜烨灿焕炜炫焱阳晖昕晗昭晨旭昀昇昌朗亮光耀煌烁熙熹曦曜昱显晚晓曙晏景暄暖煦夏秋冬朝夕旦暮辰宿星天玄黄洪荒乾坤锦绣绮罗绫绸缎纱绢绘纯素简约致远志豪建国立新文明静轩昊峰龙起飞强亮星宇超级神兽精灵宝可儿欢乐福禄寿喜财顺和平泰康健嘉懿俊逸朗清朗朗然诺言笑颜如玉心如月明星稀玲珑剔透琥珀琉璃翡翠珍珠玛瑙珊瑚翡翠靖锋骁小大子一二木水火土金田'.split(
    '',
  ),
)

// 不能作为名字结尾的字：动词、虚词、抽象名词、地理/机构尾字。
const NON_NAME_TAIL = new Set(
  '的了是在有和与及或被把让给向过着吗呢吧啊么之其此该类等种个们就都而说称曝晒发问看想要会能可去来到做吃喝玩买用打骂哭笑怒怼赞评转回带拿放送卖借还欠赚赔涨跌开盘买卖报写道透露官宣回应否认承认表示宣布担任成为现身亮相去世逝世离世病逝诞辰结婚离婚恋情分手复合怀孕生子产女庆生同台领奖获奖夺冠击败战胜不敌输给出演主演执导导演演唱会新歌专辑代言签约解约转会加盟退役退役退赛退圈复出住院手术被捕获刑起诉胜诉败诉报警道歉致歉发文官宣'.split(
    '',
  ),
)

const GEO_TAIL = new Set('省市县区州镇乡村路街桥港站台网报刊社院校厂店馆园场队班委厅局部院行矿司'.split(''))

// 候选后紧跟这些词时，候选更可能是机构、地名而不是人名。
const ORG_SUFFIX_PATTERN =
  /^(大学|学院|公司|集团|股份|银行|医院|法院|警方|公安|政府|市委|省委|市政府|省政府|景区|博物馆|酒店|机场|车站|平台|协会|联赛|战队|中学|小学|研究院|交易所|商城|总部|分局|支队|大队|中队|基地|广场|小区|花园|大厦|公寓|有限|控股|科技|传媒|影业|游戏|官方|账号|品牌|账号|汽车|手机|旗舰|门店|工厂|实业|投资|资本|基金|证券|保险|地产|物业|能源|电力|铁路|航空|港务|日报|晚报|时报|周刊|频道|卫视|广播|通讯|网络|数据|智能|电子|电气|重工|机械|化工|医药|药业|食品|酒业|乳业|农业|牧业|渔业|林业|矿业|钢铁|水泥|建材|家居|服饰|纺织|珠宝|钟表|眼镜|餐饮|酒店|旅游|文化|教育|体育|娱乐|影城|院线)/

// 常见「姓 + 字」但不是人名的词。
const NON_PERSON_WORDS = new Set([
  '周末', '周年', '周期', '周围', '周报', '周四', '周五', '周一', '周二', '周三', '周六', '周日',
  '高速', '高铁', '高温', '高考', '高光', '高效', '高级', '高管', '高薪', '高烧', '高调', '高校',
  '高院', '高架', '高额', '高端', '高新', '高压', '高原', '高山', '高中', '高估', '高开', '高走',
  '高企', '高发', '高分', '高清', '高冷', '高燃', '高达', '高能', '高价', '高楼', '高层', '高等',
  '金价', '金融', '金额', '金牌', '金属', '黄金', '金饰', '金店', '金钱', '金色', '金黄', '金条',
  '金币', '金奖', '金秋', '金钟', '金句', '金主', '金矿', '金婚', '金九', '金马', '金曲',
  '白酒', '白色', '白天', '白宫', '白费', '白云', '白纸', '白开水', '白月光', '白露', '白鹿原',
  '白虎', '白马', '白条', '白嫖',
  '方面', '方式', '方法', '方向', '方案', '方便', '方方', '于是', '对于', '由于', '处于', '位于',
  '属于', '等于', '关于', '至于', '尤其', '极其', '极为', '马上', '马虎', '马路', '马甲', '马克',
  '马车', '马赛克', '许多', '许可', '允许', '承诺', '谢谢', '感谢', '多谢', '谢幕', '谢绝',
  '胡闹', '胡说', '胡乱', '胡椒', '胡同', '湖北', '湖南', '护理', '何况', '何时', '任何', '任务',
  '任职', '任免', '任选', '任由', '江西', '江苏', '江南', '江边', '江山', '浙江', '石头', '石桥',
  '石块', '石油', '石榴', '石墨', '石狮', '钱款', '钱包', '钱币', '万元', '万家', '万一', '千万',
  '万事', '万物', '万能', '万幸', '万州', '万达', '汤圆', '汤面', '常常', '常规', '常见', '常年',
  '常客', '常温', '常用', '常驻', '康复', '康养', '牛肉', '牛奶', '牛角', '牛仔', '牛排', '牛皮',
  '龙年', '龙舟', '龙头', '龙虾', '龙眼', '龙凤', '夏天', '夏季', '夏日', '夏装', '钟表', '钟点',
  '钟声', '钟楼', '钟情', '温度', '温柔', '温情', '温泉', '温习', '温州', '陆续', '陆军', '陆地',
  '顾问', '顾客', '顾忌', '顾全', '顾及', '史书', '史上', '史学', '史诗', '史前', '毛毯', '毛巾',
  '毛衣', '毛笔', '毛病', '毛坯', '毛线', '毛豆', '孔雀', '孔子', '孔明', '孔庙', '孔洞', '单车',
  '单纯', '单独', '单日', '单元', '单双', '时间', '时代', '时刻', '时期', '时尚', '时装', '时差',
  '时政', '时尚', '解压', '解决', '解释', '解放', '解散', '解密', '解锁', '解约', '行程', '行动',
  '行业', '行政', '行为', '行李', '行驶', '行驶', '向阳', '阳光', '阳台', '周日', '车站', '车子',
  '车牌', '车票', '车主', '车速', '车间', '车辆', '车间', '池州', '商城', '商铺', '商业', '商量',
  '周围', '门禁', '关闭', '关键', '关系', '关注', '关于', '关卡', '兰州', '兰州', '齐声', '齐齐',
  '齐鲁', '齐国', '解放', '房子', '房间', '房东', '房屋', '房贷', '房贷', '防城', '防范',
])

const CUE_PATTERN =
  /(曝|爆料|回应|发文|官宣|宣布|去世|逝世|离世|病逝|自曝|报警|道歉|致歉|现身|亮相|同台|领奖|获奖|夺冠|击败|战胜|不敌|输给|出演|主演|执导|导演|演唱会|新歌|专辑|结婚|离婚|恋情|求婚|订婚|生子|怀孕|生日|庆生|工作室|粉丝|坦言|透露|承认|否认|起诉|胜诉|获刑|被捕|住院|手术|复出|退圈|退赛|退役|转会|加盟|签约|解约|献唱|配音|监制|出品|代言|老板|医生|老师|教授|院士|律师|作家|歌手|演员|主持人|冠军|选手|主播|博主|网红)/

// 三字候选的后两字若只是普通词语（如「健康」「喜欢」「雨雪」），说明只是跨词边界拼出来的假名。
const COMMON_TAIL_WORDS = new Set([
  '健康', '喜欢', '雨雪', '雨中', '天气', '新规', '新娘', '新郎', '伴郎', '伴娘', '百万', '千金',
  '平安', '明星', '粉丝', '出道', '回国', '警方', '官方', '回应', '突发', '最新', '消息', '视频',
  '直播', '节目', '电影', '剧集', '综艺', '春晚', '跨年', '元旦', '中秋', '国庆', '冬至', '立春',
  '除夕', '春节', '新闻', '发布', '通报', '宣布', '曝光', '现场', '画面', '网友', '评论', '热搜',
  '河北', '河南', '湖南', '湖北', '山东', '山西', '广东', '广西', '江苏', '江西', '浙江', '四川',
  '陕西', '甘肃', '云南', '贵州', '福建', '安徽', '辽宁', '吉林', '青海', '海南', '台湾', '香港',
  '澳门', '北京', '上海', '天津', '重庆', '南京', '杭州', '成都', '武汉', '西安', '广州', '深圳',
])

// 公开人物词典：常见公众人物与高频音译外国人名，属于通用词典的一部分。
const KNOWN_NAMES = new Set([
  '金靖', '窦骁', '安雯', '王楚然', '黄景瑜', '佘诗曼', '胡歌', '林允', '孙浩', '周深', '张凌赫', '肖战', '杨紫',
  '胡先煦', '李宛妲', '谭松韵', '刘学义', '张萌', '关晓彤', '任嘉伦', '虞书欣', '许飞', '蒙淇淇',
  '罗家英', '吴镇宇', '费曼', '吴彦祖', '吴京', '单依纯', '莫言', '余华', '朱铭骏', '张水华',
  '周佑凌', '张杰', '谢娜', '何炅', '杨幂', '赵丽颖', '迪丽热巴', '易烊千玺', '王源', '王俊凯',
  '王一博', '赵露思', '白鹿', '鞠婧祎', '成毅', '林更新', '宋茜', '柳岩', '李晨', '苏有朋',
  '钟汉良', '林志颖', '张智霖', '马嘉祺', '宋亚轩', '刘耀文', '张真源', '贺峻霖', '丁程鑫',
  '朱志鑫', '梓渝', '陈奕恒', '田栩宁', '王橹杰', '左奇函', '陈浚铭', '刘德华', '张学友',
  '郭富城', '黎明', '周杰伦', '蔡依林', '林俊杰', '王力宏', '邓紫棋', '孙燕姿', '那英', '汪峰',
  '华晨宇', '薛之谦', '毛不易', '李荣浩', '张惠妹', '王菲', '谢霆锋', '张柏芝', '舒淇', '汤唯',
  '章子怡', '周迅', '林心如', '陈坤', '黄子韬', '鹿晗', '张艺兴', '沈腾', '马丽', '贾玲',
  '黄渤', '徐峥', '王宝强', '雷佳音', '张译', '于和伟', '孙红雷', '黄晓明', '邓超', '陈赫',
  '郑恺', '沙溢', '郭麒麟', '岳云鹏', '小沈阳', '宋小宝', '杨迪', '撒贝宁', '董卿', '康辉',
  '李思思', '王冰冰', '李佳琦', '董宇辉', '罗永浩', '俞敏洪', '张雪峰', '郭德纲', '于谦',
  '大张伟', '李雪琴', '徐志胜', '汪涵', '向佐', '郭碧婷', '陈乔恩', '吴奇隆', '古天乐',
  '梁朝伟', '刘青云', '张家辉', '甄子丹', '李连杰', '成龙', '周星驰', '张艺谋', '冯小刚',
  '陈凯歌', '贾樟柯', '刘慈欣', '韩寒', '郭敬明', '马云', '马化腾', '雷军', '刘强东', '任正非',
  '余承东', '周鸿祎', '张一鸣', '梁文锋', '王兴', '黄峥', '丁磊', '李彦宏', '张朝阳', '董明珠',
  '曹德旺', '钟睒睒', '王健林', '王思聪', '贾跃亭', '李想', '李斌', '何小鹏', '曾毓群', '王传福',
  '孙颖莎', '王楚钦', '樊振东', '马龙', '张继科', '陈梦', '王曼昱', '全红婵', '陈芋汐', '谷爱凌',
  '苏炳添', '徐梦桃', '郑钦文', '潘展乐', '朱婷', '张雨霏', '汪顺', '孙杨', '林丹', '姚明',
  '易建联', '周琦', '郭艾伦', '武磊', '王霜', '吴宜泽', '周跃龙', '丁俊晖', '霍启刚', '郭晶晶',
  '霍震霆', '何鸿燊', '何超琼', '向华强', '陈岚', '张兰', '汪小菲', '大S', '小S', '具俊晔',
  '李亚鹏', '王菲', '张雨绮', '黄圣依', '杨子', '葛夕', '留几手', '麦琳', '李行亮', '杨笠',
  '李诞', '池子', '王建国', '呼兰', '何同学', '李子柒', '张同学', '郭聪明', '疯狂小杨哥',
  '辛巴', '辛有志', '广东夫妇', '垫底辣孩', '彭十六', '一条小团团', 'papi酱', 'Papi酱',
  '特朗普', '拜登', '马斯克', '扎克伯格', '普京', '泽连斯基', '内塔尼亚胡', '莫迪', '马克龙',
  '高市早苗', '黄仁勋', '库克', '比尔·盖茨', '盖茨', '巴菲特', '贝索斯', '奥特曼', '泰勒',
  '梅西', '姆巴佩', '库里', '詹姆斯', '杜兰特', '东契奇', '内马尔', '哈兰德', '德约科维奇',
  '纳达尔', '费德勒', '阿尔卡拉斯', '金正恩', '石破茂', '李在明', '尹锡悦', '佩洛西', '万斯',
  '鲁比奥', '拉夫罗夫', '塔斯社', 'arXiv',
].filter((name) => /^[\u3400-\u9fffA-Za-z·]+$/.test(name)))

const HAN_PATTERN = /^[\u3400-\u9fff]+$/

function isHan(value) {
  return HAN_PATTERN.test(value)
}

function hasCovered(covered, start, length) {
  for (let index = start; index < start + length; index += 1) {
    if (covered[index]) return true
  }
  return false
}

function passesOrgSuffixCheck(text, end) {
  const tail = text.slice(end, end + 2)
  if (!tail) return true
  return !ORG_SUFFIX_PATTERN.test(tail)
}

function isValidRuleName(text, start, length, givenStart = 1) {
  const candidate = text.slice(start, start + length)
  if (candidate.length !== length || !isHan(candidate)) return false
  if (NON_PERSON_WORDS.has(candidate)) return false
  if (!passesOrgSuffixCheck(text, start + length)) return false
  const chars = [...candidate]
  if (length - givenStart === 1) {
    const only = chars[givenStart]
    return GIVEN_CHARS.has(only) && !GEO_TAIL.has(only) && !NON_NAME_TAIL.has(only)
  }
  const given = chars.slice(givenStart)
  if (!given.every((char) => GIVEN_CHARS.has(char))) return false
  if (COMMON_TAIL_WORDS.has(candidate.slice(1))) return false
  const last = chars[chars.length - 1]
  if (NON_NAME_TAIL.has(last) || GEO_TAIL.has(last)) return false
  if (given.some((char) => '的了是在有和与及或被把让给向过着吗呢吧啊么'.includes(char))) return false
  return true
}

function matchRuleName(text, start, covered) {
  const compound = COMPOUND_SURNAMES.find((surname) => text.startsWith(surname, start))
  if (compound) {
    for (const length of [4, 3]) {
      if (start + length > text.length) continue
      if (hasCovered(covered, start, length)) continue
      if (isValidRuleName(text, start, length, 2)) return text.slice(start, start + length)
    }
    return ''
  }
  if (!SINGLE_SURNAMES.has(text[start])) return ''
  for (const length of [3, 2]) {
    if (start + length > text.length) continue
    if (hasCovered(covered, start, length)) continue
    const candidate = text.slice(start, start + length)
    if (!isValidRuleName(text, start, length)) continue
    if (length === 2) {
      const window = `${text.slice(Math.max(0, start - 6), start)}|${text.slice(start + 2, start + 8)}`
      if (!CUE_PATTERN.test(window) && !KNOWN_NAMES.has(candidate)) continue
    }
    return candidate
  }
  return ''
}

export function extractPersonNames(title) {
  const text = String(title || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text || !/[\u3400-\u9fff]/.test(text)) return []

  const hits = []
  for (let index = 0; index < text.length; ) {
    let matched = ''
    for (let length = Math.min(7, text.length - index); length >= 2; length -= 1) {
      const piece = text.slice(index, index + length)
      if (KNOWN_NAMES.has(piece)) {
        matched = piece
        break
      }
    }
    if (matched) {
      hits.push({ start: index, end: index + matched.length, name: matched })
      index += matched.length
    } else {
      index += 1
    }
  }

  const covered = new Uint8Array(text.length)
  for (const hit of hits) {
    for (let index = hit.start; index < hit.end; index += 1) covered[index] = 1
  }

  const found = new Map()
  for (const hit of hits) {
    if (!found.has(hit.name)) found.set(hit.name, hit.start)
  }

  for (let index = 0; index < text.length; ) {
    if (covered[index]) {
      index += 1
      continue
    }
    const candidate = matchRuleName(text, index, covered)
    if (candidate) {
      if (!found.has(candidate)) found.set(candidate, index)
      index += candidate.length
    } else {
      index += 1
    }
  }

  return [...found.entries()].sort((left, right) => left[1] - right[1]).map(([name]) => name)
}

export const PERSON_LEXICON_STATS = {
  surnames: SINGLE_SURNAMES.size,
  compoundSurnames: COMPOUND_SURNAMES.length,
  givenChars: GIVEN_CHARS.size,
  knownNames: KNOWN_NAMES.size,
  stopWords: NON_PERSON_WORDS.size,
}
