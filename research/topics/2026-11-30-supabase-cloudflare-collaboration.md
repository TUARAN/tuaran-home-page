---
title: Supabase 能力全景 × Cloudflare 协作架构：从二选一到分层协作
category: topics
date: 2026-11-30
time: 15:45
tags: [Supabase, Cloudflare, Workers, Hyperdrive, RLS, Postgres, BaaS, 边缘计算, 架构设计, 技术选型]
summary: 把 Supabase 拆到「一个网关、七个服务、一个 Postgres」来看它的能力与边界，再按五条通道说明它和 Cloudflare 怎么接、接在哪一层，并标出 2026 年已经变化、会让旧教程失效的事实。
tldr: Supabase 是「Postgres 加一圈开源件」的产品化封装，能力宽度极高，上限由单机 Postgres 决定；它和 Cloudflare 是分层互补，重叠只在计算、数据库、存储三层。落地五条通道里，supabase-js 走 PostgREST 有 RLS 兜底，Hyperdrive 直连 Postgres 则 RLS 不生效，权限必须写在应用层。2026 年的新 API keys、非对称 JWT 加 JWKS、@supabase/server 与 Read Replicas 地理路由让很多旧写法失效。
topic_type: tech
tech_type: web_cloud
subjects: [web_cloud]
content_type: analysis
assistance: workbuddy
model: hunyuan-hy
show_assistance: false
review_ready: false
ad_eligible: false
auto_images: false
pv: 0
---

> 适用边界：面向个人站点、SaaS 与边缘全栈的选型决策。价格与限额核对到 2026-11-30，实际以官方实时页面为准；第三方实测的延迟与成本数字只作量级参考，不作基准。

## 一、先给结论

**Supabase 的定位是「Postgres 加一圈开源件的产品化封装」。** 它把 PostgreSQL 做到接近 Firebase 的使用体验，再围绕这个库组装 Auth、REST、Realtime、Storage、Functions。能力宽度极高，代价是所有能力都长在一台单区域 Postgres 上，扩展上限由这台机器决定。

**它和 Cloudflare 是分层关系。** Cloudflare 管边缘（接入、缓存、计算、对象分发），Supabase 管后端事实（Postgres、Auth、RLS、Realtime、事务）。真正重叠的只有计算、数据库、存储三层；Auth、RLS、Realtime、Postgres 扩展这四项 Cloudflare 没有对位产品，而边缘网络与缓存层 Supabase 也没有。

**协作有五条通道**：CDN / WAF 前置、`supabase-js` 走 PostgREST、Hyperdrive 直连 Postgres、S3 协议打通 R2、AI 与向量分工。其中「SDK 路径有 RLS、Hyperdrive 路径没有 RLS」是整套组合里最容易出安全事故的分叉。

**2026 年有一批关键变化**：新 API keys、非对称 JWT 加 JWKS 本地验签、跨运行时的 `@supabase/server`、Read Replicas 地理路由、S3 兼容 Storage、Edge Functions 的 S3 文件系统、Hyperdrive 大幅提额。照着 2024 年的教程写代码，很多地方会直接跑不通。

两个方向都会低估对方：只把 Cloudflare 当 CDN 给 Supabase 加速，等于放弃边缘计算与缓存；拿 D1 当中央关系库去替代 Postgres，等于放弃 JOIN、事务、RLS 与扩展生态。

## 二、Supabase 到底能干嘛

一句话：把 PostgreSQL 做得像 Firebase 一样易用，再围绕它组装一整套开源后端组件。

### 2.1 一个网关、七个服务、一个 Postgres

官方架构的核心事实是：**每个项目对应一台独立的 Postgres 实例**，其它组件都是围绕它的卫星服务，最终都回到这个库读写、套用 RLS 策略。请求路径统一为「客户端 → 网关 → 目标服务 → Postgres」。

| 组件 | 职责 | 底层 / 语言 | 对协作的含义 |
|---|---|---|---|
| Postgres | 唯一真相来源，完整 SQL、事务、扩展，可直连 | PostgreSQL，50+ 扩展 | Hyperdrive 直连的就是它 |
| GoTrue（Auth） | JWT 签发，OAuth / Magic Link / MFA / SSO，用户数据在 `auth` schema | Go | JWT 与 RLS 联动，JWKS 可本地验签 |
| PostgREST | 读 schema 自动生成 REST API，`pg_graphql` 补 GraphQL | Haskell | `supabase-js` 走的是 HTTP，不占连接数 |
| Realtime | Broadcast / Postgres Changes / Presence | Elixir 加复制日志 | 长连接 WebSocket，无状态 Worker 不能直接持有 |
| Storage API | 对象存储，元数据存 Postgres，权限复用 RLS，S3 协议兼容（GA） | Node / TS | 可用 S3 SDK，自托管可换 R2 后端 |
| Edge Functions | 边缘 TypeScript 函数，天然带 Supabase 上下文 | Deno / V8 | 与 Workers 属同层竞合 |
| Supavisor | 多租户连接池，已取代 PgBouncer | Elixir | serverless 环境必须用池化串 6543 |
| Envoy + Studio + postgres-meta | API 网关、控制台、管理 API | C++ / TS | 网关是所有外部请求的统一入口 |

