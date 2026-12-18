import XPage from '../../../../(x)/x-workbench/XPage'
import { loadGrokbotBotCodeSections } from '../../../../../lib/interaction/grokbotBotCode.js'
import { GROKBOT_PLAYBOOK_VERSION } from '../../../../../lib/interaction/grokbotPlaybook.js'
import GrokbotPlaybook from './GrokbotPlaybook'

const botCodeSections = loadGrokbotBotCodeSections()

export const dynamic = 'force-static'

const path = '/grokbot'
const canonicalUrl = 'https://x.2aran.com/grokbot'
const title = 'Grokbot 秘籍'
const intro =
  '用法秘籍：按关注类或发帖类选用；左勾选右指令；复制整段交给 Grokbot；确认前不代发。'
const description =
  'Grokbot 秘籍：关注类筛交朋友清单供站长回关，发帖类含马斯克动态观察等实验槽；取关实验归档。'
const jsonLd = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, description, url: canonicalUrl, inLanguage: 'zh-CN' }

export const metadata = {
  icons: { icon: '/x-brand.svg' },
  title: { absolute: `${title}｜大互动` },
  description,
  alternates: { canonical: canonicalUrl },
  openGraph: { type: 'website', title, description, url: canonicalUrl, locale: 'zh_CN' },
}

export default function GrokbotPage() {
  return (
    <XPage
      active="/grokbot"
      title={title}
      intro={intro}
      meta={
        <span>
          Playbook {GROKBOT_PLAYBOOK_VERSION} · 关注类 / 发帖类 / Bot法典
        </span>
      }
    >
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }} />
      <GrokbotPlaybook botCodeSections={botCodeSections} />
    </XPage>
  )
}