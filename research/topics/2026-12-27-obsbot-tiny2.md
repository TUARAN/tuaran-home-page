---
title: 用两条预设让桌面摄像头在白板和手稿之间切换
category: topics
date: 2026-12-27
tags: [摄像头, 教学, Python]
content_type: guide
summary: 开源工具 obsbot-tiny2 能记住云台角度和变焦，适合固定机位的桌面演示。作者用 Tiny 2 Lite 做了实机测试。
tldr: 讲一道几何题，先让镜头看白板，再转到桌上看手绘图。最耽误时间的往往是转回去以后，白板最右边的一列字刚好被切掉。
author: TUARAN
assistance: Codex
model: gpt-6.3-astra
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

讲一道几何题，先让镜头看白板，再转到桌上看手绘图。最耽误时间的往往是转回去以后，白板最右边的一列字刚好被切掉。

obsbot-tiny2 可以把摄像头朝向和变焦一起存成带名字的预设。给白板取名 board，给桌面取名 desk，切换时叫出名字，省去每次手调角度的麻烦。这是独立开发者的非官方项目，提供 Python 库、命令行、REST 和 MCP 服务，也可以接入 Claude Code。

## 接上相机，先做一轮往返

在 macOS 或 Linux 的 Python 虚拟环境里安装核心包，列出设备。视频画面仍可交给原来的会议软件预览。只控制云台时，核心包不需要另外安装用于拍照的 vision 扩展。

```sh
pip install obsbot-tiny2
obsbot-tiny2 list
```

把镜头调到桌面，让纸张四角都进入画面，留一点给手移动的余量。保存 desk。再调到白板，确认板书两端都在画面内，保存 board。下面两组命令之间需要手动换一次构图。

```sh
obsbot-tiny2 preset save desk
```

```sh
obsbot-tiny2 preset save board
obsbot-tiny2 preset go desk
obsbot-tiny2 preset go board
```

第一次往返最好让同事从会议另一端看。白板有没有被共享窗口裁掉，手指会不会挡住题目，远端看到的字够不够大，都比云台能否转到指定角度更值得检查。换了支架或挪过相机后，原来的角度还在，画面里的位置却变了，要重新保存。

## 只让助手切镜头

如果演示就这两个固定画面，命令行已经够用。想用自然语言叫助手切换，可以启用服务端的预设限制，另行禁止拍照、限制水平和俯仰角度。能把镜头转到桌面和能把桌面照片传给助手，是两项需要分别决定的权限。演示前也要检查转动途中的画面，两个终点之间可能正好经过另一张办公桌。

## 先看清型号后缀

作者公开的真机测试用的是 **Tiny 2 Lite**，覆盖 macOS 和 Linux 上的控制、预设、拍照、录像、连拍及两种服务。名称更接近项目名的 Tiny 2 仍列在技术预览中，双机和校准相关功能也在预览。项目不支持 Windows，其他型号会被库拒绝。首页动图中的摄像头是模拟设备，不能据此判断自己的型号已经过实测。

## 使用资料

[项目与命令示例](https://github.com/dougcalobrisi/obsbot-tiny2) · [开发者维护的实测功能表](https://doug.sh/docs/obsbot-tiny2/concepts/supported-cameras/)