早期架构页里的网关写的是 Kong，现行官方文档已经换成 Envoy；连接池 PgBouncer 在 2025 年初弃用，旧的连接串需要迁移。这两处是分辨教程新旧的快捷标志。

官方列出的设计原则比组件清单更能解释产品形态：一切可独立运行、一切互相集成、只提供原语而不是堆功能、坚持可移植（`pg_dump` 能迁出）、不 fork Postgres 而是回馈上游。推论很直接：每一项能力都是标准开源件的产品化封装，因此可以被单独替换。这既是它最大的优点，也是它能被 Cloudflare 拆开组合的根本原因。

### 2.2 能力矩阵

官方给的心智模型实用：**数据形态的逻辑放进 Postgres（触发器、函数、RPC），集成形态的逻辑放到边缘（Webhook、第三方调用、任何持有密钥的代码）**。

| 能力 | 是什么 | 边界 |
|---|---|---|
| 关系数据库 | 完整 SQL、外键、JOIN、视图、事务，不抽象、可直连；pgvector / PostGIS / pg_cron / pgmq 等 50+ 扩展 | 单实例写入有上限 |
| Auth 加 RLS | 邮箱密码、Magic Link、OTP、40+ OAuth、匿名登录、SAML、MFA；权限判定下沉到数据库，`auth.uid() = user_id` 即可做租户隔离 | Cloudflare 无对位产品 |
| 自动 API | 建表即得 REST / GraphQL 端点，支持过滤、排序、分页、关联；SDK 一行 `from('t').select()` | 复杂逻辑仍建议写 DB 函数 |
| Realtime | Broadcast from database（走复制日志，可扩展）、Postgres Changes、Presence；Authorization 用 `realtime.messages` 策略控制 | 长连接不适合经无状态代理 |
| Storage | S3 兼容（GA），元数据入 Postgres，对象级权限可复用 RLS，支持图片变换 | 大文件高吞吐需分片上传、CDN 与签名 URL |
| 向量与 RAG | pgvector 库内相似度检索，可与业务表 JOIN、共用 RLS | 亿级向量或低延迟场景需拆专用引擎 |
| Branching / Cron / Queues | 每个 PR 一个隔离数据库分支，`pg_cron` 定时，`pgmq` 队列 | 自托管不含备份、分支与平台管理 API |
| Edge Functions | Deno 运行时 TS 函数，可直接拿数据库连接与 JWT 上下文，支持 secrets 与 Vault | Deno 生态不等于 Node 生态 |

安全模型是整套平台里最需要自己负责的部分

Data API 历史上默认对表暴露，不配 RLS 等于把表公开。官方直到 2026 年 5 月才把「新表默认不暴露给 Data API」设为新建项目的默认行为，存量项目需要逐个自查。Storage 策略与表策略不会自动同步，要分别编写、分别审查；public bucket 会无条件对外提供文件，与表级 RLS 无关。

### 2.3 2026 年变了什么

这一节是旧教程失效的主要来源。

