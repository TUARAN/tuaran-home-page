---
title: 直播画面卡住了，怎样检查播放列表
category: topics
date: 2026-12-30
tags: [HLS, 直播, Cloudflare]
summary: 两次读取直播列表，比较序号和末尾的分片地址，再查回看时长、延迟和广告切换信号。
tldr: 两次读取直播列表，比较序号和末尾的分片地址，再查回看时长、延迟和广告切换信号。
topic_type: tech
content_type: archive
author: TUARAN
assistance: Codex
review_ready: false
ad_eligible: false
pv: 0
---

**hls-inspector-worker** 在 Cloudflare Workers 上运行，无需额外依赖。它能避开浏览器跨域读取的限制，检查 HLS 播放列表（`.m3u8`）和低延迟 HLS，查看直播有没有新分片，还能读出列表里的二进制 ANSI/SCTE-35 信号。

> 免费试用在线版，无需注册
> - [HLS 测试与跨域分析](https://octocut.com/tools/hls-stream-tester)
> - [SCTE-35 Base64 和十六进制解码](https://octocut.com/tools/scte-35-decoder)

[![部署到 Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/samrat/hls-inspector-worker)

## 为什么要从边缘节点读播放列表

如果源站或内容分发网络（CDN）漏了 `Access-Control-Allow-Origin` 响应头，单靠浏览器运行的播放器（例如 hls.js、Bitmovin 演示程序）就可能一片空白，只报跨域错误。这个 Worker 从 Cloudflare 边缘节点读取 `.m3u8`，可以查这些信息。

- **跨域与 HTTP**。查看具体状态码、请求耗时和 `Access-Control-Allow-Origin` 的情况。
- **直播进度**。直播时，隔 2.5 秒再读一次列表，对比 `#EXT-X-MEDIA-SEQUENCE` 和最新分片的 URI，查编码器或 CDN 有没有停在原处。
- **自适应码率各档参数**。逐档列出分辨率、带宽、帧率、编解码器和解析后的播放地址。
- **回看窗口与分片时间**。查看可回看的总时长、分片数量、`#EXTINF` 最小值、平均值和最大值、时间线中断点，以及 `#EXT-X-PROGRAM-DATE-TIME` 显示的时间差。
- **低延迟直播（LL-HLS）**。检查 `#EXT-X-PART`、`PART-TARGET`、`HOLD-BACK` 和 `PART-HOLD-BACK`。
- **二进制 ANSI/SCTE-35 信号**。提取 `#EXT-X-CUE-OUT`、`#EXT-X-CUE-IN`、`#EXT-X-SCTE35` 和 `#EXT-X-DATERANGE` 标签。用纯 JavaScript 解开其中以 Base64 或 `0x` 十六进制表示的 `splice_info_section`，读出 `splice_insert`、`time_signal`、插播时长、`auto_return` 和 CUEI 分段描述符 `segmentation_descriptor`。
- **加密方式**。读取 `#EXT-X-KEY` 标明的方法，例如 NONE、AES-128、SAMPLE-AES。

## 怎样防止滥用和服务端请求伪造

- 响应一旦超过 512 KB，立即取消 `ReadableStream`，免得误读其他大文件耗尽内存或带宽。
- 只允许 HTTP、HTTPS 和 80、443 端口。拦截回环、RFC1918 私网、运营商级地址转换、链路本地地址、元数据主机和混淆过的数字 IP。手动跟随重定向，最多 3 跳，每跳都检查。
- 每个网址用 `caches.default` 在边缘缓存 10 秒，减少重复向外发请求。
- 使用 Workers 原生限流绑定，每个 IP 每分钟 20 次，每个接入点每分钟合计 120 次。
- 在 `wrangler.jsonc` 里用 `ALLOWED_ORIGINS` 指定允许的来源，例如 `https://yourdomain.com`。配合免费的 Cloudflare WAF 规则，在 Worker 运行前挡掉无关流量。

## 开始使用

```bash
git clone https://github.com/samrat/hls-inspector-worker.git
cd hls-inspector-worker
npm test
npx wrangler dev
```

发送一次测试请求。

```bash
curl -X POST http://127.0.0.1:8787 \
  -H "Content-Type: application/json" \
  -d '{"url":"https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8","check_advancing":true}'
```

部署到自己的 Cloudflare 账户。

```bash
npx wrangler deploy
```

### 上线前收紧访问范围

1. 在 `wrangler.jsonc` 中设置 `ALLOWED_ORIGINS`，填入网站来源，例如 `https://yourdomain.com,https://www.yourdomain.com`。
2. 把接口放在同一个源下，例如 `yourdomain.com/api/hls-inspect`，浏览器就无需发送跨域预检请求。
3. 给 `/api/hls-inspect` 加上 Cloudflare 免费的 WAF 限流和自定义规则，在调用 Worker 前拦住不合要求的来源和过量请求。

## 单独使用 SCTE-35 解码器

`src/scte35.js` 没有运行时依赖，在 Workers、浏览器和 Node.js 里都能用。

```js
import { decodeScte35 } from './src/scte35.js';

const decoded = decodeScte35('/DAlAAAAAAAAAP/wFAUAAAABf+/+LRQrAP4BI9MIAAEBAQAAfxV6SQ==');
console.log(decoded.command);
// { type: 'splice_insert', out_of_network: true, break_duration: { auto_return: true, duration_seconds: 212.5 }, ... }
```

## 许可

[OctoCut](https://octocut.com) 为直播和视频剪辑团队开发了这个工具，采用 MIT 许可。

## 来源

Samrat Man Singh（OctoCut），[《hls-inspector-worker》](https://github.com/samrat/hls-inspector-worker)，README 更新于 2026-12-29（UTC）。转译自原作，非站内原创。

原作许可声明如下。

```text
MIT License

Copyright (c) 2026 OctoCut

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
