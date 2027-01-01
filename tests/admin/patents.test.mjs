import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { isPatentPlan, readPatentPlan } from '../../lib/patents/patentPlan.js'

import { ADMIN_CONSOLE_ITEMS, isActiveAdminPath, resolveAdminTrail } from '../../lib/admin/adminRoutes.js'
import {
  normalizeList,
  normalizePatentInput,
  patentRecordToDbParams,
  rowToPatentRecord,
} from '../../lib/patents/patentRecords.js'

const pageSource = await readFile(new URL('../../app/(admin)/admin/patents/page.jsx', import.meta.url), 'utf8')
const workspaceSource = await readFile(new URL('../../app/(admin)/admin/patents/PatentWorkspace.jsx', import.meta.url), 'utf8')
const editorSource = await readFile(new URL('../../app/(admin)/admin/patents/PatentEditor.jsx', import.meta.url), 'utf8')
const apiSource = await readFile(new URL('../../app/api/admin/patents/route.js', import.meta.url), 'utf8')
const migrationSource = await readFile(new URL('../../migrations/0163_patent_records.sql', import.meta.url), 'utf8')

test('patent management sits under personal workspace', () => {
  const personal = ADMIN_CONSOLE_ITEMS.find((item) => item.href === '/admin/personal')
  assert.ok(personal)
  const section = personal.sections.find((entry) => entry.id === 'work')
  assert.equal(section?.label, '工作资料')
  assert.deepEqual(section.items.filter(item => item.href === '/admin/patents').map((item) => [item.href, item.label, item.icon]), [
    ['/admin/patents', '专利管理', 'patent'],
  ])
  assert.equal(isActiveAdminPath('/admin/patents', '/admin/personal', personal.activePaths), true)
  assert.deepEqual(resolveAdminTrail('/admin/patents').map((item) => item.label), ['个人空间', '专利管理'])
})