| 变化 | 内容 | 对协作的影响 |
|---|---|---|
| 新 API keys | `sb_publishable_…` / `sb_secret_…` 取代 legacy `anon` / `service_role`；新密钥是短字符串，**不是 JWT**，放在 `apikey` 头；legacy 计划 2026 年底弃用 | Workers 集成注入的 key 类型变了，把 key 当 JWT 验签的旧中间件会失败。Secret key 在浏览器 UA 下会被拒 401，但 curl 仍有效，不能把它当安全机制 |
| 非对称 JWT 签名密钥 | 新项目默认 ECC / RSA，公钥经 `/auth/v1/.well-known/jwks.json` 公开；边缘缓存 10 分钟加客户端内存缓存 10 分钟；JWT 默认 5 分钟过期 | Worker 可本地验签，不必回呼 Auth 服务器。`jose` 加 `createRemoteJWKSet` 即可，边缘鉴权路径大幅简化 |
| `@supabase/server` | 2026-09-30 GA 的框架无关鉴权库，官方明确支持 Cloudflare Workers（需 `nodejs_compat` 或显式传 `env`）；`withSupabase({auth:'user'})` 一行完成 JWT 校验并生成 RLS 作用域的 client | Workers 里不必自己拼 `jose` 加 JWKS 加中间件。有资料称四个旧 `@supabase/server/adapters/*` 于 2026-12-01 移除，迁移前核对官方 changelog |
| Read Replicas 加地理路由 | 已 GA：多区域只读副本、各自专用端点与 Supavisor 池；API Load Balancer 自 2025-04-04 起把 GET 请求按地理位置路由到最近的库，非 GET 自动回 Primary | 「Supabase 单区域、跨区延迟高」需要修正。但 Auth / Storage / Realtime 暂不支持副本，Auth 始终走 Primary；使用自定义域名时请求不经过该负载均衡器，CDN 前置方案会受影响 |
| S3 兼容 Storage（GA） | 任意 S3 客户端可操作 Storage 对象，支持 multipart、条件请求、bucket 管理；另有 S3 Wrapper（FDW）可把 S3 / R2 上的 CSV、JSONL、Parquet 当外部表查 | R2 的协议层通道被打开 |
| Edge Functions 持久化存储 | 基于 S3 协议的 S3FS，可把任意 S3 兼容 bucket 挂载为 `/s3` 目录做 POSIX 式读写，官方称冷启动最多快 97% | 边缘函数可直接处理对象存储里的数据，不必经 API 转发 |
| Analytics / Vector Buckets 加 ETL | 2025-12 发布：基于 Iceberg / S3 Tables 的分析桶、把大规模向量挪到 S3 的向量桶、一键 ETL，仍从 Postgres 统一查询 | Supabase 自己在补 OLAP 与亿级向量的短板，减少外挂数仓的理由 |
| Hyperdrive 提额 | 2026-08-07 MySQL GA，09-16 支持 Python Workers，11-11 Workers Paid 上限从 25 配置 / 100 连接提升到 100 配置 / 1500 源连接 | 直连通道的容量天花板显著提高，官方同时建议配合 Smart Placement 把 Worker 调度到离源库最近的位置 |

另有 Supabase Compute（长任务、任意语言，Private Alpha）与 Multigres（水平扩展，v0.1 alpha）。两者官方均明确尚不适合生产，选型时不应计入可用能力。

### 2.4 边界与成本

| 判断 | 场景 | 原因 |
|---|---|---|
| 强适配 | Web / SaaS MVP、多租户关系型业务、实时协作看板、RAG 语义搜索、文件权限与数据权限一致的内容应用、有数据主权要求的自托管 | 一套系统覆盖库、认证、存储、实时与函数；RLS 是少见的能在数据库层做租户隔离的方案；标准 PG 可迁出 |
| 需混合架构 | 百万到亿级向量、大规模 OLAP、全球多区域多活、图片视频高吞吐、重度 Node 原生依赖、大规模聚合实时 | 事务与权限留 Supabase，分析进数仓、向量进专用引擎、大文件前置 CDN / R2，用明确的 API 与事件边界保证可拆分 |
| 明确不建议 | 每秒数万次写入（秒杀、投票）、金融级支付核心、PB 级存储、挂到免费档就不管的演示站 | 单 Postgres 的写入吞吐与 WAL 复制压力；Free 项目 7 天无活跃即暂停、无自动备份、超 500 MB 转只读 |

计费里最容易误读的三点

① **按组织计费，不按项目**。MAU、流量、存储配额在组织内汇总共享；compute 是例外，每个项目一台 Postgres，按小时单独计费，`$10` 抵扣每组织只发生一次。② 同一组织不能混搭计划，要拆成两个组织。③ Pro 的 spend cap 默认开启，超配额是停用资源而不是继续计费，但 PITR 与 compute 升级不受 cap 保护。定价口径为 Free `$0`、Pro `$25` 起、Team `$599` 起（主要买的是 SOC2、ISO 27001、SSO 与更长保留期，用量额度与 Pro 一致）、Enterprise 定制，以官方 pricing 实时页面为准。

## 三、与 Cloudflare 的重叠与缺口

两家的产品目录看起来很像，分层却完全不同。把能力按层摊开，重叠区与缺口区一目了然。

