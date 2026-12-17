const MP4_BRANDS = new Set([
  'isom', 'iso2', 'iso3', 'iso5', 'iso6', 'mp41', 'mp42', 'M4V ', 'avc1',
  'dash', 'msnv', 'NDAS', 'NDSC', 'NDSH', 'NDSM', 'NDSP', 'NDSS', 'NDXC',
  'NDXH', 'NDXM', 'NDXP', 'NDXS', 'F4V ', 'MP4V', 'mmp4', '3gp4', '3gp5',
  '3gp6', '3g2a',
])

function ascii(bytes, start, end) {
  if (start < 0 || end > bytes.length || start >= end) return ''
  let out = ''
  for (let i = start; i < end; i += 1) out += String.fromCharCode(bytes[i])
  return out
}

function containsAscii(bytes, text, start = 0, end = bytes.length) {
  const limit = Math.min(bytes.length, end)
  for (let i = start; i + text.length <= limit; i += 1) {
    if (ascii(bytes, i, i + text.length) === text) return true
  }
  return false
}

function ftypBrands(bytes) {
  if (bytes.length < 12 || ascii(bytes, 4, 8) !== 'ftyp') return []
  const declaredSize = ((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0
  const boxEnd = declaredSize >= 12 ? Math.min(bytes.length, declaredSize) : Math.min(bytes.length, 128)
  const brands = [ascii(bytes, 8, 12)]
  for (let i = 16; i + 4 <= boxEnd; i += 4) brands.push(ascii(bytes, i, i + 4))
  return brands
}

/** 校验上传字节与声明的内容类型是否一致，防止把任意文件伪装成图片/视频公开托管。 */
export function matchesHostedMediaSignature(contentType, value) {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value || [])
  if (!bytes.length) return false
  switch (contentType) {
    case 'image/jpeg':
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    case 'image/png':
      return bytes.length >= 8
        && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
        && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
    case 'image/gif':
      return bytes.length >= 6 && (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a')
    case 'image/webp':
      return bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP'
    case 'image/avif':
      return ftypBrands(bytes).some((brand) => brand === 'avif' || brand === 'avis')
    case 'video/mp4':
      return ftypBrands(bytes).some((brand) => MP4_BRANDS.has(brand))
    case 'video/quicktime':
      return ftypBrands(bytes).some((brand) => brand === 'qt  ')
    case 'video/webm':
      return bytes.length >= 4
        && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3
        && containsAscii(bytes, 'webm', 0, 64)
    default:
      return false
  }
}
