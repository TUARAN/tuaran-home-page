'use client'

import { useEffect, useState } from 'react'
import { IconDeviceFloppy, IconX } from '@tabler/icons-react'

import { AdminButton } from '../../components/ui'

const FIELD_CLASS =
  'mt-1 w-full rounded-lg border border-[#d5d8cc] bg-white px-3 py-2 text-[13px] text-[#22241d] outline-none focus:border-[#7f8c73] dark:border-[#2d3744] dark:bg-[#0f141d] dark:text-gray-100'

function splitList(value) {
  return String(value || '')
    .split(/[,，、\n]+/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function toForm(record) {
  return {
    scope: record?.scope || 'mine',
    code: record?.code || '',
    title: record?.title || '',
    level: record?.level || '',
    status: record?.status || '',
    department: record?.department || '',
    applyType: record?.applyType || '',
    proposedAt: record?.proposedAt || '',
    reviewedAt: record?.reviewedAt || '',
    grantedAt: record?.grantedAt || '',
    inventorsText: (record?.inventors || []).join('，'),
    ownerRole: record?.ownerRole || '',
    source: record?.source || '',
    sourcePath: record?.sourcePath || '',
    sourceUrl: record?.sourceUrl || '',
    notes: record?.notes || '',
    tagsText: (record?.tags || []).join('，'),
  }
}

export default function PatentEditor({ record, onClose, onSaved }) {
  const [form, setForm] = useState(() => toForm(record))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const isNew = !record?.id

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, saving])

  function update(key, value) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    if (saving) return
    if (!form.title.trim()) {
      setError('请填写专利名称。')
      return
    }
    setSaving(true)
    setError('')
    const payload = {
      ...(record?.id ? { id: record.id } : {}),
      scope: form.scope,
      code: form.code.trim(),
      title: form.title.trim(),
      level: form.level.trim(),
      status: form.status.trim(),
      department: form.department.trim(),
      applyType: form.applyType.trim(),
      proposedAt: form.proposedAt.trim(),
      reviewedAt: form.reviewedAt.trim(),
      grantedAt: form.grantedAt.trim(),
      inventors: splitList(form.inventorsText),
      ownerRole: form.scope === 'reference' ? '' : form.ownerRole,
      source: form.source.trim(),
      sourcePath: form.sourcePath.trim(),
      sourceUrl: form.sourceUrl.trim(),
      notes: form.notes.trim(),
      tags: splitList(form.tagsText),
    }
    try {
      const response = await fetch('/api/admin/patents', {
        method: isNew ? 'POST' : 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await response.json().catch(() => null)
      if (!response.ok || !data?.ok || !data.item) {
        throw new Error(data?.error || `HTTP ${response.status}`)
      }
      onSaved?.(data.item)
    } catch (caught) {
      setError(`保存失败：${caught instanceof Error ? caught.message : '请求失败'}`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="patent-editor-title">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="关闭编辑窗口" onClick={() => !saving && onClose()} />
      <form onSubmit={submit} className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-[#d5d8cc] bg-[#f8f8f3] shadow-2xl dark:border-[#2d3744] dark:bg-[#10161f] sm:rounded-2xl">
        <header className="flex items-start justify-between gap-3 border-b border-[#e0e2d9] px-5 py-4 dark:border-[#26313e]">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#8b8d82]">{isNew ? '新增记录' : '编辑记录'}</p>
            <h2 id="patent-editor-title" className="mt-1 font-serif text-xl font-semibold text-[#15140f] dark:text-gray-100">{isNew ? '记一件专利' : record.title}</h2>
          </div>
          <button type="button" onClick={() => !saving && onClose()} className="rounded-lg p-1.5 text-[#6f7167] hover:bg-[#e9eae3] dark:text-gray-400 dark:hover:bg-[#1b2430]" aria-label="关闭">
            <IconX size={18} />
          </button>
        </header>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">{error}</p> : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              归属
              <select value={form.scope} onChange={(event) => update('scope', event.target.value)} className={FIELD_CLASS}>
                <option value="mine">我的专利</option>
                <option value="reference">参考专利库</option>
              </select>
            </label>
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              提案编号
              <input value={form.code} onChange={(event) => update('code', event.target.value)} placeholder="HLW2409079" className={FIELD_CLASS} />
            </label>
          </div>

          <label className="block text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
            专利名称
            <textarea value={form.title} onChange={(event) => update('title', event.target.value)} rows={2} placeholder="一种……的方法、设备及系统" className={FIELD_CLASS} />
          </label>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              分级 / 标签
              <input value={form.level} onChange={(event) => update('level', event.target.value)} placeholder="优质专利（A）" className={FIELD_CLASS} />
            </label>
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              当前状态
              <input value={form.status} onChange={(event) => update('status', event.target.value)} placeholder="通过评审 / 撰写中" className={FIELD_CLASS} />
            </label>
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              申请类型
              <input value={form.applyType} onChange={(event) => update('applyType', event.target.value)} placeholder="发明" className={FIELD_CLASS} />
            </label>
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              本人角色
              <select value={form.ownerRole} disabled={form.scope === 'reference'} onChange={(event) => update('ownerRole', event.target.value)} className={`${FIELD_CLASS} disabled:opacity-50`}>
                <option value="">不标注</option>
                <option value="first-inventor">第一发明人</option>
                <option value="co-inventor">参与发明</option>
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              提案日
              <input value={form.proposedAt} onChange={(event) => update('proposedAt', event.target.value)} placeholder="2024-09-25" className={FIELD_CLASS} />
            </label>
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              评审完成日
              <input value={form.reviewedAt} onChange={(event) => update('reviewedAt', event.target.value)} placeholder="2024-10-07" className={FIELD_CLASS} />
            </label>
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              授权公告日
              <input value={form.grantedAt} onChange={(event) => update('grantedAt', event.target.value)} placeholder="2024-11-08" className={FIELD_CLASS} />
            </label>
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              部门
              <input value={form.department} onChange={(event) => update('department', event.target.value)} placeholder="融合通信事业部" className={FIELD_CLASS} />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              发明人（逗号分隔）
              <textarea value={form.inventorsText} onChange={(event) => update('inventorsText', event.target.value)} rows={2} placeholder="涂阿燃，刘耀辉" className={FIELD_CLASS} />
            </label>
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              标签（逗号分隔）
              <textarea value={form.tagsText} onChange={(event) => update('tagsText', event.target.value)} rows={2} placeholder="优质专利（A），通过评审" className={FIELD_CLASS} />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              来源说明
              <input value={form.source} onChange={(event) => update('source', event.target.value)} placeholder="NAS / 技术交底书" className={FIELD_CLASS} />
            </label>
            <label className="text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
              来源路径或说明
              <input value={form.sourcePath} onChange={(event) => update('sourcePath', event.target.value)} placeholder="NAS 归档路径" className={FIELD_CLASS} />
            </label>
          </div>

          <label className="block text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
            私有文件或链接
            <input value={form.sourceUrl} onChange={(event) => update('sourceUrl', event.target.value)} placeholder="/api/admin/private-documents/…" className={FIELD_CLASS} />
            <span className="mt-1 block text-[11px] leading-5 text-[#8b8d82]">只接受站内 / 路径或 http(s) 链接；交底书 PDF 可放进站内私密文档后填预览路径。</span>
          </label>

          <label className="block text-[12px] font-medium text-[#5f6158] dark:text-gray-400">
            备注与迭代线索
            <textarea value={form.notes} onChange={(event) => update('notes', event.target.value)} rows={4} placeholder="记录技术要点、待补证据、下一步改写方向。" className={FIELD_CLASS} />
          </label>
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-[#e0e2d9] px-5 py-3 dark:border-[#26313e]">
          <AdminButton type="button" onClick={() => !saving && onClose()} disabled={saving}>取消</AdminButton>
          <AdminButton type="submit" variant="primary" disabled={saving}>
            <IconDeviceFloppy size={16} />
            {saving ? '保存中…' : '保存记录'}
          </AdminButton>
        </footer>
      </form>
    </div>
  )
}