| 层 | Cloudflare | Supabase | 关系 |
|---|---|---|---|
| 接入 / 边缘计算 | Workers（V8，冷启动 <5ms）、Pages、CDN、WAF | Edge Functions（Deno，数十毫秒级） | 重叠：同层二选一或分工 |
| 关系数据库 | D1（边缘 SQLite，10GB 每库，按行计费） | Postgres（单区域，可扩到 TB 级） | 重叠：引擎与语义不同，非等价替换 |
| 对象存储 | R2（S3 兼容，出流量免费） | Storage（S3 兼容，出流量计费，绑 RLS） | 重叠：可混用，按流量与权限分工 |
| 用户认证 | 仅 Access（Zero Trust 企业身份） | Auth（GoTrue，完整 App 用户体系） | 缺口：CF 没有对位产品 |
| 行级权限 | 无原生 RLS，需应用层自建 | 原生 RLS，客户端可安全直查 | 缺口 |
| 实时订阅 | Durable Objects 加 WebSocket 自己写状态机 | Realtime 一行 `.subscribe()` | 缺口 |
| 缓存 / 键值 | KV、Cache API、Hyperdrive 查询缓存 | 无，依赖 Postgres 自身 | 反向缺口：Supabase 没有边缘缓存 |
| 矢量 / AI 推理 | Workers AI 加 Vectorize | pgvector / Vector Buckets | 互补：边缘推理配事务侧检索 |

这组缺口就是一起用的全部理由

Cloudflare 缺原生 App Auth、RLS、Realtime 与 Postgres 扩展；Supabase 缺全球边缘网络、缓存层与零出流量对象分发。两边正好互补成一套完整架构：Cloudflare 是最外层门面，Supabase 是中央数据大脑。把它们当二选一，等于主动放弃其中一半能力。

## 四、五条协作通道

分层协作的全景是：边缘层负责接入与分发，数据层负责事实与权限，协议通道连接两侧。

### 4.1 通道一 · 接入层前置

Pages 托管前端、CDN 缓存静态资源、WAF 与 Rate Limiting 挡在 Supabase API 前面、自定义域名统一入口。价值不止加速：**Supabase 的出网流量是计费项**（Pro 250GB 后 `$0.09/GB`），把公开读请求用 Cloudflare Cache 或 KV 拦在边缘，是直接省钱。

两个前置时的陷阱

① Realtime 走 WebSocket，代理层要正确放行 Upgrade 与长连接；无状态 Worker 不能持有长连接，需要浏览器直连 Supabase Realtime，或用 Durable Object 中继。② Supabase 官方明确：使用自定义域名时请求不经过 API Load Balancer，Read Replicas 的地理路由会失效，需改用各副本的专用端点。想同时要「自定义域名」与「多区域就近读」，得在 Worker 里自己做端点选择。

### 4.2 通道二 · supabase-js over PostgREST

Cloudflare 官方 Workers 文档把 Supabase 列为正式的 Third-Party Integration，Supabase 侧也有对应的 partners 集成页（Dashboard → Worker → Settings → Integrations → Supabase，OAuth 后自动注入 `SUPABASE_URL` / `SUPABASE_KEY`）。底层是 `supabase-js` 通过 HTTP 调 PostgREST，于是有三条性质：

- 天然不消耗 Postgres 连接数，适合无法保持长连接的 Workers；
- JWT 与 RLS 完整生效，权限判定仍在数据库层；
- 用 anon / publishable key 时受 RLS 约束，用 service role / secret key 时绕过 RLS，只能放在服务端 secret。

```ts
import { createClient } from "@supabase/supabase-js";

export default {
  async fetch(request, env) {
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_KEY);
    const { data, error } = await supabase.from("countries").select("*");
    if (error) throw error;
    return Response.json(data);
  },
};
```

代价是跨区域 HTTP 往返明显。第三方实测（新加坡边缘到法兰克福库，25 行约 50KB 读，n=40）中位数约 213ms、p95 约 591ms。同区部署是最便宜的优化，用户、Worker、数据库同区之后，跨区延迟问题基本消失。

### 4.3 通道三 · Hyperdrive 直连 Postgres

Cloudflare 官方文档明确把 Supabase 列为 Hyperdrive 支持的外部源库，并有专门示例页。原理是 Worker 连就近的 Hyperdrive 节点（内网、TLS 预建），由它在源库附近维护长连接池，同时可缓存只读查询结果。适用于不迁到 D1、但要在边缘跑复杂 SQL 或 ORM 的场景。官方另建议配合 Smart Placement，把 Worker 调度到离后端最近的位置。

```bash
# 用直连串 5432 创建配置，Hyperdrive 创建时会验证连通性
npx wrangler hyperdrive create my-supabase \
  --origin-connection-limit=20 \
  --connection-string="postgres://hyperdrive_user:PWD@db.REF.supabase.co:5432/postgres"

# wrangler.jsonc
{ "compatibility_flags": ["nodejs_compat"],
  "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "<ID>" }] }

# 本地开发改用 Supavisor 池化串 6543：localConnectionString
```

