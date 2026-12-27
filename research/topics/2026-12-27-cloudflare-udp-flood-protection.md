---
title: Cloudflare 如何为 Realtime 构建 UDP 洪水防护
category: topics
date: 2026-12-27
time: 10:40
topic_type: tech
subjects: [web_cloud]
content_type: archive
tags: [Cloudflare, Cloudflare Realtime, UDP, DoS, DDoS, eBPF, STUN, TURN, WebRTC]
summary: Cloudflare Realtime 的 STUN 和 TURN 服务走的是 UDP。2025 年一次流量突发触发了事故：边缘服务器上一条所有来源共用的出口限速被单个来源顶满，其他用户的视频通话也跟着被限流。Cloudflare 后来在套接字层挂上 eBPF 过滤器，丢掉不符合 STUN/TURN 格式的包，并借助记录 TURN 分配状态的 eBPF map 核对媒体包是否发往真实存在的分配。2026 年 11 月 18 日至 21 日，公开 STUN 服务器在 72 小时里收到数十万个无效包，出口路径上的 UDP 突发没有再达到 2025 年事故的规模。
tldr: 旧的通用 UDP 防护按服务限制每秒能回应的包数，额度由所有来源共享，一个高速率来源就能让所有人一起丢包。新的防护放在 Linux 路由之后的套接字过滤器上，只检查送到 STUN/TURN 套接字的包，避免在路由之前给所有边缘流量增加延迟。STUN 无状态，按 RFC 8489 检查包结构即可；TURN 有状态，用户态服务器在分配创建、更新或删除时把状态同步到 eBPF map，过滤器查不到对应分配就丢包。防护上线后，公开 STUN 服务器遭遇的无效包洪峰没有再演变成 2025 年那样的出口丢包事故。
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

![Cloudflare 博客配图：橙色的棋盘上立着一枚紫色的马，旁边有一个紫色箭头和几道橙色短线](/research-media/2026-12-27-cloudflare-udp-flood-protection/01-hero.png)

