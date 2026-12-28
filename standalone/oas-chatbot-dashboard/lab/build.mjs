import { readFileSync, writeFileSync, realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8')
export function labAssets(file = process.env.OAS_CARD_PREVIEW) {
  const rows = file ? JSON.parse(readFileSync(file, 'utf8')) : []
  if (
    !Array.isArray(rows) ||
    rows.some(
      (row) =>
        Object.keys(row).some((k) => !['name', 'words', 'description', 'image', 'host'].includes(k)) ||
        !['name', 'words', 'description', 'image', 'host'].every((k) => typeof row[k] === 'string') ||
        (row.image && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(row.image)),
    )
  )
    throw Error('Invalid private card preview')
  const data = JSON.stringify(rows).replaceAll('<', '\\u003c')
  const js = read('model.mjs') + '\nconst rows=' + data + '\n' + read('ui.js')
  return [
    ['/card-lab', ['text/html', read('page.html')]],
    ['/card-lab.css', ['text/css', read('style.css')]],
    ['/card-lab.js', ['text/javascript', js]],
  ]
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const assets = new Map(labAssets(process.argv[2]))
  const html = assets
    .get('/card-lab')[1]
    .replace(
      '<link rel="stylesheet" href="/card-lab.css">',
      () => '<style>' + assets.get('/card-lab.css')[1] + '</style>',
    )
    .replace(/<a href="\/details[^<]+<\/a>/, '<small>本地预览</small>')
    .replace(
      '<script type="module" src="/card-lab.js"></script>',
      () => '<script type="module">' + assets.get('/card-lab.js')[1] + '</script>',
    )
  writeFileSync(process.argv[3], html, { mode: 0o600 })
}