```ts
import { Client } from "pg"; // pg >= 8.16.3

export default {
  async fetch(request, env) {
    const client = new Client({ connectionString: env.HYPERDRIVE.connectionString });
    await client.connect(); // 必须在 handler 内创建
    const { rows } = await client.query("select id, body from t limit $1", [20]);
    return Response.json(rows); // 不要 client.end()，Hyperdrive 自动回收
  },
};
```

- **最小权限**：单独建 `hyperdrive_user`，只给 `usage on schema` 加必要的 `select / insert / update`，绝不授予 `postgres` 角色。
- **连接生命周期**：client 必须在 handler 内创建，全局单例会变成失效连接并抛硬错误；不用手动 `end()`。Durable Object 可以跨请求持有，但要自行关闭闲置连接。
- **并发与池**：单次 Worker 调用最多 6 个并发连接，postgres.js 建议 `max: 5`；Hyperdrive 是事务模式池，`SET` 必须放进事务，长事务会独占连接耗尽池。`--origin-connection-limit` 要按 Supabase 计算规格的连接槽位留余量（Small 规格非超级用户后端上限约 87，还要扣掉 Data API、Auth、Storage、Realtime、Dashboard 的占用）。
- **SSL**：走 Hyperdrive 时驱动层关 SSL（内网已建 TLS），直连真实库才开 `require`。别让代码生成器顺手统一加上。
- **不支持的 SQL**：SQL 级 prepared statement 管理、session 级 advisory lock、`LISTEN / NOTIFY` 等；需要时另开一个不走 Hyperdrive 的直连 client。

### 4.4 通道四 · R2 与 S3 协议

两家都讲 S3 兼容，对象层因此有三种真实可行的接法，差别很大。

| 接法 | 说明 | 成熟度与注意 |
|---|---|---|
| Workers 直接用 R2 | 公开图片、视频、备份、数据集放 R2，Supabase Postgres 只存 `object key / checksum / mime / size / owner / status` | 最常用也最省成本（R2 出流量免费）。代价是 R2 不自带 Supabase 式策略，访问控制要在 Worker 自行实现，删除与同步流程更复杂，且不与 Realtime 联动 |
| 自托管 Supabase 换后端 | 设置 `STORAGE_BACKEND=s3`、`GLOBAL_S3_ENDPOINT=https://<acct>.r2.cloudflarestorage.com`、`GLOBAL_S3_FORCE_PATH_STYLE=true` | 官方自托管文档把 R2 列为 S3 兼容 provider，并有专门排查项：R2 不实现 `x-amz-tagging`，TUS 断点续传报 500 时需设 `TUS_ALLOW_S3_TAGS=false` |
| S3 Wrapper / S3FS | Postgres 里用 FDW 把 S3 或 R2 上的 CSV、JSONL、Parquet 映射成外部表；Edge Functions 把 S3 兼容 bucket 挂载成 `/s3` 目录读写 | 官方 S3 Wrapper 文档的 `endpoint_url` 示例明确列出 R2；Edge Functions 的 S3FS 官方表述为「任意 S3 兼容 bucket」，R2 属此类，但签名兼容性建议自行验证 |

一个必须澄清的边界

托管云 Supabase 的「S3 兼容」是指用 S3 SDK 访问 Supabase Storage 本身，不等于把 R2 挂成托管 Storage 的后端。网上有教程写「Dashboard → Storage → External Storage → Add External Bucket → 填 R2」，这不是官方托管云文档里的能力。能确认的是自托管可换后端，以及协议层互通。选型时不要把两者混为一谈。

### 4.5 通道五 · AI 与向量分工

两条典型方向。① Workers AI 生成 embedding 或边缘跑轻量推理，写入 Supabase pgvector，检索与业务数据、RLS 同层，一条 SQL 同时做关联查询和相似度排序。② Supabase 存事务与元数据，Vectorize 做边缘向量检索，适合全球低延迟的语义搜索。2025-12 发布的 Vector Buckets 把大规模向量挪到 S3、仍从 Postgres 查询，等于 Supabase 自己补上了 pgvector 单实例撑不住的扩容路径，外挂专用向量库的必要性进一步下降。

## 五、RLS 分叉：最容易出事故的地方

同样是从 Worker 读 Supabase，走 SDK 和走 Hyperdrive 是两套完全不同的权限模型。这是整套组合里最值得单独记住的一条。

