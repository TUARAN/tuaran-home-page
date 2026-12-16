/**
 * 调研/文章正文末尾的注解：适用范围、风险提示等（从正文 HTML 拆出）。
 * 紧跟正文最后一节、放在正文列内，小字左对齐，不单独占一块版面。
 */
export default function ArticleBoundaryFootnotes({ html }) {
  if (!html) return null
  return (
    <aside
      className="research-article-footnotes mt-6 flex items-start gap-3 border-t border-[var(--site-line)] pt-3"
      aria-label="注解说明"
    >
      <span className="research-article-footnotes__label shrink-0 pt-px font-mono text-[10px] leading-[1.55rem] tracking-[0.18em] text-[var(--site-muted)]">
        注解
      </span>
      <div
        className="prose-tuaran research-article-footnotes__prose min-w-0 flex-1"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </aside>
  )
}
