import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'
import { renderToStaticMarkup } from 'react-dom/server'
import { EMAIL_CONTACT, WECHAT_CONTACT } from '../../lib/site/contactChannels.js'
import { WORKBENCH_PLATFORMS } from '../../lib/x/workbench/platforms.mjs'
import actionTaxonomy from '../../tools/x-reply-clipboard-extension/actionTaxonomy.js'

async function component(path, mocks) {
  const url = new URL('../../app/' + path, import.meta.url)
  const require = createRequire(url)
  const { code } = await require('next/dist/build/swc').transform(readFileSync(url, 'utf8'), {
    filename: url.pathname,
    jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } }, target: 'es2022' },
    module: { type: 'commonjs' },
  })
  const exports = {}
  vm.runInNewContext(code, {
    exports, process,
    require(name) {
      if (name.endsWith('.css')) return {}
      if (name.includes('/components/')) return () => null
      return mocks[name] ?? require(name)
    },
  })
  return exports.default
}

test('联系入口按当前平台预填邮件，支持弹窗和无弹窗回退', async () => {
  const dialog = { current: null }
  const Join = await component('(x)/x-workbench/CreatorJoin.jsx', {
    react: { useId: () => 'title', useRef: () => dialog },
  })
  for (const platform of ['', ...WORKBENCH_PLATFORMS.map(p => p.label)]) {
    const [link, modal] = Join({ platform }).props.children
    const email = new URL(link.props.href)
    assert.equal(email.protocol, 'mailto:')
    assert.equal(email.pathname, EMAIL_CONTACT.value)
    assert.ok(email.searchParams.get('body').includes('使用平台：' + platform + '\r\n'))
    assert.equal(modal.props['aria-labelledby'], 'title')
    const html = renderToStaticMarkup(modal)
    assert.ok(html.includes(WECHAT_CONTACT.qr))
    assert.match(html, /不要发送密码、验证码或密钥/)
    let opened = false
    dialog.current = null
    link.props.onClick({ preventDefault: () => assert.fail('不支持弹窗时应保留邮件链接') })
    dialog.current = { showModal() { opened = true }, close() { opened = false } }
    let prevented = false
    link.props.onClick({ preventDefault() { prevented = true } })
    assert.ok(prevented && opened)
    modal.props.children[0].props.children[1].props.onClick()
    assert.equal(opened, false)
  }
})

test('插件介绍使用真实的七类动作和读本锚点，使用说明先于折叠的版本记录', async () => {
  const resource = '(site)/resources/x-reply-clipboard-extension/'
  const Page = await component(resource + 'page.jsx', {
    '../../../(x)/x-workbench/CreatorJoin': () => null,
    '../../../(x)/x-workbench/XPage': ({ children }) => children,
  })
  const html = renderToStaticMarkup(Page())
  const chapters = readFileSync(new URL('../../app/' + resource + 'docs/ManualChapters.jsx', import.meta.url), 'utf8')
  const links = [...html.matchAll(/href="https:\/\/x\.2aran\.com\/theory#([^"]+)"/g)].map(match => match[1])
  assert.deepEqual(links.filter(id => id.startsWith('task-')), actionTaxonomy.CATEGORIES.map(({ id }) => 'task-' + id))
  for (const id of links) assert.ok(chapters.includes('id="' + id + '"'), id)
  const [visible, history] = html.split('<details id="version-history"')
  assert.ok(history?.includes('尚未打包'))
  assert.match(visible, /全部任务自动进入候选/)
  assert.match(visible, /你的账号不会自动公开/)
  assert.match(visible, /互动次数和粉丝数不代表收入/)
  assert.doesNotMatch(visible, /勾选任务|获取邀请码并下载|获取解密密码|X 平台的六组常用任务/)
})
