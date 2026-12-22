import { inspectPage, audit } from './audit.mjs'

const main = document.querySelector('main')
const buttons = document.querySelectorAll('button')
function show(data, mode) {
  for (const button of buttons) button.setAttribute('aria-pressed', button.id === mode)
  const checks = audit(data, mode)
  main.textContent = checks.filter(c => c.ok).length + ' / ' + checks.length + ' 项通过 · 仅检查当前 DOM'
  for (const { label, ok, evidence, fix } of checks) {
    const p = document.createElement('p')
    p.textContent = (ok ? '✓ ' : '待查 · ') + label + '\n' + evidence + (ok ? '' : '\n' + fix)
    main.append(p)
  }
}
try {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!/^https?:/.test(tab.url)) throw new Error()
  const [page] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: inspectPage })
  show(page.result, 'seo')
  for (const button of buttons) button.onclick = () => show(page.result, button.id)
} catch {
  main.textContent = '无法读取此页，请打开普通 HTTP 或 HTTPS 网页后重试。'
}
