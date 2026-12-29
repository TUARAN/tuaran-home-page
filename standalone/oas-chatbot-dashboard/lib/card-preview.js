// Allow only display data. Never forward delivery IDs, material URLs or payloads.
export function safePlan(plan, names) {
  if (
    !plan ||
    !names.length ||
    !Array.isArray(plan.items) ||
    plan.items.length !== names.length ||
    !Array.isArray(plan.floats) ||
    plan.floats.length > 3
  )
    throw Error('invalid plan')
  function label(value, max) {
    if (
      typeof value !== 'string' ||
      !value.trim() ||
      [...value].length > max ||
      /[<>\x00-\x1f]|https?:|www\.|\d{11}/i.test(value)
    )
      throw Error('invalid label')
    return value
  }
  function button(b) {
    const name = label(b.label, 12)
    if (new TextEncoder().encode(name).length > 25) throw Error('invalid button')
    if (b.keyword && !b.host) return { label: name, keyword: label(b.keyword, 60) }
    if (!b.keyword && typeof b.host === 'string' && /^[a-z0-9.-]{1,100}$/i.test(b.host))
      return { label: name, host: b.host }
    throw Error('invalid target')
  }
  const items = plan.items.map((v, i) => {
    if (
      v.name !== names[i] ||
      !['shows', 'benefits', 'creative', 'communication'].includes(v.category) ||
      !['exact', 'keyword', 'category'].includes(v.match)
    )
      throw Error('invalid card')
    return {
      name: v.name,
      ...(v.copyMode === 'live' ? { copyMode: 'live' } : {}),
      title: label(v.title, 10),
      body: label(v.body, 30),
      category: v.category,
      match: v.match,
      ...(typeof v.variant === 'string' &&
      ((v.match === 'exact' && /^[BP][1-9]\d{0,2}-[1-5]$/.test(v.variant)) ||
        (v.match === 'category' && /^U[AB]-(?:[1-9]|10)$/.test(v.variant)))
        ? { variant: v.variant }
        : {}),
      button: button(v.button),
    }
  })
  return { items, floats: plan.floats.map(button) }
}
