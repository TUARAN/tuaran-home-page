// Keep persisted comment keys stable, including the category segment for research.
export function contentKeyFor(category, slug) {
  return ['companies', 'topics', 'people'].includes(category)
    ? `research:${category}:${slug}` : `${category}:${slug}`
}
