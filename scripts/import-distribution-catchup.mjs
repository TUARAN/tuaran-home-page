// 输出请求体供已登录站长的管理 API 导入；不读取或打印凭据。
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises'
const manifest = JSON.parse(await readFile(new URL('./data/recent-translations-catchup-2026-12-15.json', import.meta.url)))
const directory = new URL('../research/topics/', import.meta.url)
const files = await readdir(directory)
const output = process.argv[2]
if (!output) throw new Error('Usage: node scripts/import-distribution-catchup.mjs <output-directory>')
await mkdir(output, { recursive: true })
for (const article of manifest.articles) {
  const file = files.find((name) => name.endsWith(`-${article.slug}.md`))
  if (!file) throw new Error(`Missing source: ${article.slug}`)
  const source = await readFile(new URL(file, directory), 'utf8')
  const content = source.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '')
  await writeFile(`${output}/${String(article.order).padStart(2, '0')}.json`, JSON.stringify({ action: 'import_catchup', order: article.order, contentKey: `research:topics:${article.slug}`, title: article.title, url: article.url, markdown: content, platformIds: manifest.platformIds }, null, 2))
}
console.log(`Prepared ${manifest.articles.length} import requests in ${output}; no remote writes performed.`)
