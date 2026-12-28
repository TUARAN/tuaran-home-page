import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { exportPublic, verify } from '../scripts/offline/archive.mjs'
import { search, offlinePage } from '../scripts/offline/search.mjs'

const entry = { title: '同名标题', audience: 'public', status: 'published', contentKey: 'article:a', body: '目录与检索', note: '私密字段' }
test('白名单、同名、缺图、断点续写与损坏检测', t => {
  const dir = mkdtempSync(path.join(tmpdir(), 'export-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const input = [
    { ...entry, cover: 'lost' }, { ...entry, contentKey: 'article:b', cover: 'known' },
    ...[{ audience: 'owner' }, { status: 'draft' }, { encrypted: true }, { private: true }].map(x => ({ ...entry, ...x })),
  ]
  const images = new Map([['known',Buffer.from('image')]])
  const result = exportPublic(input, dir, images)
  assert.equal(result.count, 2)
  assert.deepEqual(result.missing, ['article:a'])
  assert.equal(verify(dir), 2)
  assert.equal(exportPublic(input, dir, images).reused, 4)
  for (const file of readdirSync(dir)) assert.ok(!readFileSync(path.join(dir,file)).includes('私密字段'))
  const html = path.join(dir,'index.html')
  writeFileSync(html,'broken')
  assert.throws(() => verify(dir))
  assert.equal(exportPublic(input,dir,images).reused,3)
  assert.equal(verify(dir),2)
  assert.throws(() => exportPublic([entry,entry],dir))
})
test('一万份同名文档、目录筛选、特殊字符与空结果', () => {
  const rows = Array.from({length:10000}, (_,i) => ({ ...entry, path: 'article/' + i }))
  rows.push({ ...entry, path:'research/topics/x', body:'预算 </script><script>alert(1)</script>' })
  assert.equal(search(rows,'同名 检索','article').length,10000)
  assert.equal(search(rows,'预算','article').length,0)
  assert.equal(search(rows,'</script> 预算').length,1)
  const page = offlinePage(rows.slice(-1))
  assert.equal(page.match(/<script>/g).length,1)
  assert.doesNotThrow(() => new Function(page.split('<script>')[1].split('</script>')[0]))
})
