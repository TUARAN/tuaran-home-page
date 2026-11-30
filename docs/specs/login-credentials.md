# 站内登录凭证（智能体 / 脚本）

## 读者用途

登录用户在 **账号中心 → 连接账号 → 智能体登录凭证** 签发；智能体在 **`/login`** 展开「使用登录凭证」后 `POST /api/auth/credential` 登录同一 `platform_id`。

## 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/account/login-credentials` | 列出当前用户的凭证（不含 secret） |
| POST | `/api/account/login-credentials` | `{ "label": "用途", "expiresDays": 90 }`，响应含一次性 `token` |
| DELETE | `/api/account/login-credentials?id=cred_xxx` | 停用 |
| POST | `/api/auth/credential` | `{ "credential": "cred_…" }` 登录 |

## 限制

- 每账号最多 12 条有效凭证；签发限流见 `account:credential-create:*`。
- 默认有效期 90 天，最长 365 天。

## 站长 CLI

`npm run credential:add` / `credential:disable` 仍可用于 D1 直写（灾备或批量）；与用户自助签发共用 `login_credentials` 表。