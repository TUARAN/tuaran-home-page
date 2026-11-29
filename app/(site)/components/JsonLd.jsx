import { serializeJsonLd } from '../../../lib/site/jsonLd'

// 直接输出到服务端 HTML 的结构化数据，不经 next/script 队列，不执行 JS 的抓取器也能读取。
// data 可以是单个对象或数组；数组逐个输出为独立的 script，便于和原有写法对齐。
export default function JsonLd({ data, id }) {
  const items = Array.isArray(data) ? data : [data]
  return items.map((item, index) => {
    const html = serializeJsonLd(item)
    if (!html) return null
    const key = id ? (items.length > 1 ? `${id}-${index}` : id) : String(index)
    return (
      <script
        key={key}
        id={id ? key : undefined}
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    )
  })
}
