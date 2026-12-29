# 智能卡片编排能力（Card Orchestration）

本版本以 picks1450b 为基线。准备脚本只写隔离目录，不能在运行中的目录重建。宿主目录提供原有语料、审核结果、按钮解析和受控模型接口，不在看板站点调用模型。

1. 在 OAS 的 mango-bridge 中新建私有目录 cards1455，复制本目录的 card-copy、card-plan、card-runtime、prepare-cards、draft-cards、verify-cards 六个 mjs 文件。执行 node cards1455/prepare-cards.mjs，检查入口及基线是否匹配。
2. 执行 node cards1455/draft-cards.mjs。只向既有文本模型提交知识库条目，不发送会话。每批五条，按材料摘要复用已验证文案。超时可重跑，检查 missing 和 card-drafts.json。审核业务条件、活动时间、权益说明，材料变更需要重新生成并重启隔离进程以载入。缺文案不发卡。订单自助入口保留安全短文案。
3. 此版本的三张默认封面已退役。新版本按下方多风格封面流程配置。
4. 运行 node cards1455/verify-cards.mjs 和 node --test cards1455/*.test.mjs cards1455/test.mjs。验证程序用临时签名密钥、独立会话和固定列表路由，不调用投递。核验三种报文、关键词回传、纯文字和悬浮动作。原基线测试中可用条目数为 23，素材变化需复核。bridge.candidate 仅为候选入口，引用路径相对于 mango-bridge 根目录。
5. 看板测试入口复用签名预览，只允许 card、float 两种模拟按钮来源，网页动作只展示域名。测试结果不含投递标识及媒体地址。旧接口缺少 cardPlan 时仅列卡名。正式切换前需发布兼容 B 系列回传编号的看板，再复核入口、排队和审计。未获授权不得切换或发短信。

## 个性化单卡文案（#1461）

以已启用分类图的 cards1455b 为基线。将 live-copy、prepare-live-copy、card-plan、card-runtime 四个 mjs 文件放入全新 live1461 目录，运行 node live1461/prepare-live-copy.mjs。脚本生成隔离候选，不切换正式入口。旧版 cards1455 准备流程若复用新版 card-plan，也要一同复制 live-copy.mjs。

只在现有意图请求中附带可选文案，模型返回的卡片编号须与路由和实际选卡均一致。单次请求内预览、三种投递报文复用同一份提案，不写入共享缓存。校验失败沿用材料版本对应的预制文案。没有模型调用的快捷路径不为文案额外请求模型。看板自动测试可对照「芒果卡多少钱一个月」和「我是学生，想省钱，芒果卡哪款适合我」，以预览标记为准。

在隔离目录执行原有 verify-cards.mjs 和全套测试，核对标准问法、个性化问法、纯文字、多卡及按钮回传。核实候选引用与生产入口、队列和备份后才可切换。回退使用 index.before。

## 悬浮回复排查与文字、卡片顺序（#1467）

文字获受理编号后，单卡和多卡都至少等待 500 毫秒再提交。已用等待提示代替引导语时，从提示受理时起只补足剩余间隔。纯文字不增加等待，未获引导语受理编号不提交卡片。60 秒截止时间不顺延。运营商可能异步投递，需分开核对两段的受理和送达回执。

12 月 29 日 11:43 至 11:46 的队列未发现对应的悬浮回复。卡片网页操作只记录，不能据此判断用户点击了哪个悬浮按钮。云包场的「有哪些权益」标准回传应命中 B10。入口按分钟在实例内计数，记录收到、解析失败、校验不通过、重复、限流、悬浮类型、仅记录和入队等阶段，收到新流量时清理超过 24 小时的分桶。计数不存手机号、消息内容或回传原文。

隔离验证以 live1461 为基线。在新目录 order1467 放置 card-order.mjs、prepare-order.mjs 和两个 fixture。运行 node order1467/prepare-order.mjs，复制 float-replay.fixture 和 delivery-order.fixture 为同目录下的同名 .test.mjs，运行 node --test order1467/*.test.mjs order1467/test.mjs。构建脚本不切换入口。上线前核对基线和待处理队列，保留旧入口便于回退。

## 按条目随机选择飞书封面（#1469）

从业务、玩法问答表的封面列读取每行五个地址，用对应的标准问题或玩法名核对编号，不能依赖行序单独匹配。业务通用场景 UB、AI 玩法通用场景 UA 各十张。对每个原图核对格式、大小及摘要。订阅号白名单直接上传原图，依照接口文档 7.3.5 使用返回的 MaaP 和 H5 素材地址。用户对话期间不访问文档或下载原图。

以 order1467 为基线，把 card-plan、card-runtime、prepare-choice、verify-choice 四个 mjs 文件放入新的 choice1469 目录，运行 node choice1469/prepare-choice.mjs。候选保留文字受理后 500 毫秒的最小间隔。仅在私有目录生成 cover-groups.json，键为 B 或 P 加编号，或 UB、UA。每组存 question（标准问题、玩法名或通用组名）及 styles 数组，每项存从 1 开始的 slot 和平台返回的 asset。只导入已核对条目。在隔离目录运行 node choice1469/verify-choice.mjs，核验有效期、缩略图、三个报文、回传与权限，保留 index.before 用于回退。素材到期前需刷新。

同一条消息按条目缓存抽中的款式，重新组装时再次验证有效性。无匹配专属图时，仅业务和创意玩法按各自通用组回退。新组启用后不再选旧图库。看板在私有 card-preview.json 同目录读取 card-variants.json，以条目编号和款式（如 P3-2、UB-10）索引 JPEG 缩略图，登录后按需加载。预览不返回素材地址。
