import fs from 'fs'
import path from 'path'

import { renderMarkdown } from '../research/markdown.js'

const ROOT = path.join(process.cwd(), 'content/grokbot')

const BOT_CODE_FILES = {
  legislative: {
    id: 'legislative',
    label: '立法',
    file: 'bot-code-legislative.md',
  },
  judicial: {
    id: 'judicial',
    label: '司法',
    file: 'bot-code-judicial.md',
  },
  enforcement: {
    id: 'enforcement',
    label: '执法',
    file: 'bot-code-enforcement.md',
  },
}

function loadBotCodeMarkdown(fileName) {
  const filePath = path.join(ROOT, fileName)
  return fs.readFileSync(filePath, 'utf8')
}

/** Server/build: Grokbot「Bot法典」三份原文渲染结果，供页面传入客户端秘籍组件。 */
export function loadGrokbotBotCodeSections() {
  return Object.values(BOT_CODE_FILES).map(({ id, label, file }) => {
    const markdown = loadBotCodeMarkdown(file)
    return {
      id,
      label,
      html: renderMarkdown(markdown, { seed: `grokbot-bot-code:${id}`, title: label }),
    }
  })
}