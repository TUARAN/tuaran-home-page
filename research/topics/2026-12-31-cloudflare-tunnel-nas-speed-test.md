---
title: Cloudflare Tunnel 会不会拖慢我家 NAS？
category: topics
date: 2026-12-31
time: 10:00
author: TUARAN
tags: [Cloudflare Tunnel, NAS, 家庭网络, 测速, Warp, Docker]
topic_type: tech
subjects: [web_cloud]
content_type: archive
summary: 作者在家用局域网 IP 直连 NAS，出门走 Cloudflare Tunnel；想家里也继续用同一域名且 HTTPS，又别被家宽上行限速卡住。自研小工具 tunnel-tester 在四种组网下各测五轮：隧道路径吞吐约 4–5 Mbps，局域网直连约 500–700 Mbps；开 Warp 只把隧道回程从新加坡换到孟买，延迟略降，仍绕不开家宽瓶颈。
tldr: tunnel-tester 是跑在 NAS 容器里的单页 + 轻量 Node 服务，一键测浏览器到 NAS 的 ping、上下行，以及浏览器到 speed.cloudflare.com 的上行（与 NAS 无关），隧道场景还显示 Cloudflare 数据中心代码。四种场景：纯局域网、纯隧道、局域网+Warp、隧道+Warp。隧道场景下载约 2.6–5.1 Mbps、上传约 1.3–2.9 Mbps，路由经 SIN；Warp 改经 BOM，ping 约 85–90 ms，带宽仍贴近家宽。以后可试 Tailscale、本地 DNS 覆盖或 NAS 反代。
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

家里有一台 NAS：人在外头时靠 **Cloudflare Tunnel** 连回去；人在家里则用局域网 IP **直连**，因为家宽上下行慢得可怜。

我想试试：在家能不能也走隧道那条地址，又不要被家宽速度掐死。域名和入口统一，省得切换；隧道全程 HTTPS，浏览器一直待在安全上下文里。家里毕竟是可信网络，加密本身没那么紧要，但省心和一致很重要。

（赶写这篇时想到：或许还可以用 Tailscale 这类组网试试别条路——那是后话，先把这次实测记下来。）

我让人工智能帮忙写了个小工具 **tunnel-tester**，部署在 NAS 上，用来测浏览器和 NAS 之间的上传、下载和连通性，再拿它在几种场景下对比速度。

## 工具做什么

tunnel-tester 就是一个网页，由 NAS 容器里极小的 Node 服务托着。浏览器打开后按一个按钮，会依次测：

- 到 NAS 的 **ping**
- 从 NAS **下载**到浏览器的速度
- 从浏览器 **上传**到 NAS 的速度
- 从浏览器到 `speed.cloudflare.com` 的 **公网上传**（完全不经过 NAS）
- 若走 Cloudflare Tunnel，还会显示请求经停的 **路由数据中心**

## 实测结果

四种场景，每种连跑 **五次**：

1. 局域网直连 NAS，**不开** Cloudflare Warp
2. 经 **Cloudflare Tunnel** 连 NAS，不开 Warp
3. 局域网直连 NAS，**开着** Cloudflare Warp
4. 经 Cloudflare Tunnel 连 NAS，**开着** Warp

走隧道时，流量会先出网再从外头进家门，家宽速度自然成瓶颈——这点符合预期。

我曾设想：两端都装 Cloudflare Warp 时，也许能走更「直」的路径。实际只是数据中心近了：**孟买（BOM）** 替代 **新加坡（SIN）**，带宽数字几乎没变。五轮原始数据如下。

**表 1：局域网直连，未使用 Cloudflare Warp**

| Ping（ms） | 从 NAS 下载（Mbps） | 上传到 NAS（Mbps） | 公网上传、不经 NAS（Mbps） |
| --- | --- | --- | --- |
| 3 | 538 | 576 | 4.5 |
| 3 | 535 | 675 | 4.8 |
| 4 | 593 | 705 | 4.8 |
| 3 | 606 | 703 | 4.9 |
| 3 | 601 | 622 | 4.8 |

**表 2：经 Cloudflare Tunnel，未使用 Warp**

| Ping（ms） | 从 NAS 下载（Mbps） | 上传到 NAS（Mbps） | 公网上传、不经 NAS（Mbps） | 路由经 |
| --- | --- | --- | --- | --- |
| 192 | 4.6 | 2.7 | 4.2 | SIN |
| 175 | 4.7 | 2.9 | 4.4 | SIN |
| 176 | 4.1 | 2.2 | 4.2 | SIN |
| 273 | 5.1 | 1.3 | 4.7 | SIN |
| 188 | 2.6 | 2.2 | 4.3 | SIN |

**表 3：经 Cloudflare Tunnel，且开启 Warp**

| Ping（ms） | 从 NAS 下载（Mbps） | 上传到 NAS（Mbps） | 公网上传、不经 NAS（Mbps） | 路由经 |
| --- | --- | --- | --- | --- |
| 85 | 4.7 | 1.6 | 4.3 | BOM |
| 88 | 4.4 | 2.6 | 4.4 | BOM |
| 85 | 4.7 | 2.1 | 4.1 | BOM |
| 90 | 4.4 | 2.5 | 4.3 | BOM |
| 90 | 4.3 | 2.7 | 4.0 | BOM |

**表 4：局域网直连，且开启 Warp**

| Ping（ms） | 从 NAS 下载（Mbps） | 上传到 NAS（Mbps） | 公网上传、不经 NAS（Mbps） |
| --- | --- | --- | --- |
| 3 | 627 | 704 | 4.4 |
| 4 | 657 | 713 | 4.4 |
| 3 | 623 | 691 | 4.4 |
| 3 | 640 | 658 | 4.4 |
| 4 | 651 | 656 | 4.3 |

## 还能折腾什么

Tunnel 加 Warp **不会**自动替你走「家里局域网捷径」。还有几招可以以后再试：

1. **本地 DNS 覆盖**：把隧道用的主机名指到 NAS 内网 IP，可在本机 `hosts` 或路由器上改。DNS 链路上若有环节绕过你的 DNS 提供商，这招会失效。
2. **NAS 上的反向代理**（Caddy、nginx 等）：在同一主机名和端口上直接挂你要的服务。要在 443 上提供 HTTPS，还得有有效证书。作者个人偏爱 Caddy，nginx 等也常用。

## 来源

- 来源：转译自 [Is my Cloudflare Tunnel slowing down my NAS?](https://varunbarad.com/blog/tunnel-tester.html)，作者 Varun Barad，发布日期 2026-12-30。非站内原创。
- 原页正文以文字与上表为主，无独立正文配图；站点 logo 等页眉装饰未收录。原文未嵌入视频。
- 资料截至 2026-12-31。英文正文、图表或链接页面若有更新，以原页为准。
- 中文稿供阅读与讨论，不替代原文授权与版权声明。