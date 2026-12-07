// 东尼分发 Skill 的安装说明：给用户的 Agent 读，按说明自行完成安装。
// 公开地址 /tools/aran-distributor/install.md；工具页第 2 步让用户把这个地址交给 Agent。

import {
  DISTRIBUTOR_PRODUCT_NAME,
  DISTRIBUTOR_SKILL_NAME,
  HARNESS_VERSION,
  PUBLIC_SKILL_DOWNLOAD_PATH,
  SITE_ORIGIN,
} from './harness.js'

export const INSTALL_GUIDE_PATH = '/tools/aran-distributor/install.md'
export const INSTALL_GUIDE_URL = `${SITE_ORIGIN}${INSTALL_GUIDE_PATH}`
export const INSTALL_PROMPT = `按 ${INSTALL_GUIDE_URL} 的说明安装${DISTRIBUTOR_PRODUCT_NAME}`

export const EGO_LITE_HOME = 'https://lite.ego.app/'

export const EGO_LITE_DOWNLOADS = [
  { label: 'macOS · Apple 芯片', href: 'https://cdn.ego.app/setup/macos/arm64/egolite-Y7MbxKIuhzFB.dmg' },
  { label: 'macOS · Intel 芯片', href: 'https://cdn.ego.app/setup/macos/x64/egolite-Y7MbxKIuhzFB.dmg' },
  { label: 'Windows', href: 'https://cdn.ego.app/setup/windows/x64/egoliteSetup-Y7MbxKIuhzFB.exe' },
]

/** 已支持的 Agent 与各自的用户级 skills 目录。 */
export const SUPPORTED_AGENTS = [
  { name: 'Claude Code', skillsDir: '~/.claude/skills' },
  { name: 'Codex', skillsDir: '~/.codex/skills' },
  { name: 'Cursor', skillsDir: '~/.cursor/skills' },
  { name: 'WorkBuddy', skillsDir: '~/.workbuddy/skills' },
  { name: '豆包办公', skillsDir: '~/.doubao/skills' },
]

export const FALLBACK_SKILLS_DIR = '~/.agents/skills'

export function buildDistributorInstallGuide() {
  const downloadUrl = `${SITE_ORIGIN}${PUBLIC_SKILL_DOWNLOAD_PATH}`
  const agentRows = SUPPORTED_AGENTS.map(
    (agent) => `| ${agent.name} | \`${agent.skillsDir}/${DISTRIBUTOR_SKILL_NAME}/SKILL.md\` |`,
  )

  return [
    `# 安装${DISTRIBUTOR_PRODUCT_NAME}`,
    '',
    `> 给 Agent 读的安装说明。用户把这个地址交给你时，按下列步骤替用户完成安装，每步做完简短告知结果。Skill 版本 ${HARNESS_VERSION}。`,
    '',
    `${DISTRIBUTOR_PRODUCT_NAME} 运行在 Agent 里。本节面向**自备账号（访客）**：由 Agent 操作 ego lite 浏览器，把 2aran.com 的文章发到用户自己的各平台账号。站长任务台在**调度电脑**上用已有浏览器执行，由译文和分发助手操作，**不要求** ego lite。已支持：` +
      SUPPORTED_AGENTS.map((agent) => agent.name).join('、') +
      '。',
    '',
    '## 1. 确认 ego lite 已安装',
    '',
    '运行 `command -v ego-browser`（Windows 用 `where ego-browser`）。',
    '',
    '- 有输出：继续第 2 步。',
    `- 没有输出：停下，请用户先从 ${EGO_LITE_HOME} 下载 ego lite，安装后打开一次并完成引导（引导时会注册 \`ego-browser\` 命令），完成后告诉你再继续。不要替用户下载或运行安装包。直链：`,
    ...EGO_LITE_DOWNLOADS.map((item) => `  - ${item.label}：${item.href}`),
    '- 用户说已完成引导但仍找不到命令：检查 `~/.local/bin/ego-browser`，提醒用户重开终端或新开一个会话。',
    '',
    '## 2. 下载 Skill 到你自己的 skills 目录',
    '',
    `Skill 文件地址：${downloadUrl}（纯 Markdown，就是 SKILL.md 本身）。`,
    '',
    '按你自己是哪个客户端选目录：',
    '',
    '| Agent | 保存位置 |',
    '| --- | --- |',
    ...agentRows,
    `| 其他支持 skills 的 Agent | \`${FALLBACK_SKILLS_DIR}/${DISTRIBUTOR_SKILL_NAME}/SKILL.md\`；不确定时问用户 |`,
    '',
    'macOS / Linux：',
    '',
    '```bash',
    `mkdir -p <skills 目录>/${DISTRIBUTOR_SKILL_NAME}`,
    `curl -fsSL ${downloadUrl} -o <skills 目录>/${DISTRIBUTOR_SKILL_NAME}/SKILL.md`,
    '```',
    '',
    'Windows PowerShell：',
    '',
    '```powershell',
    `New-Item -ItemType Directory -Force "$HOME\\<skills 目录>\\${DISTRIBUTOR_SKILL_NAME}" | Out-Null`,
    `Invoke-WebRequest ${downloadUrl} -OutFile "$HOME\\<skills 目录>\\${DISTRIBUTOR_SKILL_NAME}\\SKILL.md"`,
    '```',
    '',
    `已有旧版时直接覆盖。下载后确认文件开头是 \`---\` 和 \`name: ${DISTRIBUTOR_SKILL_NAME}\`。`,
    '',
    '## 3. 确认 ego-browser skill 也在',
    '',
    `ego lite 安装时会把 \`ego-browser\` skill 放进常见 Agent 的 skills 目录。检查你的 skills 目录或 \`${FALLBACK_SKILLS_DIR}\` 下有没有 \`ego-browser/\`；都没有时运行 \`npx skills add citrolabs/ego-lite\`。`,
    '',
    '然后运行 `ego-browser skill` 自检：能打印使用指南就算装好。',
    '',
    '## 4. 告诉用户下一步',
    '',
    '安装完成后，请用户新开一个会话（skill 在新会话里才会加载）。任何公开文章都可以按这个 Skill 分发：用户把文章链接交给你；若是 2aran.com 文章页，也可以点「分发到我的号」，把复制的任务指令粘贴给你。',
    '',
    '每个平台第一次分发时，你会把浏览器交给用户登录；登录态保存在 ego lite 里，之后不用再登。',
    '',
  ].join('\n')
}
