// 由 harness 规则和平台手册生成 `2aran-distributor` skill（SKILL.md）。
// 生成结果提交在 codex-skills/2aran-distributor/SKILL.md，测试会核对两者一致。

import {
  AGENT_JOB_MODE_RULES,
  DISTRIBUTOR_PRODUCT_NAME,
  DISTRIBUTOR_SKILL_NAME,
  GUEST_MODE_RULES,
  HARNESS_RULES,
  HARNESS_VERSION,
  PRIMARY_EXECUTION_PATH_RULES,
  REPORT_FIELDS,
} from './harness.js'
import { DISTRIBUTION_AGENT_PLATFORM_IDS, DISTRIBUTION_PLAYBOOKS, DISTRIBUTION_SHORT_PLAYBOOKS } from './playbooks.js'
import { getDistributionPlatform } from './platforms.js'

function bullet(lines) {
  return lines.map((line) => `- ${line}`)
}

function playbookSection(id, playbook, { modeLabel = '长文' } = {}) {
  const platform = getDistributionPlatform(id)
  const modeNote = playbook.mode === 'short' || modeLabel === '观点帖' ? ' · 观点帖' : ''
  const lines = [
    `### ${platform?.shortLabel || id}${modeNote}（\`${id}\`，${playbook.verifiedAt} 实测）`,
    '',
    `- 入口：${playbook.entry}`,
    `- 登录判断：${playbook.login}`,
    '- 步骤：',
    ...playbook.steps.map((step, index) => `  ${index + 1}. ${step}`),
  ]
  for (const snippet of playbook.snippets) {
    lines.push(`- ${snippet.label}：`, '', '  ```js', `  ${snippet.code}`, '  ```', '')
  }
  lines.push(`- 核对：${playbook.verify}`, `- 成功标志：${playbook.success}`, '')
  return lines
}

export function buildDistributorSkill() {
  const lines = [
    '---',
    `name: ${DISTRIBUTOR_SKILL_NAME}`,
    'description: >',
    `  ${DISTRIBUTOR_PRODUCT_NAME}（2aran-distributor）。把 2aran.com 长文、观点帖（沸点/推文/想法/微博/微头条）或自备 Markdown 发到各内容平台；站长任务台用调度电脑浏览器，自备账号模式用 ego lite。`,
    '  Use when: 用户粘贴「2aran 分发任务」或「自备账号」分发任务，或要求把文章/观点帖同步到自己的内容平台账号。',
    'metadata:',
    `  version: "${HARNESS_VERSION}"`,
    '---',
    '',
    `# ${DISTRIBUTOR_SKILL_NAME}`,
    '',
    `由 2aran.com 的 \`lib/distribution/\` 生成，不要直接修改本文件。公开下载见站内「${DISTRIBUTOR_PRODUCT_NAME}」；在调度电脑维护 skill 时可运行 \`npm run distributor:skill:install\` 同步到本机，或按 install.md 下载 SKILL.md。`,
    '',
    '## 开工前',
    '',
    `- 任务里写明了 harness 版本。本 skill 的版本是 \`${HARNESS_VERSION}\`；与任务不一致时，先主动把本机 skill 更新到任务要求的版本（任务台在调度电脑按 install.md 或 \`npm run distributor:skill:install\` 更新；访客见「自备账号模式」安装说明），新开一轮会话确认 skill 已加载后再开工；无法自行更新时再停下说明。`,
    ...bullet(PRIMARY_EXECUTION_PATH_RULES),
    '- 任务列出的平台在下方没有手册时，先问任务创建者：跳过，还是边探索边发布。探索发布时同样遵守全部安全规则，并在回报里给出这个平台的手册草稿（入口、登录判断、步骤、核对、成功标志）。',
    '- 按任务里的平台顺序逐个处理：一个平台发布并核对完，再开始下一个。',
    '',
  ]

  for (const section of HARNESS_RULES) {
    lines.push(`## ${section.title}`, '', ...bullet(section.rules), '')
  }

  lines.push('## 平台手册', '', '手册里的选择器和代码片段优先使用；失效时自己看页面处理，并记进回报的「手册偏差」。', '')
  for (const id of DISTRIBUTION_AGENT_PLATFORM_IDS) {
    lines.push(...playbookSection(id, DISTRIBUTION_PLAYBOOKS[id], { modeLabel: '长文' }))
  }
  lines.push('### 观点帖手册', '')
  for (const [id, playbook] of Object.entries(DISTRIBUTION_SHORT_PLAYBOOKS)) {
    lines.push(...playbookSection(id, playbook, { modeLabel: '观点帖' }))
  }

  lines.push('## 自备账号模式', '', ...bullet(GUEST_MODE_RULES), '')
  lines.push('## 任务台模式', '', ...bullet(AGENT_JOB_MODE_RULES), '')
  lines.push('## 回报', '', '全部平台处理完后，在对话里按平台逐条回报（任务台模式也要）：', '', ...bullet(REPORT_FIELDS), '')

  return lines.join('\n')
}
