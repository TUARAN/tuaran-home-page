import Link from 'next/link'

import AdminBook, { AdminBookChapter } from '../../../components/AdminBook'
import { BookPara, BookPoints, BookProse, BookSection, BookTable } from '../../../components/ResearchBook'
import AdminPageGate from '../../../components/AdminPageGate'
import { AdminPage } from '../../../components/ui'
import { createNumbering, outlineBook } from '../../../../../lib/admin/bookOutline'
import {
  SECURITY_STANDARDS,
  SECURITY_STANDARD_GROUPS,
  SECURITY_STANDARDS_UPDATED_AT,
} from '../../../../../lib/admin/securityStandards'

export const metadata = {
  title: '安全规范',
  description: '移动智能终端与业务安全规范、标准的摘要与原文入口，仅站长可见。',
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
}

const BOOK = {
  spine: '安全规范',
  slogan: '先认标准，再查风险',
  subtitle: '安全规范与标准摘要',
  line: '七份规范按中国移动企业规范与国家、行业标准分篇。每章给出摘要、要点、版本状态和原文入口，并标明已被新版代替的版本。',
}

const PREFACE_ID = 'preface-guide'
const PREFACE_TITLE = '读法与来源'

const LINK_CLASS =
  'inline-flex items-center gap-1 rounded-full border border-[#d0d2c8] bg-white px-3 py-1.5 text-[12px] font-medium text-[#8b5a1f] no-underline transition hover:border-[#b6a06a] hover:bg-[#faf6ec] dark:border-[#3a3f3a] dark:bg-[#151a20] dark:text-[#d6c08b] dark:hover:border-[#6e6242] dark:hover:bg-[#1b1a14]'

const BY_ID = new Map(SECURITY_STANDARDS.map((item) => [item.id, item]))

function documentFacts(doc) {
  return [
    ['文档编号', doc.code || '未公开编号'],
    ['发布方', doc.issuer],
    ['发布 / 实施', doc.publishedAt],
    ['版本状态', doc.status],
    ['适用对象', doc.scope],
  ]
}

function DocumentChapter({ doc }) {
  const numbers = createNumbering()
  return (
    <BookProse>
      <BookPara>{doc.summary}</BookPara>

      <BookSection id={`${doc.id}-facts`} num={numbers.section()} title="基本信息">
        <BookTable
          label={numbers.table()}
          title="文档信息"
          head={['项目', '内容']}
          rows={documentFacts(doc)}
          note={doc.versionNote}
        />
      </BookSection>

      <BookSection id={`${doc.id}-points`} num={numbers.section()} title="核心要点">
        <BookPoints items={doc.points} />
      </BookSection>

      <BookSection id={`${doc.id}-source`} num={numbers.section()} title="查看原文档">
        <div className="flex flex-wrap gap-2">
          {doc.links.map((link) => (
            <a key={link.url} href={link.url} target="_blank" rel="noreferrer" className={LINK_CLASS}>
              {link.label} <span aria-hidden="true">↗</span>
            </a>
          ))}
        </div>
        <ul className="mt-3 space-y-1.5 text-[12px] leading-6 text-[#777966] dark:text-gray-500">
          {doc.links.map((link) => (
            <li key={link.url}>
              <span className="font-medium text-[#62645b] dark:text-gray-400">{link.label}：</span>
              {link.note}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[12px] leading-6 text-[#777966] dark:text-gray-500">
          原文链接在新标签页打开。中国移动企业标准与内部手册无官方公开下载，第三方来源仅作检索线索；正式受控版本请走内部渠道。
        </p>
      </BookSection>
    </BookProse>
  )
}

function PrefaceChapter({ item }) {
  return (
    <AdminBookChapter
      key={item.id}
      id={item.id}
      chapter={item.chapter}
      title={item.heading}
      running={BOOK.slogan}
    >
      <BookProse>
        <BookPara>
          这里收着 7 份移动智能终端与业务安全规范、标准的摘要、核心要点和原文入口，资料更新于 {SECURITY_STANDARDS_UPDATED_AT}。它用于安全自查、整改和评估时快速对口径，不代替正式标准文本和内部受控文件。
        </BookPara>
        <BookPoints
          ordered
          items={[
            '每章先给出文档摘要和基本信息，再列出核心要点，最后给出查看原文档的链接。',
            '版本状态标为「已废止」或「已被代替」的文档只作历史对照；做现行评估时请核对并改用现行版本。',
            '中国移动企业规范与内部手册没有官方公开下载，原文链接指向公开来源页或第三方文档站；正式受控版本请走内部渠道。',
          ]}
        />
        <BookPara>
          回到{' '}
          <Link href="/admin/security-self-check" className="underline">
            安全自查
          </Link>{' '}
          或{' '}
          <Link href="/admin/books" className="underline">
            站点手册
          </Link>
          。
        </BookPara>
      </BookProse>
    </AdminBookChapter>
  )
}

function SecurityStandardsBookContent({ groups }) {
  return (
    <AdminPage hideTitle title="安全规范">
      <AdminBook title={BOOK.spine} slogan={BOOK.slogan} description={BOOK.subtitle} line={BOOK.line} groups={groups}>
        {groups.flatMap((group) =>
          group.items.map((item) => {
            if (item.id === PREFACE_ID) return <PrefaceChapter key={item.id} item={item} />
            const doc = BY_ID.get(item.id)
            if (!doc) return null
            return (
              <AdminBookChapter
                key={item.id}
                id={item.id}
                chapter={item.chapter}
                title={item.heading}
                description={`${doc.issuer} · ${doc.publishedAt} · ${doc.status}`}
                running={BOOK.slogan}
              >
                <DocumentChapter doc={doc} />
              </AdminBookChapter>
            )
          })
        )}
      </AdminBook>
    </AdminPage>
  )
}

export default function AdminSecurityStandardsPage() {
  const groups = outlineBook(
    [
      {
        id: 'preface',
        label: '序 · 资料口径',
        preface: true,
        items: [{ id: PREFACE_ID, title: PREFACE_TITLE }],
      },
      ...SECURITY_STANDARD_GROUPS.map((group) => ({
        id: group.id,
        label: group.label,
        items: SECURITY_STANDARDS.filter((doc) => doc.group === group.id).map((doc) => ({
          id: doc.id,
          title: doc.title,
        })),
      })),
    ]
  )

  return (
    <AdminPageGate
      label="安全规范"
      returnTo="/admin/books/security-standards"
      description="移动智能终端与业务安全规范、标准的摘要与原文入口，仅站长本人可见。"
    >
      <SecurityStandardsBookContent groups={groups} />
    </AdminPageGate>
  )
}
