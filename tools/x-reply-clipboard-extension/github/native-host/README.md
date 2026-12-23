# GitHub CLI 本地桥接

GitHub 面板执行 Star 时会在浏览器里打开仓库页并点击 **Star 按钮**，在页面上核对已 Star 状态；不写 `gh api` Star，也不提交 Star 表单。可选的本机 [GitHub CLI](https://cli.github.com/) 桥接仅用于**发现**阶段排除已 Star 的仓库（`gh api` 只读）。浏览器扩展无法直接启动 `gh`，因此该能力需要注册 Chrome **Native Messaging** 主机。

## 前置条件

1. 已安装 `gh` 且执行过 `gh auth login`（与 GitHub 网页登录同一账号）。
2. 知道本扩展在 Chrome 里的 ID（`chrome://extensions` → 开发者模式 → 大互动智能体）。

## 安装（macOS / Linux）

```bash
cd tools/x-reply-clipboard-extension/github/native-host
chmod +x ghia_gh_host.py
./install.sh YOUR_EXTENSION_ID
```

脚本会把 `com.tuaran.ghia_gh_cli.json` 写到：

- Linux：`~/.config/google-chrome/NativeMessagingHosts/`（Chromium 系浏览器可能为 `chromium` 目录）
- macOS：`~/Library/Application Support/Google/Chrome/NativeMessagingHosts/`

JSON 内的 `path` 会替换为本仓库中 `ghia_gh_host.py` 的绝对路径，`allowed_origins` 会写入你的扩展 ID。

## 允许的主机命令

主机只接受三类请求（均由扩展后台发出）：

| 命令 | `gh` 行为 |
|------|-----------|
| `whoami` | `gh api user -q .login` |
| `is_starred` | `gh api /user/starred/{owner}/{repo} -i` |
| `star` | 核对 `expectLogin` 后 `gh api -X PUT /user/starred/{owner}/{repo}`，再 `is_starred` 回查 |

不会执行任意 shell，也不会 Star 未通过扩展校验的仓库名。

## 卸载

删除上述目录中的 `com.tuaran.ghia_gh_cli.json` 即可。