```text
浏览器 / 客户端
  │
  ├─ supabase-js ──HTTP──▶ PostgREST ──▶ Postgres
  │                                     角色 authenticator + JWT 声明
  │                                     auth.uid() 可用
  │                                     └─ RLS 生效 ✅
  │
  └─ Worker ──TCP──▶ Hyperdrive ──▶ Postgres
                                     角色 hyperdrive_user，无 JWT 上下文
                                     auth.uid() 为 NULL
                                     └─ RLS 不生效 ❌
                                        权限必须在应用层自行校验
```

直连用的是普通 Postgres 角色而不是 `authenticator`，会话里没有 `auth.uid()` 上下文，RLS 不会兜底。反过来，如果表启用了 RLS 却出现「莫名少数据」，先查连接用的是哪个角色。

- **SDK 路径**：JWT 随请求进入 PostgREST，RLS 是最后一道防线，即使应用层漏判，越权也拿不到别家数据。
- **Hyperdrive 路径**：RLS 静默失效。应用层没写权限校验，就是全表可读；写了但不严，就是越权。
- **混用两条路径**：同一张表在两种路径下返回不同结果，是排查成本最高的一类 bug，因为日志里看不到任何报错。

实践上，业务写操作尽量留在 SDK 路径，让 RLS 承担租户隔离；Hyperdrive 只用于只读的复杂查询与报表聚合，且这些查询本身用 `WHERE tenant_id = ?` 显式限定。确实要在直连路径做写操作时，用数据库函数包一层，把权限判断写进函数体。

## 六、三种典型组合模式

**模式 A · 0 到 1，SDK 直连最省心。** Pages 静态托管加 CDN、WAF，Workers 做 API 网关、限流与轻量边缘 AI，`supabase-js` 走 HTTPS 到 PostgREST 再到 Postgres。Auth、Storage、简单 CRUD 全走这条，沿用 JWT 与 RLS，无需管理连接。一周可以上线。

**模式 B · 重查询，Hyperdrive 加 ORM。** Worker 接 Hyperdrive（边缘池、查询缓存、Smart Placement）到 Supabase Postgres，配 pg、Drizzle 或 Prisma。适合频繁 SQL、复杂 JOIN、报表聚合。必须自建应用层权限校验。

**模式 C · 生产混合，分层分数据。** Pages 加 CDN 加 WAF 到 Workers；`supabase-js` 管身份与简单读写，Hyperdrive 管复杂查询，R2 管公开大文件，KV 或 Cache 管热点；Supabase 侧 Postgres 存元数据，Storage 存私有附件，Realtime 做推送。

**数据分工原则**：业务事实（users、orders、订阅、支付）放 Supabase Postgres，因为要 JOIN、RLS、审计与 PITR；高频简单日志放 D1 或 KV；大文件对象放 R2（零出站）或 Storage（绑 Auth）；缓存放 Cloudflare KV 或 Cache API。数据库里只存 object key，不存文件本体。

什么时候反而不该组合

团队小、想零运维，全栈 Supabase 更简单，两个平台意味着两套配置、两套密钥、两套账单。成本极度敏感且以读为主，Cloudflare 全家桶最省，但 Auth 要自建。有合规与数据驻留要求时，Supabase 单区域，注意与 Worker 同区，同区是成本最低的延迟优化。

## 七、坑位清单（按事故概率排序）

| # | 坑 | 后果与正确做法 |
|---|---|---|
| 1 | RLS 在两条路径上表现完全不同 | `supabase-js` 有 RLS 兜底，Hyperdrive 直连没有。走直连必须在应用层鉴权，这是数据越权与「数据莫名变少」的头号原因 |
| 2 | Service role / secret key 泄露 | 绕过全部 RLS，可读写删全库。绝不进浏览器、移动端、公开仓库与日志；管理操作单独建服务端 client，避免用户会话覆盖 Authorization 头改变 RLS 行为 |
| 3 | 全局 DB 单例或忘记请求级创建 | Workers 不允许跨请求 I/O，全局 client 会变成失效连接并硬报错；不要手动 `end()`，Hyperdrive 自动回收 |
| 4 | 5432 与 6543 混用 | 创建 Hyperdrive 配置用直连串 5432，要验连通；本地开发用 Supavisor 池化串 6543 加 `localConnectionString`；注意 prepared statements 兼容性 |
| 5 | 连接数打爆源库 | 单次调用 6 并发上限、驱动 `max: 5`、事务模式池、`--origin-connection-limit` 按规格留余量；长事务会独占池 |
| 6 | 自定义域名绕过地理路由 | Supabase 官方：自定义域名请求不经过 API Load Balancer，Read Replicas 的 geo-routing 失效 |
| 7 | Realtime 长连接经无状态 Worker | 浏览器直连 Supabase Realtime，或用 Durable Object 中继；代理层要放行 WebSocket Upgrade |
| 8 | 把新 API key 当 JWT 验 | `sb_publishable_` / `sb_secret_` 不是 JWT，放 `apikey` 头；用户身份是另一个 `Authorization: Bearer` 的 access token |
| 9 | 服务端信任 `getSession()` | Cookie 可伪造，服务端授权应 `getClaims()` 验签，或用 JWKS 本地验签后取 `sub` |
| 10 | 误以为 R2 可当托管 Storage 后端 | 只有自托管可换后端，托管云只是用 S3 协议访问 Storage 本身 |

