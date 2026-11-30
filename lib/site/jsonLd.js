// JSON-LD 序列化：输出进内联 <script type="application/ld+json">，必须防止数据里的
// `</script>`、HTML 注释开头或 U+2028/2029 提前截断脚本或破坏解析。转义后仍是合法 JSON，
// JSON.parse 得到的值与原对象一致。
const UNSAFE_CHARS = /[<>&\u2028\u2029]/g
const ESCAPES = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
}

export function serializeJsonLd(data) {
  const json = JSON.stringify(data)
  if (typeof json !== 'string') return ''
  return json.replace(UNSAFE_CHARS, (char) => ESCAPES[char])
}
