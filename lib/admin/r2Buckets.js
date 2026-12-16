/** 与 wrangler.toml 的 R2 binding 对齐。页面只展示这份目录，不扫描账号下的其他桶。 */
export const R2_BUCKET_CATALOG = [
  { binding: 'MEDIA', bucket: 'tuaran-media', access: 'public', purpose: '壁纸和可下载文件，对象在 downloads/ 前缀下。' },
  { binding: 'CONTENT_FEED', bucket: 'tuaran-content-feed', access: 'internal', purpose: '前端周刊、每日精选、周刊索引和互动前十。' },
  { binding: 'NSFW_MEDIA', bucket: 'tuaran-nsfw-private', access: 'private', purpose: '私有成人媒体。不能配公开域名。' },
  { binding: 'PRIVATE_DOCUMENTS', bucket: 'tuaran-private-documents', access: 'private', purpose: '站长私密文档。只能由后台鉴权接口读取。' },
  { binding: 'AVATAR_MEDIA', bucket: 'tuaran-avatar-private', access: 'private', purpose: '数字人口播的照片、语音和视频。' },
]

export function findR2Bucket(binding) {
  return R2_BUCKET_CATALOG.find((entry) => entry.binding === binding) || null
}

export function snapshotR2(env = {}) {
  const publicBase = String(env.R2_PUBLIC_BASE || '').replace(/\/+$/, '')
  return {
    generatedAt: Date.now(),
    publicBase,
    buckets: R2_BUCKET_CATALOG.map((entry) => ({
      binding: entry.binding,
      bucket: entry.bucket,
      access: entry.access,
      purpose: entry.purpose,
      status: typeof env[entry.binding]?.list === 'function' ? 'bound' : 'unbound',
    })),
  }
}

function cleanPrefix(prefix) {
  const value = String(prefix || '')
  if (value.length > 240 || /[\r\n]/.test(value)) throw new Error('R2_PREFIX')
  return value
}

function cleanCursor(cursor) {
  const value = String(cursor || '')
  if (value.length > 2000 || /[\r\n]/.test(value)) throw new Error('R2_CURSOR')
  return value
}

export async function listR2Objects(bucket, { prefix = '', cursor = '', limit = 40 } = {}) {
  const listed = await bucket.list({
    limit: Math.min(Math.max(Number(limit) || 40, 1), 50),
    prefix: cleanPrefix(prefix) || undefined,
    cursor: cleanCursor(cursor) || undefined,
  })
  return {
    truncated: Boolean(listed?.truncated),
    cursor: listed?.cursor || '',
    objects: (listed?.objects || []).map((object) => ({
      key: String(object.key || ''),
      size: Number(object.size) || 0,
      uploaded: object.uploaded instanceof Date ? object.uploaded.toISOString() : object.uploaded || null,
    })),
  }
}

export function attachPublicUrls(entry, publicBase, objects) {
  if (entry?.access !== 'public' || !publicBase) return objects
  return objects.map((object) => ({ ...object, url: `${publicBase}/${object.key}` }))
}
