'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { IconChartLine, IconLock, IconPlus, IconSearch, IconShare2 } from '@tabler/icons-react'

import { WORK_BRIEFING_TITLE, workBriefingReadableRecords } from '../../../../lib/admin/workBriefingCatalog'
import { BRIEFING_NAV, isBriefingCatalogTitle, placeBriefing } from '../../../../lib/admin/workBriefingNav'
import { attachLegacyShareContent } from '../../../../lib/content/legacyShareContent'
import { isPublicShareEnvelope, parseStoredShare } from '../../../../lib/content/shareDocument'
import { renderMarkdown } from '../../../../lib/research/markdown'
import { WORK_BRIEFING_A_LIST } from '../work-briefing/aList'
import { WORK_BRIEFING_DOCUMENTS } from '../work-briefing/documents'
import { WORK_BRIEFING_REPORT_HTML } from '../work-briefing/reportHtml'
import { AdminButton, AdminPage, EmptyState, StatusPill } from '../../components/ui'
import PrivateDocumentsConsole from '../private-data/documents/PrivateDocumentsConsole'
import ContractRenewalClient from './ContractRenewalClient'
import DocumentShareSheet from './DocumentShareSheet'

function chipClass(active) {
  return active
    ? 'border-[var(--admin-ink)] bg-[var(--admin-ink)] text-[var(--admin-surface)]'
    : 'border-[var(--admin-line)] bg-[var(--admin-surface)] text-[var(--admin-muted)] hover:border-[var(--admin-focus)] hover:text-[var(--admin-ink)]'
}

function groupTabClass(active) {
  return active
    ? 'border-[var(--admin-ink)] text-[var(--admin-ink)]'
    : 'border-transparent text-[var(--admin-muted)] hover:text-[var(--admin-ink)]'
}

function withPlace(item) {
  const place = isBriefingCatalogTitle(item.title) ? null : placeBriefing({ title: item.title, lane: item.lane, kind: item.kind })
  if (!place) return { ...item, groupId: '', group: '', sectionId: '', section: '' }
  return { ...item, ...place }
}

function placeText(item) {
  if (!item.group) return item.lane || ''
  if (item.group === item.section) return item.section
  return `${item.group} · ${item.section}`
}

function yearLabel(sortKey) {
  if (!sortKey || sortKey.startsWith('9999')) return '未标日期'
  if (sortKey.startsWith('2000')) return '更早'
  return sortKey.slice(0, 4)
}

function bodyText(item) {
  const body = item.body
  if (!body) return [item.title, item.period, item.lane, item.excerpt, item.search, item.noteText, item.bodyText, item.text].filter(Boolean).join('\n')
  if (body.type === 'prose') return [item.title, ...body.paragraphs].join('\n')
  if (body.type === 'slides') return [item.title, ...body.slides.flat()].join('\n')
  if (body.type === 'sheets') {
    return [item.title, ...body.sheets.flatMap((sheet) => [sheet.name, ...sheet.headers, ...sheet.rows.flat()])].join('\n')
  }
  return [item.title, item.excerpt].filter(Boolean).join('\n')
}