[Cloudflare Realtime](https://www.cloudflare.com/products/realtime/) 是一套工具，开发者可以用它做出性能很高、覆盖全球的实时产品。相关的是其中两项底层服务。第一项是 `stun.cloudflare.com`，互联网上任何人都能用。它会告诉你，STUN 服务器看到的来源 IP 地址和端口是什么。如果另一端连不上，我们还有第二项服务 `turn.cloudflare.com`，负责把一方的数据转给另一方。TURN 同样[全球可达](https://blog.cloudflare.com/webrtc-turn-using-anycast/)，但需要先通过身份验证。

这两项服务[在市面上性能最好](https://iceperf.com/)，可光快还不够，还得扛得住冲击。为了保护它们，我们做了一个网络过滤器：某个来源如果发包特别快，就把它的流量丢掉，同时不给依赖这些服务的其他用户增加任何延迟。给实时产品做防护很难，因为它不能让用户感到延迟。

我们是这样为 Realtime 加上 UDP 防护的。

## UDP 洪水还存在吗？

DoS 攻击（拒绝服务攻击，用大量请求把服务压垮）可以很凶。我第一次碰上，是 15 岁玩《使命召唤》的时候。对面队伍里有个人不知为什么记恨我。他设法找到了我的 IP 地址，每秒朝它灌进几万个数据包。这足以把我那可怜的 Wi-Fi 打趴下，路由器被涌进来的流量压垮了。几年后，多人游戏、媒体服务器这类实时产品常常成为这类攻击的目标。原因在于，和普通的 HTTP 流量不同，实时流媒体要吞进并转发非常大的流量，延迟还要尽量小，而且多数情况下把 UDP 当作首选传输协议。UDP 是一种不先握手、也不保证每个包都送达的传输方式，实时音视频常用它，图的就是快。（关于[基于 UDP 的 DoS 攻击](https://www.cloudflare.com/learning/ddos/udp-flood-ddos-attack/)，可以看这篇文章。）

我们的边缘网络天生适合做分布式媒体，所以我们推出了 Cloudflare Realtime。它[常见的用途](https://developers.cloudflare.com/realtime/sfu/examples/)包括视频会议、电子游戏联网和云游戏（我最喜欢的演示是[云游戏那个](https://developers.cloudflare.com/realtime/sfu/examples/cloud-gaming/)）。用户会连到离自己最近的接入点，这些接入点分布在 Cloudflare 遍布全球[335 个以上城市](https://www.cloudflare.com/network/)的数据中心里。之后，媒体片段在这些数据中心之间走的是 Cloudflare 自己的骨干网，不走公共互联网。我们的网络本来就是为节点之间快速交换数据而建的，所以在两端之间转发的流量，额外增加的延迟非常小。写作时，按 [iceperf.com](https://iceperf.com) 的数据，Cloudflare Realtime 在两个对端之间的平均首字节时间是 4.2 毫秒。

Cloudflare 的 TURN 服务在 2024 年正式可用，已经在生产环境里经受了几年考验。今天，这项服务为数百万同时在线的游戏、视频会议和电话用户转发流量。我们的 STUN 服务器任何人都能用，不需要身份验证，就像我们的 1.1.1.1 DNS 解析器一样，是一项公共服务。

后面会拆开说明，我们怎样借助 eBPF 这项强大的 Linux 技术，让 Cloudflare Realtime 更能扛住 UDP DoS 攻击。也会讲到，在边缘做这种底层防护时遇到的工程难题。

## STUN/TURN 和 HTTP 不一样

在深入讲 DoS 防护之前，需要先介绍一组叫 WebRTC 的网络和媒体协议。如果你已经熟悉这些协议，可以跳过这一节。

WebRTC 既是浏览器里的一套 Web API，也是一组协议。有了它，浏览器不用装插件，就能实时收发音频、视频和各种数据。这套标准依靠点对点连接来实现低延迟互动。STUN 和 TURN 这两个协议，就是在这里派上用场的。[STUN](https://www.rfc-editor.org/info/rfc5389/) 的全称是 Session Traversal Utilities for NAT，意思是“NAT 会话穿越工具”。它帮人们查出自己的 IP 地址，作用有点像一面镜子。STUN 客户端向 STUN 服务器发出一个叫“绑定请求”（binding request）的请求，服务器回一个“绑定响应”（binding response），里面写着这个绑定请求是从哪个 IP 和端口发来的。

![STUN 绑定流程：客户端 192.168.1.10:54321 经 NAT 203.0.113.7 向 STUN 服务器发送绑定请求，服务器看到的来源是 203.0.113.7:62000，并把这个地址写进绑定响应返回给客户端](/research-media/2026-12-27-cloudflare-udp-flood-protection/02-stun-binding.png)

一台电脑不一定知道自己的“公网 IP 地址”，因为它常常待在“NAT”（网络地址转换）后面。全世界可用的公网 IPv4 地址有 37 亿个，不够分给每一台联网设备。为了解决这个问题，网络工程师做出了 NAT，也就是把本地 IP 地址转换成公网 IP 地址的设备。这样，多台设备可以共用少数几个公网 IP 地址上网。STUN 返回的，就是互联网上其他人能找到你的那个 IP 地址，之后也许就能建立点对点连接。

但有时这种连接会失败。有些 NAT 不允许来自陌生 IP 的入站流量，除非 NAT 后面的设备已经和对方建立了连接；有些 NAT 有厂商自己加上的复杂行为；还有些干脆被防火墙挡住了连接。

因此，IETF 设计了一个新协议，叫 TURN（Traversal Using Relays around NAT，借助 NAT 周围的中继来穿越）。它是 STUN 的扩展。TURN 要求客户端先通过身份验证，它的主要用途是在两端无法直接连通时，让通信仍然能够进行。TURN 服务器充当中继，两端不必直接相连。它们把流量发给一台够得着的 TURN 服务器，由服务器把数据包转给另一端。

要使用 TURN 服务器，客户端先发一个 Allocate（分配）请求。请求成功后，服务器会留出一份“分配”（allocation）：服务器上的一个中继传输地址，也就是一个公网 IP 地址加端口，在限定时间内租给这个客户端。走这条中继路径时，两端之间的全部流量，包括媒体数据包，都会经过 TURN 服务器，再由它转给另一端。TURN 服务器也必须能从公网访问，所以 Cloudflare 提供了公共端点 `turn.cloudflare.com`。

![TURN 中继流程：Alice 和 Bob 各自向 TURN 服务器申请分配，分别拿到中继端口 50000 和 50001；Alice 发给 Bob 的媒体包先到 TURN，再由 TURN 转交给 Bob](/research-media/2026-12-27-cloudflare-udp-flood-protection/03-turn-relay.png)

TURN 服务器的输入输出负担很重，尤其是在我们面对的这类流量下。它必须尽快转发流量，传输质量才能最好。和 1.1.1.1 一样，`turn.cloudflare.com` [使用任播](https://blog.cloudflare.com/webrtc-turn-using-anycast/)，用户会连到 335 个以上数据中心里离自己最近的那一个，再通过我们的网络把数据包从一端送到另一端。任播的意思是，同一个 IP 地址由许多地方的服务器共同对外提供，网络会把你的请求送到其中最近的一处。

## 上一次，一条共享的限速拖累了所有人

TURN 服务器面向公众开放，这让它们容易成为攻击目标。Cloudflare 在 2025 年就遇到过一次这样的 UDP 洪水突发。当时，使用 TURN 的视频通信被限流，我们检测到问题并启动了事故处理。从我们这边看，有大量数据包被丢掉，好像客户的连接撞上了网络吞吐量的上限。我们自己的 DoS 防护造成了丢包，看起来就像服务正在遭受 DoS 攻击。

根因出在边缘服务器的架构上，媒体服务本身没有问题。Cloudflare 的每一项边缘服务，都处在一层叫作[拒绝服务守护进程（DoSD）的 DoS 防护](https://blog.cloudflare.com/deep-dive-cloudflare-autonomous-edge-ddos-protection/)之下。STUN 和 TURN 这类 UDP 服务，受一套通用防护保护。这套防护规定了服务每秒最多能回应多少个数据包。没有这层防护，恶意攻击者就可能借用我们的基础设施去攻击别的服务器。这类攻击叫“放大攻击”。我们的 STUN 服务器放大系数是 1.5，也就是说，`stun.cloudflare.com` 发出的绑定响应，比请求大 50%。如果攻击者伪造受害者的 IP，就能让 Cloudflare 的基础设施向这个目标灌入大量流量。为了减轻这种风险，DoS 团队设了一个阈值，出口数据包一旦超过上限就被丢掉。

可是，这种简单防护有一个重大缺陷：限速额度由所有来源共享。只要某一个终端用户的能力够强，就能把这个额度顶满，从而影响到所有其他使用 Cloudflare Realtime 的人。

![2025 年事故期间的流量图：曲线在中午前后明显抬升，随后出现密集的尖峰，并在晚间骤降](/research-media/2026-12-27-cloudflare-udp-flood-protection/04-2025-incident.png)

我们提高了通用 UDP 上限，给正常流量留出更多余量。但这次事故让我们意识到，UDP 洪水需要一个更好的解决办法。Realtime 需要一套更聪明、针对具体协议的 DoS 防护。

## 挡住噪声

STUN 和 TURN 主要跑在 UDP 上，不过两者也都支持 TCP，以及跑在 TCP 上的 TLS，作为备用。STUN 和 TURN 的默认端口是 3478（TLS 用 5349），限制严格的防火墙常常会挡住这些端口。为了绕开这一点，TURN 服务器往往也能通过 443 端口访问，也就是 HTTPS 用的端口，因为防火墙几乎从不挡它。实际运行中，Cloudflare 的公共 TURN 服务器 `turn.cloudflare.com` 同时监听 3478 和 443 端口。互联网上的扫描器很快就会发现这些开放端口，并向我们的服务器发送大量既不是有效 STUN、也不是有效 TURN 的流量。攻击者也可以用随机的 UDP 数据包去冲击这些服务器，因为这两个端口都接受 UDP。为了防御这种情况，我们先做了一个定制的数据包过滤器。

这个过滤器的目标，是把真实用户的流量，和那些用来试探公开互联网服务、或者发动简单 DoS 攻击的随机数据包分开。基本做法是检查一个数据包是否符合 STUN/TURN 消息的结构。

![STUN 消息头结构：开头两位为 00，接着是 STUN 消息类型和消息长度，然后是 Magic Cookie，以及共 96 位的事务 ID](/research-media/2026-12-27-cloudflare-udp-flood-protection/05-stun-message.png)

如果进来的数据包不符合上面的结构，这个来源的流量多半就不是 STUN/TURN，这些包可以直接丢掉。不过，我们还有一个问题。我们的目标是让数据包在 Cloudflare 基础设施里尽可能早地被丢掉，这样才能尽量少消耗资源。

## 我们过滤数据包的速度非常快

[Cloudflare 非常喜欢 eBPF](https://blog.cloudflare.com/tag/ebpf/)。扩展伯克利数据包过滤器（Extended Berkeley Packet Filter）是一项 Linux 内核技术，让你可以在内核里直接运行受沙箱限制的挂钩程序。比如，借助快速数据路径 eXpress Data Path，也就是 [XDP](https://en.wikipedia.org/wiki/Express_Data_Path)，流量刚经过我们服务器的网络接口，就可以被过滤。我们的边缘基础设施大量使用它：我们用 [Unimog](https://blog.cloudflare.com/unimog-cloudflares-edge-load-balancer/) 在同一数据中心的服务器之间做负载均衡，用它做了一个超级套接字 [tubular](https://blog.cloudflare.com/tubular-fixing-the-socket-api-with-ebpf/)，并且已经靠 eBPF 在解析器这一层过滤 DNS 流量。

![数据包在主机中的路径：网卡收到包后交给网卡驱动，XDP 程序可以在这里丢包或放行；放行的包再经过 sk_buff 分配、tc 入站、netfilter、IP 路由、UDP 层和套接字，最后到达用户态应用](/research-media/2026-12-27-cloudflare-udp-flood-protection/06-xdp-path.png)

XDP 本来会是这项工作的理想挂钩点，因为我们的硬件基础设施支持它，而且在 eBPF 提供的各种数据包过滤手段里，它的性能最好。可以看看我们之前那篇[对 eBPF 各种数据包过滤器做基准测试](https://blog.cloudflare.com/how-to-drop-10-million-packets)的文章。但在我们这个场景里，XDP 并不是最好的选择。

要理解原因，可以跟着一个请求，走一遍它在 Cloudflare 边缘服务器里的一生。发往 `turn.cloudflare.com` 的数据包，先通过[任播](https://www.cloudflare.com/learning/cdn/glossary/anycast-network/)被送到最近的 Cloudflare 数据中心，再由 Unimog 做负载均衡，然后由 Linux 的路由机制送到正确的套接字，最后通过 [tubular](https://blog.cloudflare.com/tubular-fixing-the-socket-api-with-ebpf/) 套接字到达我们的媒体服务器。

![发往 STUN/TURN 服务器的数据包路径：任播送到最近的数据中心，ECMP 路由器选出一台服务器，数据包经网卡到达服务器，Unimog 把它转到正确的服务器，tubular 选出套接字，最后到达 STUN/TURN 服务器](/research-media/2026-12-27-cloudflare-udp-flood-protection/07-packet-path.png)

我们不能用 XDP 来过滤 STUN/TURN 数据包，因为那样就要在 Linux 路由机制之前过滤。结果是，经过网络接口的每一个数据包都会调用我们的过滤器，这相当危险。路由之前的任何处理，都处在每一个数据包的关键路径上，因此会给所有发往 Cloudflare 边缘的流量增加延迟。这个延迟是纳秒量级，但在这个层面上，纳秒也要紧。到这一步，我们唯一的选择，是使用在 Linux 路由之后、套接字这一层被调用的挂钩。所以我们用了[套接字过滤器 BPF 挂钩](https://docs.kernel.org/networking/filter.html)。Linux 把数据包路由到某个套接字之后、数据包进入用户态之前，这个挂钩就会被调用。在那里，eBPF 程序可以像前面说的那样，决定丢掉这个包，还是放它过去。

确认 STUN 数据包格式是否正确，相当直接，因为它是无状态协议。只要确认数据包的结构符合 [RFC 8489](https://www.rfc-editor.org/info/rfc8489/) 就行。TURN 就麻烦一些，因为它是有状态的。前面说过，使用 TURN 时，你是在服务器上租用一个端口和地址，也就是一份分配。所以，要确认数据包是否正确，就得确认数据是发往一份真实存在的分配，这就要求我们跟踪这些分配。这些分配的状态存放在用户态 TURN 服务器的内存里，因此我们需要想办法，让 eBPF 程序也能访问这些数据。

![套接字过滤器与分配状态：Alice 的 Allocate 请求通过套接字过滤器并被判定为有效 STUN 后到达 TURN 服务器，服务器把分配写入 eBPF map；之后的媒体包由套接字过滤器询问这份分配是否存在，存在则放行给 TURN 服务器](/research-media/2026-12-27-cloudflare-udp-flood-protection/08-socket-filter.png)

在 eBPF 里，有一些数据结构可以让 eBPF 程序和加载它的用户态进程交换并保存数据。这些数据结构叫作 [map](https://docs.ebpf.io/linux/concepts/maps/)。每当一份分配被创建、更新或删除，用户态程序都会把这份分配的状态同步到一个 eBPF map 里。这样，每当有媒体数据包经过 TURN 服务器，eBPF 数据包过滤器都可以查这张 map，确认目标分配确实存在；如果不存在，就丢掉这个包。

## 把数据包过滤器部署到生产环境

好，现在我们有了一个可以部署到所有边缘服务器的数据包过滤器。可是，新的数据包过滤器上线之后，2025 年那样的事故还会再发生吗？回想一下，那次事故是出口路径上一条共享的 DoS 防护上限引起的。流量高峰期间，共享上限被超过，数据包就被丢掉了。我们给每一个 STUN/TURN 请求加上了按终端用户计算的限速，并丢掉了流量里的噪声，这应当能减轻出口路径上的负载。

2026 年 11 月 18 日至 21 日的 72 小时里，我们的公共 STUN 服务器 `stun.cloudflare.com` 收到了数十万个无效数据包。平时大约是每秒 20,000 个无效数据包，所以这几天发生了不同寻常的事。最可能的情况是，有人在用无效请求猛打这台公共 STUN 服务器。

![2026 年 11 月 18 日至 21 日公共 STUN 服务器收到的无效数据包曲线：前半段较低，11 月 19 日前后明显升高，之后维持在高位并多次起伏](/research-media/2026-12-27-cloudflare-udp-flood-protection/09-invalid-packets.png)

我查看了 Grafana 仪表盘上 UDP DoS 攻击的主要检测结果，想看看它能不能和前文那张 2025 年事故的图相比。结果如下：

![防护上线后的 UDP DoS 检测图：大部分时间接近底部，中间有若干细长的尖峰](/research-media/2026-12-27-cloudflare-udp-flood-protection/10-dos-detections.png)

可以看到，图上仍有一些尖峰，说明出现过 UDP 突发，但规模完全比不上 2025 年那次事故。这说明，我们实现的 eBPF DoS 防护，确实减轻了 STUN 和 TURN 两项服务出口路径上的一部分压力。

## eBPF 赢了

这个项目里用到的大部分技术思路，来自我们 2019 年的博客文章“[Cloudflare architecture and how BPF eats the world](https://blog.cloudflare.com/cloudflare-architecture-and-how-bpf-eats-the-world)”（这是我们博客里的一篇隐藏佳作，我强烈推荐）。Marek Majkowski 在文章结尾这样写道：有人说“软件正在吞噬世界”，而我会说：“BPF 正在吞噬软件。”这个项目再次说明，这句话是对的。如果你要做某种 DoS 防护，值得钻进 [eBPF 这个兔子洞](https://ebpf.io/what-is-ebpf/)看看。

想进一步了解 Cloudflare Realtime，可以看 [Realtime 开发者文档](https://developers.cloudflare.com/realtime/)。如果你在运行 STUN/TURN 服务器或其他实时 UDP 服务，欢迎在 [Cloudflare 社区](https://community.cloudflare.com/)或 [Cloudflare 开发者 Discord](https://discord.com/invite/cloudflaredev) 分享你用过、并且有效的 DoS 缓解办法。

## 来源

- 来源：转译自 Cloudflare 官方博客 [How we built UDP flood protection for Cloudflare Realtime](https://blog.cloudflare.com/dos-protection-stun-turn/)，作者 Tristan-Mihai Radulescu，页面标注 2026 年 12 月 22 日发布，阅读时间 13 分钟，标签为 Cloudflare Realtime、DDoS、eBPF、Internship Experience、TURN Server。非站内原创。
- 原文正文有 10 张图：开头的装饰性配图、STUN 绑定流程图、TURN 中继流程图、2025 年事故流量图、STUN 消息头结构图、XDP 在数据包路径中的位置图、边缘服务器内的数据包路径图、套接字过滤器与分配 map 的交互图、2026 年 11 月无效数据包曲线、防护上线后的 UDP DoS 检测图。本站已全部收录 PNG 原图，位置与原文一致，图中文字保留英文。原文没有表格和视频。作者头像、标签区、订阅区和页脚未译入。命令、字段名、协议名和主机名保持原文。链接保持原文。媒体文件存于本站 /research-media/2026-12-27-cloudflare-udp-flood-protection/。
- 资料截至 2026-12-27。英文正文、图表或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
