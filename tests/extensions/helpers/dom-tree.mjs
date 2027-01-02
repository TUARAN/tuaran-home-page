// Extension CI runs without node_modules. Support only the selectors used by
// the sidebar and like fixtures, including the direct parent of an X article.
function matchSelector(node, selector) {
  return selector.split(',').some((part) => {
    const chain = part.trim().split(/\s*>\s*/).reverse()
    let current = node
    for (const text of chain) {
      if (!current || !matchesElement(current, text)) return false
      current = current.parentElement
    }
    return true
  })
}

function matchesElement(node, selector) {
  if (selector.startsWith('#')) return node.id === selector.slice(1)
  const tag = selector.match(/^[a-zA-Z][\w-]*/)?.[0] || ''
  if (!selector || (tag && node.tag !== tag)) return false
  let rest = selector.slice(tag.length)
  while (rest) {
    const attr = rest.match(/^\[([\w-]+)(?:(\*?=)(['"])(.*?)\3)?\]/)
    if (!attr) throw new Error('Unsupported fixture selector: ' + selector)
    const [, name, op, , expected] = attr
    const actual = node.getAttribute(name)
    if (actual == null || (op === '=' && actual !== expected) || (op === '*=' && !actual.includes(expected))) return false
    rest = rest.slice(attr[0].length)
  }
  return true
}

export function mountTree(spec, parent = null) {
  const node = {
    tag: spec.tag,
    attrs: spec.attrs || {},
    parentElement: parent,
    get parentNode() { return this.parentElement },
    textContent: spec.text || '',
    nodeType: 1,
    id: spec.attrs?.id || '',
    children: [],
  }
  node.getAttribute = (name) => node.attrs[name] ?? null
  node.setAttribute = (name, value) => { node.attrs[name] = String(value) }
  node.matches = (selector) => matchSelector(node, selector)
  node.querySelector = (selector) => {
    for (const child of node.children) {
      if (child.matches(selector)) return child
      const found = child.querySelector(selector)
      if (found) return found
    }
    return null
  }
  node.querySelectorAll = (selector) => node.children.flatMap((child) => [
    ...(child.matches(selector) ? [child] : []),
    ...child.querySelectorAll(selector),
  ])
  node.closest = (selector) => {
    let current = node
    while (current) {
      if (current.matches?.(selector)) return current
      current = current.parentElement
    }
    return null
  }
  node.append = (child) => node.children.push(mountTree(child, node))
  node.replaceWith = (replacement) => {
    const siblings = node.parentElement.children
    siblings.splice(siblings.indexOf(node), 1, mountTree(replacement, node.parentElement))
    node.parentElement = null
  }
  node.children = (spec.children || []).map((child) => mountTree(child, node))
  return node
}