function dateSortKey(ms) {
  const date = new Date(Number(ms) || 0)
  if (!ms || Number.isNaN(date.getTime())) return '9999-12-31'
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function shareRecord(share) {
  if (!share?.slug) return null
  return { slug: share.slug, protected: !isPublicShareEnvelope(share.envelope) }
}

function indexShares(shares) {
  const bySource = new Map()
  const standalone = []
  for (const share of shares) {
    const parsed = parseStoredShare(share.content || '')
    const record = shareRecord(share)
    if (parsed.sourceType && parsed.sourceId && record) {
      const key = `${parsed.sourceType}:${parsed.sourceId}`
      if (!bySource.has(key)) bySource.set(key, { record, parsed })
    } else if (record) {
      standalone.push({ share, parsed, record })
    }
  }
  return { bySource, standalone }
}

function attachShare(item, bySource) {
  const sourceType = item.kind === 'memo' ? 'memo' : 'briefing'
  return {
    ...item,
    sourceType,
    sourceId: item.id,
    share: bySource.get(`${sourceType}:${item.id}`)?.record || null,
  }
}

function memoPlain(body) {
  if (!body?.sheets?.length) return ''
  return body.sheets.map((sheet) => {
    const rows = displayRows(sheet)
    return [sheet.name, ...(sheet.headers || []), ...rows.map((row) => row.join('\t'))].filter(Boolean).join('\n')
  }).join('\n\n')
}

function shareDraftFromItem(item, memoBody) {
  const base = {
    title: item.title,
    sourceType: item.sourceType || 'briefing',
    sourceId: item.sourceId || item.id,
    share: item.share || null,
    notice: '',
    text: '',
  }
  if (item.kind === 'pdf') return { ...base, text: item.noteText || '', sourceType: 'pdf', sourceId: item.pdfId }
  if (item.kind === 'note') return { ...base, text: item.bodyText || '', sourceType: 'note', sourceId: item.noteId }
  if (item.kind === 'shared') return { ...base, text: item.text || '' }
  if (item.kind === 'html') return { ...base, text: WORK_BRIEFING_REPORT_HTML[item.id] || item.excerpt || item.title }
  if (item.kind === 'table') {
    const columns = WORK_BRIEFING_A_LIST.columns
    const lines = [
      WORK_BRIEFING_A_LIST.title,
      columns.map((column) => column.label).join('\t'),
      ...WORK_BRIEFING_A_LIST.rows.map((row) => columns.map((column) => row[column.key] ?? '').join('\t')),
    ]
    return { ...base, text: lines.join('\n') }
  }
  if (item.kind === 'images') {
    return {
      ...base,
      text: [item.title, item.excerpt].filter(Boolean).join('\n\n'),
      notice: '页面图片仍在这里预览。分享出去的是标题和摘录。',
    }
  }
  if (item.kind === 'memo') {
    const loaded = memoBody?.sheets ? memoPlain(memoBody) : ''
    return {
      ...base,
      text: loaded || item.search || item.excerpt || item.title,
      sourceType: 'memo',
      sourceId: item.id,
      notice: loaded ? '' : '表格还没有读完，这次分享用的是摘录。',
    }
  }
  if (item.kind === 'prose') return { ...base, text: [item.title, ...item.body.paragraphs].join('\n\n') }
  if (item.kind === 'slides') {
    return { ...base, text: item.body.slides.map((lines, index) => `第 ${index + 1} 页\n${lines.join('\n')}`).join('\n\n') }
  }
  if (item.kind === 'sheets') {
    return {
      ...base,
      text: item.body.sheets.map((sheet) => [sheet.name, ...(sheet.headers || []), ...sheet.rows.map((row) => row.join('\t'))].join('\n')).join('\n\n'),
    }
  }
  return { ...base, text: [item.title, item.excerpt].filter(Boolean).join('\n\n') }
}

function buildLibrary(memos, pdfs, notes, shares) {
  const { bySource, standalone } = indexShares(shares)
  const noteById = new Map(notes.map((note) => [note.id, note]))
  const usedNotes = new Set()
  const reports = workBriefingReadableRecords().map((record) => attachShare(withPlace({
    id: record.id,
    title: record.title,
    period: record.period,
    sortKey: record.sortKey,
    format: record.format,
    lane: record.lane,
    excerpt: record.note || '',
    kind: record.kind,
  }), bySource))
  const documents = WORK_BRIEFING_DOCUMENTS
    .filter((document) => document.source !== '进度备忘')
    .map((document) => attachShare(withPlace({
      ...document,
      kind: document.body.type,
    }), bySource))
  const memoItems = memos.map((memo) => attachShare(withPlace({
    id: memo.id,
    title: memo.title,
    period: memo.period,
    sortKey: memo.sortKey,
    format: 'xlsx',
    lane: memo.category,
    excerpt: memo.excerpt,
    search: memo.search || '',
    kind: 'memo',
  }), bySource))
  const pdfItems = pdfs.map((file) => {
    const note = noteById.get(file.id)
    if (note) usedNotes.add(file.id)
    return withPlace({
      id: `pdf:${file.id}`,
      pdfId: file.id,
      title: file.title,
      period: 'PDF',
      sortKey: dateSortKey(file.createdAt),
      format: 'pdf',
      lane: '备忘',
      excerpt: note?.body ? String(note.body).slice(0, 120) : file.fileName,
      kind: 'pdf',
      previewUrl: file.previewUrl,
      noteText: note?.body || '',
      sourceType: 'pdf',
      sourceId: file.id,
      share: bySource.get(`pdf:${file.id}`)?.record || null,
    })
  })
  const noteItems = notes.filter((note) => !usedNotes.has(note.id)).map((note) => withPlace({
    id: `note:${note.id}`,
    noteId: note.id,
    title: note.title,
    period: '文字',
    sortKey: dateSortKey(note.updatedAt || note.createdAt),
    format: '文字',
    lane: '备忘',
    excerpt: String(note.body || '').slice(0, 120),
    kind: 'note',
    bodyText: note.body || '',
    sourceType: 'note',
    sourceId: note.id,
    share: bySource.get(`note:${note.id}`)?.record || null,
  }))
  const shareItems = standalone.map(({ share, parsed, record }) => {
    const text = parsed.text || share.legacyContent || ''
    return withPlace({
      id: `share:${share.slug}`,
      title: share.title || '未命名',
      period: '文字',
      sortKey: dateSortKey(share.created_at),
      format: '文字',
      lane: '备忘',
      excerpt: text.slice(0, 120),
      kind: 'shared',
      text,
      legacyContentStatus: share.legacyContentStatus || '',
      sourceType: parsed.sourceType,
      sourceId: parsed.sourceId,
      share: record,
    })
  })
  return [...reports, ...documents, ...memoItems, ...pdfItems, ...noteItems, ...shareItems].filter((item) => item.groupId).sort((left, right) => {
    const byTime = left.sortKey.localeCompare(right.sortKey)
    if (byTime !== 0) return byTime
    return left.title.localeCompare(right.title, 'zh')
  })
}

function WritingBody({ text, empty }) {
  const source = String(text || '')
  if (!source.trim()) {
    return <p className="max-w-3xl text-[15px] leading-8 text-[#6a6c63]">{empty}</p>
  }
  return (
    <div
      className="prose prose-sm max-w-3xl dark:prose-invert prose-headings:font-serif prose-headings:text-[#15140f] dark:prose-headings:text-gray-100 prose-p:leading-8 prose-li:leading-8 prose-table:text-[13px] [&_.table-scroll]:overflow-x-auto"
      dangerouslySetInnerHTML={{ __html: renderMarkdown(source, { breaks: true }) }}
    />
  )
}

function Reader({ item, body, onBack, onRehearse, onShare }) {
  const [sheetIndex, setSheetIndex] = useState(0)
  const [tableQuery, setTableQuery] = useState('')
  const openHtml = item.kind === 'html' ? WORK_BRIEFING_REPORT_HTML[item.id] : ''
  const rows = useMemo(() => {
    if (item.kind !== 'table') return []
    const needle = tableQuery.trim().toLowerCase()
    if (!needle) return WORK_BRIEFING_A_LIST.rows
    return WORK_BRIEFING_A_LIST.rows.filter((row) =>
      [row.name, row.employeeId, row.grade, row.department].some((value) => String(value).toLowerCase().includes(needle)),
    )
  }, [item.kind, tableQuery])

  return (
    <article className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-start justify-between gap-3 border-b border-[#e6e7df] px-4 py-3 dark:border-[#1b2430] sm:px-6">
        <div className="min-w-0">
          <button type="button" onClick={onBack} className="mb-2 rounded-full border px-3 py-1 text-[12px]">
            关闭
          </button>
          <p className="mb-1 font-mono text-[11px] tracking-wide text-[#8b8d82]">
            {[item.period, item.format, placeText(item)].filter(Boolean).join(' · ')}
          </p>
          <h2 id="briefing-reader-title" className="mb-0 font-serif text-[1.45rem] font-semibold tracking-[-0.02em] text-[#15140f] dark:text-gray-100">{item.title}</h2>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {item.share ? <span className="text-[12px] text-[#8b8d82]">已分享</span> : null}
          <button type="button" onClick={onShare} className={`rounded-full border px-3 py-1.5 text-[12px] ${chipClass(false)}`}>
            分享
          </button>
          {item.kind === 'memo' ? (
            <a href={`/api/admin/work-briefing/memos/${item.id}/file`} className={`rounded-full border px-3 py-1.5 text-[12px] ${chipClass(false)}`}>
              下载原件
            </a>
          ) : null}
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-4 py-5 sm:px-6">
        {item.kind === 'rehearsal' ? (
          <div className="max-w-xl">
            <p className="text-[14px] leading-7 text-[#3d3f38] dark:text-gray-300">{item.excerpt}</p>
            <button type="button" onClick={onRehearse} className={`mt-4 rounded-full border px-4 py-2 text-[13px] ${chipClass(true)}`}>
              进入对稿
            </button>
          </div>
        ) : null}
        {openHtml ? (
          <iframe title={item.title} sandbox="" srcDoc={openHtml} className="h-[min(72vh,100%)] min-h-[24rem] w-full rounded-lg bg-white" />
        ) : null}
        {item.kind === 'table' ? (
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <input
                value={tableQuery}
                onChange={(event) => setTableQuery(event.target.value)}
                placeholder="搜姓名、工号或部门"
                className="h-9 w-full max-w-xs rounded-lg border border-[#d4d6cc] bg-transparent px-3 text-[13px] outline-none dark:border-[#2d3744]"
              />
              <span className="shrink-0 text-[12px] text-[#6a6c63]">{rows.length} 人</span>
            </div>
            <div className="overflow-auto">
              <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
                <thead className="sticky top-0 bg-[#f6f6f1] dark:bg-[#151c26]">
                  <tr>
                    {WORK_BRIEFING_A_LIST.columns.map((column) => (
                      <th key={column.key} className="border-b border-[#e6e7df] px-3 py-2 font-medium text-[#5c5e55] dark:border-[#1b2430] dark:text-gray-300">{column.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`${row.employeeId}-${row.index}`}>
                      {WORK_BRIEFING_A_LIST.columns.map((column) => (
                        <td key={column.key} className="border-b border-[#eef0e8] px-3 py-2 text-[#15140f] dark:border-[#1b2430] dark:text-gray-100">{row[column.key]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
        {item.kind === 'memo' && !body ? (
          <p className="text-[14px] text-[#6a6c63]">正在读取表格。</p>
        ) : null}
        {item.kind === 'memo' && body?.note ? (
          <p className="mb-3 text-[13px] text-[#6a6c63]">{body.note}</p>
        ) : null}
        {item.kind === 'memo' && body?.sheets ? (
          <MemoSheets item={item} body={body} />
        ) : null}
        {item.kind === 'prose' ? (
          <div className="max-w-3xl space-y-3">
            {item.body.paragraphs.map((paragraph, index) => (
              <p key={`${item.id}-${index}`} className="mb-0 text-[15px] leading-8 text-[#2a2c26] dark:text-gray-200">{paragraph}</p>
            ))}
          </div>
        ) : null}
        {item.kind === 'slides' ? (
          <div className="max-w-3xl space-y-4">
            {item.body.total > item.body.slides.length ? (
              <p className="mb-0 text-[12px] text-[#6a6c63]">共 {item.body.total} 页，这里显示前 {item.body.slides.length} 页的文字。</p>
            ) : null}
            {item.body.slides.map((lines, index) => (
              <section key={`${item.id}-slide-${index}`} className="rounded-xl border border-[#e6e7df] bg-[#fafaf7] px-4 py-3 dark:border-[#1b2430] dark:bg-[#121820]">
                <p className="mb-2 font-mono text-[11px] text-[#8b8d82]">第 {index + 1} 页</p>
                {lines.map((line, lineIndex) => (
                  <p key={`${item.id}-${index}-${lineIndex}`} className="mb-1 text-[14px] leading-7 text-[#2a2c26] dark:text-gray-200">{line}</p>
                ))}
              </section>
            ))}
          </div>
        ) : null}
        {item.kind === 'sheets' ? (
          <div>
            <div className="mb-3 flex flex-wrap gap-2">
              {item.body.sheets.map((sheet, index) => (
                <button key={sheet.name} type="button" onClick={() => setSheetIndex(index)} className={`rounded-full border px-3 py-1 text-[12px] ${chipClass(index === sheetIndex)}`}>
                  {sheet.name}
                </button>
              ))}
            </div>
            {item.body.sheets[sheetIndex] ? (
              <SheetTable sheet={item.body.sheets[sheetIndex]} />
            ) : null}
          </div>
        ) : null}
        {item.kind === 'pdf' ? (
          <div>
            {item.noteText ? <p className="mb-4 max-w-3xl whitespace-pre-wrap text-[15px] leading-8 text-[#2a2c26] dark:text-gray-200">{item.noteText}</p> : null}
            <iframe title={item.title} src={item.previewUrl} className="h-[min(72vh,100%)] min-h-[24rem] w-full rounded-lg bg-white" referrerPolicy="no-referrer" />
          </div>
        ) : null}
        {item.kind === 'note' || item.kind === 'shared' ? (
          <WritingBody
            text={item.kind === 'note' ? item.bodyText : item.text}
            empty={item.legacyContentStatus === 'decrypt-failed' ? '正文还在旧分享的密码信封里，这次没有解开。' : '这份材料没有正文。'}
          />
        ) : null}
        {item.kind === 'images' ? (
          <div className="space-y-4">
            {item.body.pages.map((page, index) => (
              <PageImage key={`${item.id}-page-${index}`} src={page} alt={`${item.title} 第 ${index + 1} 页`} />
            ))}
          </div>
        ) : null}
      </div>
    </article>
  )
}

function MemoSheets({ item, body }) {
  const [sheetIndex, setSheetIndex] = useState(0)
  const sheet = body.sheets[sheetIndex]
  return (
    <div>
      {body.sheets.length > 1 ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {body.sheets.map((entry, index) => (
            <button key={`${entry.name}-${index}`} type="button" onClick={() => setSheetIndex(index)} className={`rounded-full border px-3 py-1 text-[12px] ${chipClass(index === sheetIndex)}`}>
              {entry.name}
            </button>
          ))}
        </div>
      ) : null}
      {sheet ? <SheetTable sheet={sheet} /> : null}
      {body.images?.length ? (
        <div className="mt-4 space-y-4">
          {body.images.map((page, index) => (
            <PageImage key={`${item.id}-memo-${index}`} src={page} alt={`${item.title} 第 ${index + 1} 页`} />
          ))}
        </div>
      ) : null}
    </div>
  )
}

const PAGE_IMAGE_SCALES = Object.freeze([1, 1.5, 2, 3])

function PageImage({ src, alt }) {
  const frameRef = useRef(null)
  const [scale, setScale] = useState(1)
  const [fullscreen, setFullscreen] = useState(false)
  const scaleIndex = Math.max(0, PAGE_IMAGE_SCALES.indexOf(scale))

  useEffect(() => {
    function sync() {
      setFullscreen(document.fullscreenElement === frameRef.current)
    }
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  async function toggleFullscreen() {
    const node = frameRef.current
    if (!node?.requestFullscreen) return
    try {
      if (document.fullscreenElement === node) await document.exitFullscreen()
      else await node.requestFullscreen()
    } catch {
      setFullscreen(false)
    }
  }

  return (
    <figure
      ref={frameRef}
      className={fullscreen ? 'flex h-screen w-screen flex-col overflow-hidden bg-[#f6f6f1] p-3 dark:bg-[#0f141c]' : 'bg-[#f6f6f1] dark:bg-transparent'}
    >
      <figcaption className="mb-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={scaleIndex === 0}
          onClick={() => setScale(PAGE_IMAGE_SCALES[scaleIndex - 1])}
          className={`rounded-full border px-3 py-1 text-[12px] disabled:opacity-40 ${chipClass(false)}`}
        >
          缩小
        </button>
        <button
          type="button"
          disabled={scaleIndex === PAGE_IMAGE_SCALES.length - 1}
          onClick={() => setScale(PAGE_IMAGE_SCALES[scaleIndex + 1])}
          className={`rounded-full border px-3 py-1 text-[12px] disabled:opacity-40 ${chipClass(false)}`}
        >
          放大
        </button>
        <span className="font-mono text-[11px] text-[#8b8d82]">{Math.round(PAGE_IMAGE_SCALES[scaleIndex] * 100)}%</span>
        <button type="button" onClick={toggleFullscreen} className={`rounded-full border px-3 py-1 text-[12px] ${chipClass(fullscreen)}`}>
          {fullscreen ? '退出全屏' : '全屏'}
        </button>
      </figcaption>
      <div className={fullscreen ? 'min-h-0 flex-1 overflow-auto' : ''}>
        <img
          src={src}
          alt={alt}
          draggable={false}
          style={{ width: `${PAGE_IMAGE_SCALES[scaleIndex] * 100}%`, maxWidth: 'none', height: 'auto' }}
          className="rounded-lg border border-[#e6e7df] bg-white dark:border-[#1b2430]"
        />
      </div>
    </figure>
  )
}

function displayRows(sheet) {
  if (sheet.headers?.[0] !== '分类') return sheet.rows
  const filled = []
  let previous = ['', '']
  for (const row of sheet.rows) {
    const next = row.map((cell, index) => {
      if (cell) return cell
      if (index === 0) return previous[0]
      if (index === 1 && !row[0]) return previous[1]
      return cell
    })
    previous = [next[0] || '', next[1] || '']
    filled.push(next)
  }
  return filled
}

function SheetTable({ sheet }) {
  const rows = displayRows(sheet)
  return (
    <div className="overflow-auto">
      {sheet.title ? <p className="mb-2 line-clamp-3 text-[13px] leading-6 text-[#5c5e55] dark:text-gray-300">{sheet.title}</p> : null}
      {sheet.headers?.length === 1 && sheet.totalRows > sheet.rows.length + 5 ? (
        <p className="mb-2 text-[12px] leading-5 text-[#8b8d82]">这版预览只留下了第一列。重新解析后会显示后面的列，分类以上面的导航为准。</p>
      ) : null}
      {sheet.totalRows > sheet.rows.length ? (
        <p className="mb-2 text-[12px] text-[#6a6c63]">显示前 {sheet.rows.length} 行，共 {sheet.totalRows} 行。</p>
      ) : null}
      <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
        <thead className="sticky top-0 bg-[#f6f6f1] dark:bg-[#151c26]">
          <tr>
            {sheet.headers.map((header, index) => (
              <th key={`${header}-${index}`} className="border-b border-[#e6e7df] px-3 py-2 font-medium text-[#5c5e55] dark:border-[#1b2430] dark:text-gray-300">{header || ' '}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={`row-${rowIndex}`}>
              {row.map((cell, cellIndex) => (
                <td key={`cell-${rowIndex}-${cellIndex}`} className="border-b border-[#eef0e8] px-3 py-2 text-[#15140f] dark:border-[#1b2430] dark:text-gray-100">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function WorkBriefingHub() {
  const [memos, setMemos] = useState([])
  const [pdfs, setPdfs] = useState([])
  const [notes, setNotes] = useState([])
  const [shares, setShares] = useState([])
  const [refreshKey, setRefreshKey] = useState(0)
  const [composerOpen, setComposerOpen] = useState(false)
  const [shareTarget, setShareTarget] = useState(null)
  const [memoNote, setMemoNote] = useState('')
  const [memoBody, setMemoBody] = useState(undefined)
  const library = useMemo(() => buildLibrary(memos, pdfs, notes, shares), [memos, notes, pdfs, shares])
  const searchIndex = useMemo(() => new Map(library.map((item) => [item.id, bodyText(item).toLowerCase()])), [library])
  const [section, setSection] = useState('library')
  const [openId, setOpenId] = useState('')
  const [query, setQuery] = useState('')
  const [year, setYear] = useState('all')
  const [groupId, setGroupId] = useState('all')
  const [sectionId, setSectionId] = useState('all')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const panel = params.get('panel') || params.get('view')
    if (panel === 'shares' || panel === 'documents') setComposerOpen(true)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    function load(url, apply) {
      fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .then((data) => apply(Array.isArray(data.items) ? data.items : []))
        .catch((error) => {
          if (error.name !== 'AbortError') apply([])
        })
    }
    load('/api/admin/private-documents', setPdfs)
    load('/api/admin/private-documents/notes', setNotes)
    fetch('/api/admin/share', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then(async (data) => {
        const items = Array.isArray(data.items) ? data.items : []
        const resolved = await Promise.all(items.map((item) => attachLegacyShareContent(item)))
        if (!controller.signal.aborted) setShares(resolved)
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setShares([])
      })
    return () => controller.abort()
  }, [refreshKey])

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/admin/work-briefing/memos', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data) => setMemos(Array.isArray(data.items) ? data.items : []))
      .catch((error) => {
        if (error.name !== 'AbortError') setMemoNote('私有表格暂时没有同步')
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const item = library.find((entry) => entry.id === openId)
    if (!item || item.kind !== 'memo') {
      setMemoBody(undefined)
      return undefined
    }
    const controller = new AbortController()
    setMemoBody(null)
    fetch(`/api/admin/work-briefing/memos/${item.id}`, { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((data) => setMemoBody(data))
      .catch((error) => {
        if (error.name !== 'AbortError') setMemoBody({ type: 'sheets', sheets: [], note: '这份表格没有读出来。' })
      })
    return () => controller.abort()
  }, [library, openId])

  useEffect(() => {
    if (!openId) return undefined
    function onKey(event) {
      if (event.key === 'Escape' && !document.fullscreenElement) setOpenId('')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openId])

  const activeGroup = BRIEFING_NAV.find((group) => group.id === groupId) || null

  const years = useMemo(() => {
    const labels = []
    for (const item of library) {
      if (groupId !== 'all' && item.groupId !== groupId) continue
      if (sectionId !== 'all' && item.sectionId !== sectionId) continue
      const label = yearLabel(item.sortKey)
      if (!labels.includes(label)) labels.push(label)
    }
    return labels
  }, [groupId, library, sectionId])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return library.filter((item) => {
      if (groupId !== 'all' && item.groupId !== groupId) return false
      if (sectionId !== 'all' && item.sectionId !== sectionId) return false
      if (year !== 'all' && yearLabel(item.sortKey) !== year) return false
      if (!needle) return true
      return searchIndex.get(item.id).includes(needle)
    })
  }, [groupId, library, query, searchIndex, sectionId, year])

  const yearGroups = useMemo(() => {
    const next = []
    for (const item of visible) {
      const label = yearLabel(item.sortKey)
      const last = next.at(-1)
      if (!last || last.label !== label) next.push({ label, items: [item] })
      else last.items.push(item)
    }
    return next
  }, [visible])

  function chooseGroup(nextGroupId) {
    setGroupId(nextGroupId)
    setSectionId('all')
    setYear('all')
  }

  const openItem = library.find((item) => item.id === openId) || null

  if (section === 'rehearsal') {
    return (
      <div>
        <div className="border-b border-[var(--admin-line-soft)] px-4 py-3 sm:px-5 md:px-6">
          <AdminButton size="sm" onClick={() => setSection('library')}>返回材料目录</AdminButton>
        </div>
        <ContractRenewalClient />
      </div>
    )
  }

  const filtersActive = Boolean(query.trim()) || groupId !== 'all' || year !== 'all'
  const chip = 'inline-flex h-7 items-center rounded-full border px-2.5 text-[12px] transition'

  return (
    <AdminPage
      title={WORK_BRIEFING_TITLE}
      description="材料点开后在弹窗里阅读。每份材料都可以分享，分享时可以留密码，也可以不设。进度备忘的原件只在站长登录后从私有存储读取。"
      actions={(
        <>
          <StatusPill tone="neutral" icon={false}><IconLock size={13} aria-hidden="true" />仅站长可见</StatusPill>
          <AdminButton href="/admin/contract-renewal/payroll" size="sm" variant="ghost"><IconChartLine size={15} aria-hidden="true" />薪资走势</AdminButton>
          <AdminButton size="sm" variant={composerOpen ? 'primary' : 'default'} onClick={() => setComposerOpen((open) => !open)} aria-expanded={composerOpen}>
            <IconPlus size={15} aria-hidden="true" />添加文档
          </AdminButton>
        </>
      )}
    >
      {composerOpen ? (
        <div className="admin-section mb-5 rounded-xl border p-4">
          <PrivateDocumentsConsole onCreated={() => setRefreshKey((value) => value + 1)} />
        </div>
      ) : null}

      <div className="space-y-3">
        <label className="relative block">
          <span className="sr-only">搜索材料</span>
          <IconSearch size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--admin-muted)]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索标题或正文"
            className="h-10 w-full rounded-lg border pl-9 pr-3 text-[13px] outline-none sm:max-w-md"
          />
        </label>
        {memoNote ? <p className="mb-0 text-[12px] text-[var(--admin-muted)]">{memoNote}</p> : null}

        <div className="-mx-1 flex gap-x-1 overflow-x-auto border-b border-[var(--admin-line-soft)] px-1" role="tablist" aria-label="材料分类">
          {[{ id: 'all', label: '全部', count: library.length }, ...BRIEFING_NAV.map((group) => ({ id: group.id, label: group.label, count: library.filter((item) => item.groupId === group.id).length }))]
            .filter((tab) => tab.count)
            .map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={groupId === tab.id}
                onClick={() => chooseGroup(tab.id)}
                className={`-mb-px flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-[13px] transition ${groupTabClass(groupId === tab.id)} ${groupId === tab.id ? 'font-medium' : ''}`}
              >
                {tab.label}
                <span className="font-mono text-[11px] tabular-nums text-[var(--admin-muted)]">{tab.count}</span>
              </button>
            ))}
        </div>

        {activeGroup ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-10 shrink-0 text-[12px] text-[var(--admin-muted)]">小节</span>
            <button type="button" onClick={() => setSectionId('all')} className={`${chip} ${chipClass(sectionId === 'all')}`}>
              全部
            </button>
            {activeGroup.sections.map((entry) => {
              const count = library.filter((item) => item.sectionId === entry.id).length
              if (!count) return null
              return (
                <button key={entry.id} type="button" onClick={() => setSectionId(entry.id)} className={`${chip} gap-1 ${chipClass(sectionId === entry.id)}`}>
                  {entry.label}<span className="font-mono text-[11px] tabular-nums opacity-70">{count}</span>
                </button>
              )
            })}
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 w-10 shrink-0 text-[12px] text-[var(--admin-muted)]">年份</span>
          <button type="button" onClick={() => setYear('all')} className={`${chip} ${chipClass(year === 'all')}`}>
            全部
          </button>
          {years.map((label) => (
            <button key={label} type="button" onClick={() => setYear(label)} className={`${chip} font-mono tabular-nums ${chipClass(year === label)}`}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <p className="mb-0 mt-5 text-[12px] text-[var(--admin-muted)]" aria-live="polite">
        共 <span className="font-mono tabular-nums">{visible.length}</span> 份材料
      </p>

      {yearGroups.length === 0 ? (
        <div className="admin-section mt-3 rounded-xl border">
          <EmptyState
            title="没有匹配的材料"
            description={filtersActive ? '换个关键词，或清除分类与年份筛选。' : '还没有可阅读的材料，可以先添加文档。'}
            action={filtersActive ? <AdminButton size="sm" onClick={() => { setQuery(''); chooseGroup('all') }}>清除筛选</AdminButton> : null}
          />
        </div>
      ) : yearGroups.map((group) => (
        <section key={group.label} className="mt-6 first-of-type:mt-3" aria-label={group.label}>
          {/* 年份条钉在 AdminTopbar（h-14）下方，长列表滚动时仍知道所在年份。 */}
          <div className="sticky top-14 z-10 mb-3 border-b border-[var(--admin-line-soft)] bg-[var(--admin-canvas)] py-2">
            <h2 className="mb-0 flex items-baseline gap-2 text-[13px] font-semibold text-[var(--admin-ink)]">
              <span className="font-mono tabular-nums">{group.label}</span>
              <span className="font-mono text-[11px] font-normal tabular-nums text-[var(--admin-muted)]">{group.items.length}</span>
            </h2>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {group.items.map((item) => {
              const active = item.id === openId
              const meta = [item.period, item.format].filter(Boolean).join(' · ')
              const place = placeText(item)
              const excerpt = item.excerpt && item.excerpt.trim() !== item.title.trim() ? item.excerpt : ''
              return (
                <li key={item.id} className={`admin-section group flex flex-col rounded-xl border transition hover:border-[var(--admin-focus)] ${active ? 'ring-2 ring-[var(--admin-focus)]' : ''}`}>
                  <button type="button" onClick={() => setOpenId(item.id)} className="block flex-1 rounded-t-xl px-4 pb-2 pt-3.5 text-left">
                    {meta ? <span className="block font-mono text-[11px] tracking-wide text-[var(--admin-muted)]">{meta}</span> : null}
                    <span className="mt-1 line-clamp-2 block text-[14px] font-medium leading-6 text-[var(--admin-ink)]">{item.title}</span>
                    {excerpt ? (
                      <span className="mt-1 line-clamp-2 block text-[12.5px] leading-5 text-[var(--admin-muted)]">{excerpt}</span>
                    ) : null}
                  </button>
                  <div className="flex items-center justify-between gap-2 border-t border-[var(--admin-line-soft)] px-4 py-2">
                    <span className="min-w-0 truncate text-[12px] text-[var(--admin-muted)]">{place}</span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {item.share ? <StatusPill tone="success" size="sm" icon={false}>{item.share.protected ? '已分享 · 有密码' : '已分享'}</StatusPill> : null}
                      <AdminButton
                        size="sm"
                        variant="ghost"
                        className="!h-7 !px-2 text-[12px]"
                        aria-label={`分享 ${item.title}`}
                        onClick={() => setShareTarget(shareDraftFromItem(item, item.kind === 'memo' && item.id === openId ? memoBody : null))}
                      >
                        <IconShare2 size={14} aria-hidden="true" />分享
                      </AdminButton>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
      {openItem ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center sm:p-6"
          role="presentation"
          onClick={() => setOpenId('')}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="briefing-reader-title"
            className="flex h-[min(92dvh,960px)] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-[#0f141c]"
            onClick={(event) => event.stopPropagation()}
          >
            <Reader
              key={openItem.id}
              item={openItem}
              body={openItem.kind === 'memo' ? memoBody : undefined}
              onBack={() => setOpenId('')}
              onRehearse={() => setSection('rehearsal')}
              onShare={() => setShareTarget(shareDraftFromItem(openItem, openItem.kind === 'memo' ? memoBody : null))}
            />
          </div>
        </div>
      ) : null}
      <DocumentShareSheet
        draft={shareTarget}
        onClose={() => setShareTarget(null)}
        onChanged={() => setRefreshKey((value) => value + 1)}
      />
    </AdminPage>
  )
}