## 八、选型决策

### 8.1 数据库：D1 还是 Supabase Postgres

| 维度 | Cloudflare D1 | Supabase Postgres |
|---|---|---|
| 引擎与部署 | SQLite，只读副本分发到全球边缘 | PostgreSQL，单区域主库加可选多区域只读副本 |
| 读延迟 | 边缘命中约 10ms 量级 | 30 到 220ms，取决于距离；同区与 Read Replicas 可显著改善 |
| RLS / Realtime / 扩展 | 均需自建，无 pgvector | 原生 RLS、Realtime、pgvector / PostGIS / pg_cron |
| 写入 | 单写者，超过 1000 QPS 容易瓶颈 | Postgres 标准 MVCC，吞吐高得多 |
| 成本 | 按行读写计费，免费档慷慨，没建索引会快速烧额度 | 固定实例加配额，`$25` 每组织起，稳定持续流量更划算 |

判定规则：读多写少、全球低延迟、轻关系，选 D1；复杂 JOIN、强一致事务、pgvector 做 RAG、需要原生 RLS 与实时，选 Supabase。网上流传的「1 万 DAU：D1 零成本 47ms，Supabase `$75` 180ms」来自第三方独立开发者实测博客，不同来源口径差异较大，只当量级参考。

### 8.2 计算：Workers 还是 Edge Functions

与 Supabase Auth、Postgres、Storage 强绑定，用 Edge Functions，直接拿数据库与 JWT 上下文，RLS 自动生效；独立边缘入口、代理、限流、路由、SSR，用 Workers，冷启动 <5ms、300+ 边缘节点、KV / R2 / DO / Queues 生态齐全。两者语法都是 `(Request) => Promise<Response>`，迁移成本很低，主要差别在数据层与部署工作流。不同来源对 Edge Functions 冷启动与 CPU 时限的说法差异很大（5ms 与 200ms、150s 与 400s 都有），上线前以官方 limits 页实测为准。

### 8.3 分阶段建议

- **验证期**：Supabase 一站式，Cloudflare Pages 托管前端，一周上线。
- **增长期**：加 Workers 做边缘 API、限流、JWT 校验（用 `@supabase/server`）；复杂查询接 Hyperdrive 加 Smart Placement；大文件迁 R2 控制出口成本；元数据仍留 Supabase。
- **规模期**：同区部署，Read Replicas 地理路由，Hyperdrive 查询缓存，R2 承载全部分发流量；确认读多写少且不需要 Postgres 特性之后，才把热路径下沉到 D1。

### 8.4 国内可用性

Cloudflare 有亚太节点，网站访问普遍较好；Supabase 跑在海外（官方称 17 个 AWS 区域，含新加坡、东京、悉尼），API 延迟偏高。常见做法是前端 Cloudflare Pages 加自定义域名借 CDN 加速，后端接受 Supabase 延迟，并把项目区域选在离主要用户最近的地方。同时使用自定义域名时，记得第七节第 6 条的地理路由限制。

## 九、和前篇《Cloudflare Workers + D1 vs Supabase》的对照

站上那篇[同题调研](/articles/research/topics/cloudflare-d1-vs-supabase)的结论是「已 all-in Cloudflare 的站长不必迁；多用户 SaaS、RLS、Realtime 优先 Supabase；Supabase 放备选清单」。这里的判断不变，视角从「选谁」换成「怎么配合」，并补上 2026 年已经变化的事实。

