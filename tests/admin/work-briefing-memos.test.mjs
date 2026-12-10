import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  isMemoId,
  memoCategory,
  memoPreviewKey,
  memoSourceKey,
  readMemoFile,
  readMemoIndex,
  readMemoPreview,
} from '../../lib/admin/workBriefingMemos.js'

test('进度备忘按文件名归类，对象键不带原文件名', () => {
  assert.equal(memoCategory('24Q1-A'), '花名册与考核')
  assert.equal(memoCategory('部门统计软著-备份20240814'), '知识产权')
  assert.equal(memoCategory('采购评审（更新）'), '管理办法')
  assert.equal(memoCategory('风险登记册'), '实施与台账')
  assert.equal(memoCategory('公司政策'), '奖项申报')
  assert.equal(memoCategory('进度v1'), '实施与台账')
  assert.equal(memoCategory('导航'), '导航')
  assert.equal(memoCategory('图解大模型'), '学习')
  assert.equal(memoCategory('人员花名册'), '花名册与考核')
  assert.equal(memoCategory('健康保险登记'), '保险与备忘')
  assert.equal(memoCategory('会议纪要'), 'OKR')
  assert.equal(memoCategory('24年述职'), '述职')
  assert.equal(memoPreviewKey('memo_0123456789ab'), 'briefing/memos/memo_0123456789ab/preview.json')
  assert.equal(memoSourceKey('memo_0123456789ab'), 'briefing/memos/memo_0123456789ab/source.xlsx')
  assert.equal(isMemoId('../memo_0123456789ab'), false)
})

test('进度备忘读取只接受合法编号', async () => {
  const calls = []
  const bucket = {
    async get(key) {
      calls.push(key)
      if (key.endsWith('index.json')) return { json: async () => ({ items: [{ id: 'memo_0123456789ab', fileName: '进度v1.xlsx' }] }) }
      if (key.endsWith('preview.json')) return { json: async () => ({ type: 'sheets', sheets: [] }) }
      return { body: 'xlsx', size: 4 }
    },
  }
  assert.equal(await readMemoPreview(bucket, '../secret'), null)
  assert.equal(await readMemoFile(bucket, 'memo_0123456789ab').then((file) => file.fileName), '进度v1.xlsx')
  assert.deepEqual((await readMemoIndex(bucket)).map((item) => item.id), ['memo_0123456789ab'])
  assert.deepEqual(calls, [
    'briefing/memos/memo_0123456789ab/source.xlsx',
    'briefing/memos/index.json',
    'briefing/memos/index.json',
  ])
})

test('竖长原页按宽度保留，不用长边把整页收成窄条', async () => {
  const source = await readFile(new URL('../../scripts/parse-work-briefing-memos.py', import.meta.url), 'utf8')
  assert.match(source, /WIDTH_CAP = 1400/)
  assert.match(source, /HEIGHT_CAP = 8000/)
  assert.match(source, /--resampleWidth/)
  assert.match(source, /def jpeg_args/)
  assert.doesNotMatch(source, /formatOptions', '60', '-Z', '1400'/)
})

test('进度备忘接口先校验站长，再读私有桶', async () => {
  for (const relativePath of [
    'app/api/admin/work-briefing/memos/route.js',
    'app/api/admin/work-briefing/memos/[id]/route.js',
    'app/api/admin/work-briefing/memos/[id]/file/route.js',
  ]) {
    const source = await readFile(new URL(`../../${relativePath}`, import.meta.url), 'utf8')
    assert.match(source, /getOwnerOrReject/)
    assert.match(source, /getPrivateDocumentsR2/)
    assert.ok(source.indexOf('getOwnerOrReject') < source.indexOf('getPrivateDocumentsR2'))
    assert.match(source, /private, no-store/)
    assert.doesNotMatch(source, /getR2\(/)
  }
})