test('patent page is gated and only uses the owner-only API', () => {
  assert.match(pageSource, /AdminPageGate/)
  assert.match(pageSource, /<PatentWorkspace \/>/)
  assert.match(workspaceSource, /fetch\('\/api\/admin\/patents'/)
  assert.match(workspaceSource, /method: 'DELETE'/)
  assert.match(editorSource, /method: 'PATCH'/)
  assert.doesNotMatch(editorSource + workspaceSource, /openNew|新增记录|记一件专利|method: 'POST'/)
  assert.match(workspaceSource, /<PatentTable rows=\{plans\} planning/)
  assert.match(workspaceSource, /<details>/)
  assert.doesNotMatch(workspaceSource, /localStorage/)
})

test('patent API guards every method and stores private records in D1', () => {
  assert.match(apiSource, /export const runtime = 'edge'/)
  for (const method of ['GET', 'POST', 'PATCH', 'DELETE']) {
    assert.match(apiSource, new RegExp(`export async function ${method}\\(`))
  }
  assert.equal((apiSource.match(/getOwnerOrReject\(req\)/g) || []).length, 4)
  assert.match(apiSource, /FROM patent_records/)
  assert.match(apiSource, /INSERT INTO patent_records/)
  assert.match(apiSource, /UPDATE patent_records/)
  assert.match(apiSource, /DELETE FROM patent_records/)
  assert.match(apiSource, /Cache-Control': 'private, no-store/)
})

test('patent migration defines the private ledger table and ordering indexes', () => {
  assert.match(migrationSource, /CREATE TABLE IF NOT EXISTS patent_records/)
  for (const column of ['scope', 'code', 'title', 'level', 'status', 'inventors', 'owner_role', 'source_path', 'source_url', 'notes', 'tags', 'sort_order']) {
    assert.match(migrationSource, new RegExp(`\\b${column}\\b`))
  }
  assert.match(migrationSource, /CHECK \(scope IN \('mine', 'reference'\)\)/)
  assert.match(migrationSource, /idx_patent_records_scope/)
})

test('patent input accepts personal and reference records with normalized lists', () => {
  const created = normalizePatentInput({
    scope: 'mine',
    code: ' HLW2409079 ',
    title: ' 一种支持一号双终端访问 5G 消息及其回落消息的同步方法、管理系统 ',
    owners: 'ignored',
    ownerRole: 'first-inventor',
    inventors: '涂阿燃，刘耀辉, 涂阿燃',
    tags: ['技术交底书', '技术交底书', '5G 消息'],
    proposedAt: '2024-09-25',
    sourceUrl: '/api/admin/private-documents/abc',
    notes: ' 下一版补齐实施例 ',
  })
  assert.equal(created.error, undefined)
  assert.equal(created.value.scope, 'mine')
  assert.equal(created.value.code, 'HLW2409079')
  assert.equal(created.value.title, '一种支持一号双终端访问 5G 消息及其回落消息的同步方法、管理系统')
  assert.deepEqual(created.value.inventors, ['涂阿燃', '刘耀辉'])
  assert.deepEqual(created.value.tags, ['技术交底书', '5G 消息'])
  assert.equal(created.value.notes, '下一版补齐实施例')
  assert.equal(created.value.ownerRole, 'first-inventor')

  const params = patentRecordToDbParams(created.value)
  assert.equal(params.owner_role, 'first-inventor')
  assert.equal(params.inventors, JSON.stringify(['涂阿燃', '刘耀辉']))
})

test('patent input rejects missing titles and unsafe values', () => {
  assert.equal(normalizePatentInput({ title: '   ' }).error, 'TITLE_REQUIRED')
  assert.equal(normalizePatentInput({ title: 'x', scope: 'other' }).error, 'INVALID_SCOPE')
  assert.equal(normalizePatentInput({ title: 'x', ownerRole: 'owner' }).error, 'INVALID_OWNER_ROLE')
  assert.equal(normalizePatentInput({ title: 'x', sourceUrl: 'javascript:alert(1)' }).error, 'INVALID_SOURCE_URL')
})

test('patch preserves omitted fields and DB rows round-trip', () => {
  const existing = rowToPatentRecord({
    id: 'p1',
    scope: 'reference',
    code: 'HLW2306005',
    title: '一种生成 5G 消息聊天机器人深度链接的系统和方法',
    level: '优质专利（A）',
    status: '通过评审',
    department: '融合通信事业部',
    apply_type: '发明',
    proposed_at: '2023-09-01',
    reviewed_at: '2023-10-18',
    granted_at: '',
    inventors: JSON.stringify(['林万军', '胡文辉']),
    owner_role: '',
    source: '23年专利统计.xlsx',
    source_path: '/home/Tar/01-工作文档/01-述职与考核/OKR/进度备忘-版本存档20250409/23年专利统计.xlsx',
    source_url: '',
    notes: '',
    tags: JSON.stringify(['优质专利（A）']),
    sort_order: 10,
    created_at: 1000,
    updated_at: 2000,
  })
  assert.equal(existing.scope, 'reference')
  assert.deepEqual(existing.inventors, ['林万军', '胡文辉'])
  assert.deepEqual(existing.tags, ['优质专利（A）'])

  const patched = normalizePatentInput({ notes: '更新参考角度' }, { existing })
  assert.equal(patched.error, undefined)
  assert.equal(patched.value.title, existing.title)
  assert.equal(patched.value.code, existing.code)
  assert.deepEqual(patched.value.inventors, existing.inventors)
  assert.equal(patched.value.notes, '更新参考角度')
  assert.equal(normalizeList('[bad json').length, 1)
})

test('unfiled plans expose their outline separately from the iteration log', () => {
  const record = {
    scope: 'mine', status: '讨论稿 · 未申报', tags: ['Codex', 'V1.0'],
    notes: '分工　Codex（T3 Code）协助拟稿\r\nV0.1　初稿\r\n技术问题　回调过期\r\n技术大纲\r\n\r\n1. 比对版本\r\n拟保护点　重判',
  }
  assert.ok(isPatentPlan(record))
  assert.equal(isPatentPlan({ ...record, scope: 'reference' }), false)
  assert.equal(isPatentPlan({ ...record, status: '通过评审' }), false)
  assert.deepEqual(readPatentPlan(record), {
    version: 'V1.0', problem: '回调过期', outline: '1. 比对版本\n拟保护点　重判',
  })
  assert.equal(readPatentPlan({ notes: '问题　旧行首\n技术大纲\n1. 步骤' }).problem, '旧行首')
  assert.doesNotMatch(workspaceSource, /智能体/)
  assert.equal(readPatentPlan({ notes: '旧格式' }).outline, '旧格式')
})
