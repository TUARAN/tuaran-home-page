# 2aran 统一登录方式

截至 2026-10-14，2aran 的公开邮箱注册与密码登录统一调用独立 Supabase 项目 `xyslkdmevmddwzacrzvn`。GitHub、Google 沿用站点自有 OAuth 回调。三种方式最终通过 D1 `account_identities` 关联到同一个 `site_users.platform_id`，业务权限与权益仍由 D1 判断，网站签发 7 天 `tuaran_session` Cookie。

## 邮箱注册与登录

- Supabase Auth 负责邮箱密码与确认状态。站内策略：**`/login` 单入口**——同一组邮箱密码点「继续」时先登录，若邮箱尚未注册则自动创建；`/register` 仅重定向到登录页。确认前可以浏览公开内容；注册燃币和签到要等点了确认邮件再发。确认邮件同时用于换设备登录与找回密码（未确认时降权见 `lib/auth/emailVerificationGate.js`）。实现见 `lib/auth/supabaseEmailEntry.js`。
- Resend 的 `mail.2aran.com` 已验证，Supabase 自定义 SMTP 使用 `2aran <noreply@mail.2aran.com>`、`smtp.resend.com:465`、用户名 `resend`。SMTP 密钥只保存在 Supabase，不写入仓库。
- 注册确认、找回密码、换绑邮箱等 **Auth 邮件正文与主题** 以仓库 `lib/supabase/authEmailTemplates.js` 为准（中文、礼貌口吻）；推到 hosted 项目：`SUPABASE_ACCESS_TOKEN=sbp_… npm run supabase:auth-email-templates:sync`（脚本见 `scripts/sync-supabase-auth-email-templates.mjs`）。未跑 sync 前 Supabase 控制台仍可能显示英文默认模板。
- Supabase 项目 Site URL 为 `https://2aran.com`。Redirect URLs 至少包含 `https://2aran.com/login?emailConfirmed=1`、`https://2aran.com/reset-password`；本地开发另加 `http://localhost:3000/login?emailConfirmed=1`、`http://localhost:3000/reset-password`。可用 `SUPABASE_ACCESS_TOKEN=sbp_… npm run supabase:auth-redirects:sync` 合并写入（脚本见 `scripts/sync-supabase-auth-redirect-urls.mjs`），不覆盖白名单中已有条目。
- 网站 `SUPABASE_URL` 与 publishable key 位于 `wrangler.toml`；`SUPABASE_EMAIL_AUTH_ENABLED=true`。服务不可用时邮箱接口返回 503，不回退到旧 D1 密码验证。
- 邮箱注册/登录的人机策略（2026-11-30）：Edge 限流兜底；Turnstile **可选**——有 token 且校验通过则写入 `gotrue_meta_security.captcha_token`；无 token 或仅网络不可用（`TURNSTILE_UPSTREAM` 等）则**降级**调用 Supabase（不带 captcha）。显式伪造 token 仍拒绝。签到 `/checkin` 默认直接领取；同一 IP 或账号的尝试达到阈值后才要求 Turnstile，通过前不发币。无密钥时跳过。详见 `docs/runbooks/turnstile-checkin.md`。
- **公开页文案**：注册/登录不展示「人机验证可选」「脚本未加载」等说明；`TurnstileChallenge` 使用 `silent`，能加载则静默出 widget，失败则空白且按钮仍可提交。排障见下条与 `docs/runbooks/turnstile-checkin.md`。
- **生产建议**：Supabase 项目 `xyslkdmevmddwzacrzvn` → Authentication → **Attack Protection** → **Enable Captcha protection 关闭**。否则降级路径会 `captcha_failed` / `CAPTCHA_UNAVAILABLE`。Turnstile 继续用于能加载的客户端；签到只在访问过于集中时使用。免费项目长期无流量会 **pause**，Resume 后 Auth 才在线。
- 旧 D1 邮箱账号表在切换前检查为 0 条。旧验证码发送和激活 API 返回 410；历史数据表及代码暂保留供追溯，不接受新注册。

## 身份关联

- Supabase 邮箱首次登录使用 Auth 用户 ID 作为 `provider_account_id`，写入 D1 的 `supabase` identity。不要按相同邮箱自动合并已存在的 GitHub、Google 账号。
- 已登录用户可以在账号中心先注册并确认邮箱，再输入邮箱密码主动绑定。GitHub、Google 也可在账号中心主动绑定到当前站内账号。
- 邮箱身份不能从账号中心解绑；OAuth 身份在保留至少一种登录方式时可以解绑。
- Supabase 的 `user_metadata` 只用于昵称展示，不能用作站内授权依据。邮箱注册**不要求**自填昵称：注册时写入占位趣味名，**首次登录**按 `platform_id`（`acct_*`）与游客同一套规则重绑；展示名以 D1 `site_users.name` 为准，可在 **账号中心 → 资料概览** 修改（`PATCH /api/account/profile`）。

## 验证与限制

验证顺序：注册 API 返回待确认状态 → 确认邮件实际送达 → 打开确认链接 → 密码登录创建站内 session → `/api/me` 和账号中心显示同一 platform ID → 登出；再检查 GitHub、Google 原账号登录和主动绑定。

Supabase 用户被封禁或删除后，已签发的网站 Cookie 不会即时失效。需要立即撤销时，须增加站内会话失效校验。2026-10-14 发现并修正 `/auth/v1/signup` 成功响应解析错误：该端点返回顶层用户对象，不能只读取 `data.user.id`。上线状态以生产部署和完整链路实测为准。
