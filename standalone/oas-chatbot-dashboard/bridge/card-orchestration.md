# 智能卡片编排能力（Card Orchestration）

本版本以 picks1450b 为基线。准备脚本只写隔离目录，不能在运行中的目录重建。宿主目录提供原有语料、审核结果、按钮解析和受控模型接口，不在看板站点调用模型。

1. 在 OAS 的 mango-bridge 中新建私有目录 cards1455，复制本目录的 card-copy、card-plan、card-runtime、prepare-cards、draft-cards、verify-cards 六个 mjs 文件。执行 node cards1455/prepare-cards.mjs，检查入口及基线是否匹配。
2. 执行 node cards1455/draft-cards.mjs。只向既有文本模型提交知识库条目，不发送会话。每批五条，按材料摘要复用已验证文案。超时可重跑，检查 missing 和 card-drafts.json。审核业务条件、活动时间、权益说明，材料变更需要重新生成并重启隔离进程以载入。缺文案不发卡。订单自助入口保留安全短文案。
3. 优先用已审核的同名封面。可在隔离目录 cover-tags.json 按已审核通用图素材名称配置 category 和 keywords，类别为 shows、creative、benefits，同类最长关键词优先。分类兜底图的素材名分别为影视娱乐通用封面、创意互动通用封面、会员权益通用封面。未入库或未通过审核的图片不能用于投递。白名单号可直接上传 covers 下的三张图。查询素材列表核对审核状态、有效期和 MaaP 地址后，将三个素材对象并入候选目录 extra.json 的 matched 数组。保留已有专属素材，不能直接把文件路径当作 MaaP 地址。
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
