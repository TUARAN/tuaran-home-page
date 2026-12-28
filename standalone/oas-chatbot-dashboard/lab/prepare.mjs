// Run explicitly on the deployment machine. Never fetch media while serving a preview.
import { readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

const { play } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const output = join(homedir(), '.config/oas-mango/card-preview.json')
const rows = []
for (const [name, words, cover, description, url] of play) {
  const source = new URL(cover)
  if (source.origin !== 'https://aka.doubaocdn.com' || source.username || source.password)
    throw Error('Unexpected preview origin')
  let image = ''
  try {
    const opts = { signal: AbortSignal.timeout(15000), redirect: 'manual' }
    let res = await fetch(source, opts)
    if (res.status === 302) {
      const cdn = new URL(res.headers.get('location'))
      if (!/^https:\/\/p\d+-flow-sign\.byteimg\.com$/.test(cdn.origin) || cdn.username || cdn.password)
        throw Error()
      res = await fetch(cdn, opts)
    }
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw Error()
    const chunks = []
    let bytes = 0
    for await (const chunk of res.body) {
      bytes += chunk.length
      if (bytes > 8_000_000) throw Error()
      chunks.push(chunk)
    }
    const jpg = await sharp(Buffer.concat(chunks), { limitInputPixels: 25000000 })
      .rotate()
      .resize(480, 270, { fit: 'cover' })
      .jpeg({ quality: 76 })
      .toBuffer()
    image = 'data:image/jpeg;base64,' + jpg.toString('base64')
  } catch {
    console.warn('Missing cover', rows.length + 1)
  }
  const link = url ? new URL(url) : null
  rows.push({ name, words, description, image, host: link?.protocol === 'https:' ? link.hostname : '' })
}
console.log('Rows', rows.length, 'covers', rows.filter((r) => r.image).length)
if (!rows.length || !rows.some((r) => r.image)) throw Error('No preview covers')
writeFileSync(output, JSON.stringify(rows), { mode: 0o600 })
