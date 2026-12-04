import XPage from '../../../../(x)/x-workbench/XPage'
import { GROKBOT_PLAYBOOK_VERSION } from '../../../../../lib/interaction/grokbotPlaybook.js'
import GrokbotPlaybook from './GrokbotPlaybook'

export const dynamic = 'force-static'

const path = '/grokbot'
const canonicalUrl = 'https://x.2aran.com/grokbot'
const title = 'Grokbot 秘籍'
const intro =
  '勾选规则，右侧指令实时同步；复制整段交给 Grokbot，按规则连续执行 following 治理（不是先出候选名单再确认）。'
const description =
  'Grokbot 关注列表治理：没回关则取关、保留优先、左右同步生成指令；含 2026-11 连续执行实验汇总。'
const jsonLd = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: canonicalUrl, inLanguage: 'zh-CN' }

export const metadata = {
  title: { absolute: `${title}｜X大互动` },
  description,
  alternates: { canonical: path },
  openGraph: { type: 'website', title, description, url: canonicalUrl, locale: 'zh_CN' },
}

export default function GrokbotPage() {
  return (
    <XPage
      active="/grokbot"
      title={title}
      intro={intro}
      meta={<span>Playbook {GROKBOT_PLAYBOOK_VERSION} · 左勾选右指令 · 连续执行</span>}
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <GrokbotPlaybook />
    </XPage>
  )
}