| 原文表述 | 需要更新的地方 |
|---|---|
| 「Supabase 单区域部署，无自动多区域分发」「多区域要 Read Replicas（Team 套餐及以上）」 | Read Replicas 已 GA，API Load Balancer 自 2025-04 起对 GET 做地理路由，跨区延迟的批评需要弱化；但 Auth / Storage / Realtime 仍只能走 Primary，自定义域名绕过 LB |
| 「Supabase 无 CDN 或边缘缓存，依赖 Vercel / Netlify」 | 结论仍成立，但现在有了官方 Hyperdrive 示例页与 Cloudflare 侧正式 Third-Party Integration 条目，协作是一等公民而不是社区偏方 |
| 按 `anon` / `service_role` 描述密钥 | 已换代为 `sb_publishable_` / `sb_secret_`，legacy 计划 2026 年底弃用；新项目用非对称 JWT 加 JWKS，Worker 可本地验签 |
| 「Workers 没有内建 Auth，必须依赖第三方或自研」 | 对 Cloudflare 自身仍成立，但 `@supabase/server` 已官方支持 Workers，「用 Supabase Auth、把鉴权放在 Workers」变成一行代码的事 |
| 「R2 与 Supabase Storage 是两套独立对象存储」 | 协议层已打通：S3 兼容 Storage GA、S3 Wrapper 可查 R2、Edge Functions S3FS 可挂 S3 兼容 bucket、自托管可直接换 R2 后端 |
| 「PB 级与亿级向量是 Supabase 明确短板」 | 2025-12 的 Analytics Buckets、Vector Buckets、一键 ETL 正在补这块短板，仍以 Postgres 为统一查询入口 |
| Hyperdrive 连接上限 | 2026-11-11 起 Workers Paid 提到 100 配置 / 1500 源连接，另有 Python Workers、MySQL GA 与 Smart Placement 建议 |

对「当前栈等于 Cloudflare 全家桶加 Resend 加 D1」这个具体判断，补充是：不必迁，但可以低成本借 Supabase 的三项能力，不用整体搬过去。

1. 用 Supabase Auth 加 `@supabase/server` 在 Workers 里做鉴权，前提是 Better Auth 加 OTP 那条路踩到坑。
2. 用 pgvector 做需要与业务数据 JOIN 的 RAG，Vectorize 做不到 JOIN。
3. 用 Realtime 做多人协作与 Presence，自己用 Durable Objects 写状态机成本高得多。

三项都能通过 Worker 单点接入，不必推翻现有 D1 主库。

## 十、来源与可信度

按来源可信度分三级。架构结论与集成方式以官方文档为准；延迟与成本数字均标注为第三方实测，只作量级参考；具体价格与限额以官方实时页面为准。

**官方**

- Cloudflare Docs：*Hyperdrive*、*Connect Hyperdrive to a Supabase Postgres database*（含 wrangler 配置与 pg 示例）、*Workers / 3rd Party Integrations → Supabase*（2026-04-23 更新，含 Smart Placement 建议）、*Hyperdrive Changelog*（2026-08 / 09 / 11 更新）
- Supabase Docs：*Architecture*（2026-11-18）、*API Keys*、*JWT Signing Keys / JWKS*、*@supabase/server*、*Read Replicas*、*S3 compatibility*、*S3 Wrapper FDW*、*Self-hosted S3 Storage*（含 R2 排查项）、*Persistent Storage for Edge Functions*
- Supabase Partners：*Cloudflare Workers 集成*（Dashboard 一键注入环境变量）；AWS 与 Supabase 联合公告（2025-12-03，Analytics Buckets / Vector Buckets / ETL）

**第三方工程实测**

- erfi.dev《Cloudflare Workers + Supabase: an architecture reference》：新加坡到法兰克福延迟矩阵、连接池预算、最小权限角色 SQL
- 山维空间《Hyperdrive 最佳实践 2026》；eastondev、BenzHub、CodePick 等中文技术选型整理

**需谨慎引用**

- TanStack Ship 的 D1 vs Supabase 18 个月迁移基准（47ms vs 180ms、`$0` vs `$75`）、pikvue 与 apiscout 的运行时冷启动对比。各来源口径互相矛盾（Edge Functions 冷启动 5ms 与 200ms 两说、CPU 上限 150s 与 400s 两说），只取定性结论，不引用为基准

**站内对照**

- [Cloudflare Workers + D1 vs Supabase 技术调研](/articles/research/topics/cloudflare-d1-vs-supabase)：前篇的对比结论与 Vibe Coding 提示语模板

### 几点保留意见

① 定价与配额：多个第三方整理在 Realtime 免费档并发数、Egress 免费额度、Team 是否含 uptime SLA 上有出入，以 `supabase.com/pricing` 为准。② 「新表默认不暴露给 Data API（2026-05）」与「旧 adapters 2026-12-01 移除」来自第三方整理与社区文章，落地前核对官方 changelog。③ Hyperdrive 早期第三方资料称「需 Workers 付费版、`$0.15/GB` 代理流量」，与现行官方文档「所有 Workers 计划均包含」不一致，以官方文档为准。④ Edge Functions 挂载 R2 属于「S3 兼容 bucket」的合理推断，官方未点名 R2，需自行验证签名兼容性。

讨论对象是软件平台与技术服务，不构成采购或投资建议。
