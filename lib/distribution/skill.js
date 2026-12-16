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
import { listDistributionCatalogShapes } from './platformCatalog.js'
import { DISTRIBUTION_AGENT_PLATFORM_IDS, DISTRIBUTION_PLAYBOOKS, DISTRIBUTION_SHORT_PLAYBOOKS } from './playbooks.js'
import { getDistributionPlatform } from './platforms.js'

function bullet(lines) {
  return lines.map((line) => `- ${line}`)
}

function catalogSections() {
  const lines = [
    '## 平台清单',
    '',
    '分发分成四种形态：观点（`short`）、文章（`article`）、电子书（`ebook`）、开源项目（`opensource`）。每一项写明「已支持」才有下文手册，可以执行。标成待支持的平台只在清单里占位：任务里如果出现，跳过并回报「手册未写」，不要探索发布，不要询问。电子书和开源项目目前整类都没有手册，任务台也不会为它们建任务。',
    '',
  ]
  for (const shape of listDistributionCatalogShapes()) {
    lines.push(`### ${shape.verb}（\`${shape.id}\`）已支持 ${shape.supported}/${shape.total}`, '')
    for (const group of shape.groups) {
      const items = group.platforms.map((item) => (
        item.supported ? `${item.label}（\`${item.playbookId}\`，已支持）` : `${item.label}（待支持）`
      ))
      lines.push(`- ${group.label}：${items.join('、')}`)
    }
    lines.push('')
  }
  return lines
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
    `  ${DISTRIBUTOR_PRODUCT_NAME}（2aran-distributor）。站长任务台用调度电脑浏览器、自备账号模式用 ego lite，把观点、文章发到各内容平台；电子书和开源项目已列入平台清单，没有手册的平台不要执行。`,
    '  Use when: 用户粘贴「2aran 分发任务」或「自备账号」分发任务，或要求把观点、文章、电子书、开源项目同步到自己的内容平台账号。',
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
    '- 只执行任务里列出、且本 skill 有对应形态手册的平台。平台清单里标为待支持、或下文没有手册的平台，直接跳过，回报写「手册未写」；不要边探索边发布，也不要为此询问。',
    '- 按任务里的平台顺序逐个处理：一个平台发布并核对完，再开始下一个。',
    '',
    ...catalogSections(),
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
