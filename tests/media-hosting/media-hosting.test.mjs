import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { matchesHostedMediaSignature } from '../../lib/site/hostedMediaSignatures.js'

const root = new URL('../../', import.meta.url)

async function source(path) {
  return readFile(new URL(path, root), 'utf8')
}

test('media hosting keeps separate image and video size limits', async () => {
  const model = await source('lib/site/hostedImages.js')
  const route = await source('app/api/image-hosting/route.js')

  assert.match(model, /MAX_HOSTED_IMAGE_BYTES = 10 \* 1024 \* 1024/)
  assert.match(model, /MAX_HOSTED_VIDEO_BYTES = 50 \* 1024 \* 1024/)
  assert.match(route, /hostedMediaMaxBytes\(contentType\)/)
  assert.match(route, /FILE_TOO_LARGE/)
})

test('media hosting accepts browser-friendly image and video types', async () => {
  const model = await source('lib/site/hostedImages.js')

  for (const contentType of [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/gif',
    'video/mp4',
    'video/webm',
    'video/quicktime',
  ]) {
    assert.ok(model.includes(`'${contentType}'`), `missing ${contentType}`)
  }
})

test('video uploads and public pages use video-aware rendering', async () => {
  const route = await source('app/api/image-hosting/route.js')
  const tool = await source('app/(site)/tools/image-hosting/ImageHostingTool.jsx')
  const sharePage = await source('app/(site)/i/[id]/page.jsx')

  assert.match(route, /prefix = mediaType === 'video' \? 'videos' : 'images'/)
  assert.match(tool, /<video src=\{previewUrl\} controls preload="metadata"/)
  assert.match(tool, /formatSize\(image\.sizeBytes\)/)
  assert.match(sharePage, /<video[\s\S]*?controls[\s\S]*?preload="metadata"/)
  assert.match(sharePage, /formatSize\(image\.sizeBytes\)/)
})

test('media hosting validates magic bytes for every allowed image and video type', () => {
  const u8 = (...values) => new Uint8Array(values)
  const textBytes = (text) => new TextEncoder().encode(text)
  const isoBmff = (brand) => {
    const bytes = new Uint8Array(16)
    bytes.set([0, 0, 0, 16], 0)
    bytes.set(textBytes('ftyp'), 4)
    bytes.set(textBytes(brand), 8)
    return bytes
  }

  assert.equal(matchesHostedMediaSignature('image/jpeg', u8(0xff, 0xd8, 0xff, 0xe0)), true)
  assert.equal(matchesHostedMediaSignature('image/png', u8(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), true)
  assert.equal(matchesHostedMediaSignature('image/gif', textBytes('GIF89a......')), true)
  assert.equal(matchesHostedMediaSignature('image/webp', textBytes('RIFF\0\0\0\0WEBP')), true)
  assert.equal(matchesHostedMediaSignature('image/avif', isoBmff('avif')), true)
  assert.equal(matchesHostedMediaSignature('video/mp4', isoBmff('isom')), true)
  assert.equal(matchesHostedMediaSignature('video/quicktime', isoBmff('qt  ')), true)
  const webm = new Uint8Array(32)
  webm.set([0x1a, 0x45, 0xdf, 0xa3], 0)
  webm.set(textBytes('webm'), 8)
  assert.equal(matchesHostedMediaSignature('video/webm', webm), true)

  assert.equal(matchesHostedMediaSignature('image/png', textBytes('<html>not a png</html>')), false)
  assert.equal(matchesHostedMediaSignature('image/jpeg', textBytes('not a jpeg')), false)
  assert.equal(matchesHostedMediaSignature('video/mp4', isoBmff('avif')), false)
  assert.equal(matchesHostedMediaSignature('video/webm', u8(0x1a, 0x45, 0xdf, 0xa3)), false)
  assert.equal(matchesHostedMediaSignature('image/svg+xml', textBytes('<svg/>')), false)
})

test('media hosting enforces magic-byte validation and stricter upload rate limits', async () => {
  const route = await source('app/api/image-hosting/route.js')

  assert.match(route, /matchesHostedMediaSignature\(contentType, bytes\)/)
  assert.match(route, /INVALID_MEDIA_CONTENT/)
  assert.match(route, /image-hosting:upload:user:hour[^\n]*limit: 10/)
  assert.match(route, /image-hosting:upload:user:day[^\n]*limit: 30/)
  assert.match(route, /image-hosting:upload:ip:hour[^\n]*limit: 20/)
})
