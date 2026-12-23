import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const page = readFileSync(new URL('../app/(site)/resources/big-interaction-whitepaper/page.jsx', import.meta.url), 'utf8')
const component = readFileSync(new URL('../app/(site)/resources/big-interaction-whitepaper/PlateExhibition.jsx', import.meta.url), 'utf8')
const css = readFileSync(new URL('../app/(site)/resources/big-interaction-whitepaper/whitepaper.module.css', import.meta.url), 'utf8')

test('图版顺序把社交互动放在最后', () => {
  const block = page.match(/const plates = \[([\s\S]*?)\n\]/)?.[1] || ''
  const lines = block.trim().split('\n').filter(Boolean)
  assert.match(lines[0], /04\.jpg/)
  assert.match(lines.at(-1), /social-interaction\.png/)
  assert.equal(lines.length, 6)
})

test('图版改为多张连续滚动并支持点击放大', () => {
  assert.match(component, /exhibitionTrack/)
  assert.match(component, /exhibitionRail/)
  assert.match(component, /\[0, 1\]\.map/)
  assert.match(component, /role="dialog"/)
  assert.match(component, /aria-modal="true"/)
  assert.match(component, /event\.key === 'Escape'/)
  assert.match(component, /关闭放大图/)
  assert.doesNotMatch(component, /setInterval|exhibitionControls|exhibitionProgress|target="_blank"/)
  assert.match(css, /\.exhibitionRail \{[^}]*animation: exhibitionScroll/)
  assert.match(css, /\.exhibitionTrack:hover \.exhibitionRail/)
  assert.match(css, /\.exhibitImage \{ display: block; aspect-ratio: 3 \/ 4; overflow: hidden;/)
  assert.match(css, /\.exhibitImage img \{[^}]*object-fit: cover;[^}]*\}/)
  assert.match(css, /\.exhibitCard \{[^}]*flex: 0 0 220px/)
  assert.match(css, /\.exhibitCard \{ flex-basis: 160px/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)
  assert.match(css, /\.lightbox \{ position: fixed;/)
})
