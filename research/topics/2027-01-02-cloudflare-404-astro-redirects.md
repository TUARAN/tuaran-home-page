---
title: "用 Cloudflare 分析找出 404 错误，再在 Astro 中修复"
category: topics
date: 2027-01-02
time: 10:21
author: TUARAN
tags: ["Cloudflare","Astro","404","重定向","网站迁移"]
topic_type: tech
subjects: [web_cloud]
content_type: archive
summary: "作者从 Cloudflare 的域名请求统计中找出 404 地址，区分自动探测和真正丢失的页面，再用 Cloudflare Pages 上的 _redirects 修复 Astro 网站的失效链接。"
tldr: "Cloudflare 免费版就能筛选 404 请求。优先处理搜索引擎访问到的失效地址和站内死链，永久地址变更使用 301，并在预览站点逐条验证跳转。"
assistance: 生文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

我正往这个网站上添加 PDF 格式的演讲幻灯片，想知道 Cloudflare 会不会统计这些文件的下载次数。找这个数字时，账户概览却让我看到了另一个数：过去 24 小时，我所有域名收到的请求中，有 30.67% 返回了 4xx 错误。常见的 404，也就是“找不到页面”，就属于这一类。

2026 年 3 月，这个网站[从 WordPress 迁移到了 Astro](https://kgolubic.com/posts/why-i-moved-to-astro)。当时我手动检查过一遍，看起来一切正常，但显然还是漏掉了一些东西。于是我开始寻找那些在迁移途中丢失的地址。下面的方法在 Cloudflare 免费版上都能用；文中的按钮和筛选器名称，是我在 2026 年 12 月 31 日的控制面板上看到的叫法。

## 两种统计数据

Cloudflare 有两套统计数据，很容易弄混：

- **Web Analytics（网站分析）**依靠[嵌在页面里的一段 JavaScript](https://developers.cloudflare.com/pages/how-to/web-analytics/)计数。它统计 HTML 网页的访问量，看不到 PDF、图片或 RSS 订阅，因为这些内容没有嵌入那段代码。
- **域名分析**统计所有到达 Cloudflare 的请求，[包括爬虫和带有威胁的访问](https://developers.cloudflare.com/analytics/account-and-zone-analytics/zone-analytics/)。要找 404 错误，就看这里。

打开第二种统计时，先在控制面板里选中域名，进入 **Analytics**，停留在 **Requests** 标签页。官方文档把详细筛选功能写在付费套餐下面，但我需要的那些筛选器，免费版也能用。

## 列出返回 404 的地址

1. 把时间范围设为最近 30 天。
2. 点击 **Add filter**，选择 **Status code**、**equals**，再填入 `404`。文档把这个筛选器叫作“Edge status code”。
3. 点击 **Apply**，向下滚动到 **Top paths**。

这份列表可以导出，我导出的文件里有被请求次数最多的 100 个地址。按照文件中各地址所占的比例推算，我的网站在 30 天里返回了大约 24,800 次 404。所有这些次数都只是估计值，因为 Cloudflare 会[对数据抽样](https://developers.cloudflare.com/analytics/sampling/)，而我文件里的每个数字都是十的倍数。

**Path** 筛选器选择 **equals** 时，会精确匹配整个地址，连末尾的斜杠也算在内。我用 `/talks` 筛选，得到十条请求，全部是重定向，因为这个页面的实际地址是 `/talks/`。

## 把机器人访问和丢失的页面分开

100 个地址中，至少有 77 个来自自动程序，它们在寻找密码和有漏洞的软件，例如 `/.env`、`/wp-login.php`、`/config.php`、`/.git/config`、`/docker-compose.yml`。静态网站没有 PHP，也没有数据库，我的网站上更不存在这些文件，所以返回 404 本来就是正确的。如果这些记录妨碍你查看，可以再加一个筛选条件，排除包含 `.php` 的路径。

下面这些地址则值得仔细看看：

| 地址 | 30 天内的请求次数 | 说明 |
| --- | --- | --- |
| `/feed/` | 760 | 旧 WordPress 网站的 RSS 订阅 |
| `/favicon.ico` | 490 | 网站图标，我原来只有 SVG 格式 |
| `/cdn-cgi/l/email-protection` | 480 | Cloudflare 自带的[邮箱地址混淆功能](https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/) |
| `/office-365-overview` | 110 | 我某篇文章中的失效链接 |
| `/posts/vmware-player-3/windows7-xp-mode` | 100 | 我某篇文章中的失效链接 |
| `/blog/metode-sigurnosnih-kopija` | 80 | 我某篇文章中的失效链接 |
| `/sitemap.xml` | 80 | Astro 的站点地图位于 [`/sitemap-index.xml`](https://docs.astro.build/en/guides/integrations-guide/sitemap/) |

### 怎样认出旧的 WordPress 地址

大多数 WordPress 网站使用相同的地址格式，记住几种规律就能认出来：

- `/feed/` 是 [RSS 订阅](https://wordpress.com/support/feeds/)。
- `/wp-content/uploads/2025/04/` 表示上传的文件，按[年份和月份分文件夹存放](https://wordpress.org/documentation/article/settings-media-screen/)。
- `/wp-json/` 是 [REST API](https://developer.wordpress.org/rest-api/extending-the-rest-api/routes-and-endpoints/)。

自动程序也会尝试这些常见地址。我筛选出路径中包含 `/wp-content/uploads` 的请求，36 个地址里，大多数是它们瞎猜出来的，比如 `backup.sql`、`xc.php` 和 `/2026/06/geko.php`。只有三个是我确实发布过的文件，我一看名字就认出来了：两张是 Memgraph Lab 相关文章里的截图，另一张是我在 [Write the Docs Kenya 演讲](https://kgolubic.com/talks/)时用的 PDF 幻灯片。如果你已经记不清一个网站原来有什么，可以用互联网档案馆的 [Wayback Machine](https://web.archive.org/) 查一查，看看某个页面或文件是否曾经存在。

### 搜索引擎在找什么

保留 `404` 筛选条件，再添加 **Verified Bot Category**，选择[搜索引擎爬虫](https://developers.cloudflare.com/bots/concepts/bot/verified-bots/)对应的值。这样一来，我的列表只剩三个地址：`/favicon.ico`、`/sitemap.txt` 和 `/office-365-overview`。这说明搜索引擎已经不再寻找那些在迁移中消失的文章了。如果你只来得及处理一份列表，就先修这份。

### 自己文章里的失效链接

我把导出的文件交给 Claude Code。它先拿文件和代码仓库里的文章对照，再检查生成后网站中的每一个内部链接，找出了七个不存在的地址。指向这些地址的链接，分布在八篇较旧的文章里，这些文章最初发表在 Sistemac 门户网站上。

其中四个地址指向 `/blog/`，而这个网站根本没有这个目录。VMware Player 那篇文章里的链接是相对链接 `windows7-xp-mode`，开头没有斜杠。文章本身位于 `/posts/vmware-player-3/`，所以浏览器把链接拼到这个目录后面，请求了 `/posts/vmware-player-3/windows7-xp-mode`。如果你自己迁移网站，发布前一定要在新版本上运行链接检查工具。要是我当时这么做了，这七个问题一个都不会漏掉。

## 添加重定向

重定向就是告诉浏览器：你找的旧地址已经换地方了，请去新地址。部署在 Cloudflare Pages 上的 Astro 项目，可以把重定向规则写进 `public` 文件夹里一个没有扩展名、名为 `_redirects` 的文件。Astro 会把 `public` 中的[所有内容原样复制](https://docs.astro.build/en/basics/project-structure/#public)到构建结果里，Cloudflare Pages 再[读取这个文件并应用规则](https://developers.cloudflare.com/pages/configuration/redirects/)。每一行依次写旧地址、新地址和状态码：

```
# public/_redirects
/feed /rss.xml 301
/feed/ /rss.xml 301
/sitemap.xml /sitemap-index.xml 301
/office-365-overview /posts/office-365-overview/ 301
/posts/vmware-player-3/windows7-xp-mode /posts/windows7-xp-mode/ 301
/blog/* /posts/:splat 301
```

下面几条规则，一部分来自文档，一部分是我写自己的文件时总结的：

- 每行末尾写上 `301`，表示永久跳转。不写的话，Cloudflare 会使用 302，也就是临时跳转，Google 随后会[在搜索结果中保留旧地址](https://developers.google.com/search/docs/crawling-indexing/301-redirects)。
- 如果人们会同时使用带末尾斜杠和不带斜杠的地址，两种都要写上。
- 星号代表地址剩下的部分，`:splat` 会把这部分放到新地址里。因此，一行规则就能处理 `/blog/` 下的所有文章。这类规则要放在文件底部，排在精确地址之后。
- 一个文件最多容纳 2,000 条精确重定向，以及 100 条按模式匹配的重定向。

Astro 的 `astro.config.mjs` 里也有[自己的 `redirects` 设置](https://docs.astro.build/en/guides/routing/#configured-redirects)。如果是没有适配器的静态网站，这个设置会生成一个带有 meta refresh 标签的 HTML 页面，而且[不支持状态码](https://docs.astro.build/en/reference/configuration-reference/#redirects)。浏览器会按这个标签跳转，但订阅阅读器访问 `/feed/` 时期待的是 XML 数据，却会收到一个 HTML 页面。所以我把所有规则都写进了 `_redirects`。

网站图标的问题，我通过往 `public` 里放一个真正的 `favicon.ico` 解决了。`/sitemap.txt` 我没有处理，因为 `robots.txt` 已经列出了正确的站点地图。那两张 Memgraph 截图也没管，新网站上没有可以替代它们的文件。Google [建议不要](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)把许多旧地址统统跳转到一个无关页面，比如首页，还建议重定向至少保留一年。

## 检查结果

Cloudflare Pages 会为每个分支构建[一个预览版本](https://developers.cloudflare.com/pages/configuration/preview-deployments/)，`_redirects` 在预览版本里同样有效。发布前，Claude Code 在预览站点上请求了每一个旧地址，检查最后跳到了哪里。你也可以用 `curl` 做同样的检查：

```
curl -sI https://kgolubic.com/feed/ | grep -i -E "^HTTP|^location"
```

```
HTTP/2 301
location: /rss.xml
```

发布后，把 Cloudflare 的筛选条件改成 **Status code** 等于 `301`，就能看到旧地址还有多少人在用。过一个月，再拉一次 `404` 列表，和第一次导出的文件做比较。

## 来源

- 来源：转译自 Kruno Golubić 的 [Finding 404 errors in Cloudflare analytics and fixing them in Astro](https://kgolubic.com/posts/finding-404s-in-cloudflare-analytics/)，发布于 2026-12-31（Asia/Shanghai）。非站内原创。
- 原文正文以文字、代码和表格为主，表格已完整保留。原文没有正文配图或视频，未使用站内配图目录。
- 资料截至 2027-01-02。英文正文或链接页面若有更新，以原页为准。
