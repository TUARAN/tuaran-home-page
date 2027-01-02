import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'
import { createElement } from 'react'
import { ACCOUNT_MATRIX, ACCOUNT_PROJECTS } from '../../lib/interaction/accountMatrix.js'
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
    assert.match(email.searchParams.get('body'), /我的作品或服务：[\s\S]+我想认识的客户或读者：[\s\S]+获客、推广自己或平台创作者收益/)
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
    '../../../(x)/x-workbench/XPage': ({ title, intro, media, children }) => createElement('main', null, title, intro, media, children),
  })
  const html = renderToStaticMarkup(Page())
  const chapters = readFileSync(new URL('../../app/' + resource + 'docs/ManualChapters.jsx', import.meta.url), 'utf8')
  const links = [...html.matchAll(/href="https:\/\/x\.2aran\.com\/theory#([^"]+)"/g)].map(match => match[1])
  assert.deepEqual(links.filter(id => id.startsWith('task-')), actionTaxonomy.CATEGORIES.map(({ id }) => 'task-' + id))
  for (const id of links) assert.ok(chapters.includes('id="' + id + '"'), id)
  const [visible, history] = html.split('<details id="version-history"')
  assert.ok(history?.includes('尚未打包'))
  assert.match(visible, /大互动智能体按账号目标安排评论和回复/)
  assert.match(visible, /情景演示[\s\S]+怎么收费/)
  assert.match(visible, /潜在客户[\s\S]+用作品推广自己[\s\S]+平台创作者收益/)
  assert.match(visible, /创作者中心[\s\S]+规则和账单为准/)
  assert.doesNotMatch(visible, /常见问题写成|下一篇内容|发现选题/)
  assert.match(visible, /全部任务自动进入候选/)
  assert.match(visible, /你的账号不会自动公开/)
  assert.match(visible, /互动次数和粉丝数不代表收入/)
  assert.doesNotMatch(visible, /勾选任务|获取邀请码并下载|获取解密密码|X 平台的六组常用任务/)
})

test('公开简介保留真实昵称的差异，未采集账号也能展示文案，站外推广有标记', async () => {
  const Intro = await component('(x)/x-workbench/AccountIntro.jsx', {})
  const Monitor = await component('(x)/x-workbench/MonitorSection.jsx', {
    './AccountIntro': Intro,
    './api': {},
  })
  for (const identity of ACCOUNT_MATRIX) {
    const profile = { displayName: '平台旧名', bio: '平台旧简介' }
    const html = renderToStaticMarkup(createElement(Intro, { identity, profile }))
    assert.ok(html.includes(renderToStaticMarkup(identity.bio)), identity.handle)
    assert.ok(html.includes(ACCOUNT_PROJECTS[identity.project].href))
    assert.equal(html.includes('sponsored'), identity.project === 'recharge')
    assert.match(html, /平台昵称 · 平台旧名/)
    assert.doesNotMatch(html, /平台旧简介/)
    if (identity.platform === 'x') continue
    const detail = renderToStaticMarkup(createElement(Monitor, { platform: identity.platform }))
    assert.ok(detail.includes(identity.name))
    assert.ok(detail.includes(identity.handle))
    assert.match(detail, /粉丝 未采集/)
    assert.match(detail, /关注 未采集/)
    assert.doesNotMatch(detail, /复制昵称/)
  }
})

test('账号矩阵能按平台筛选，按产品分组，分类数和文案随选择变化', async () => {
  let platform = ''
  const Matrix = await component('(x)/x-workbench/ops/AccountMatrix.jsx', {
    react: { useState: () => [platform, value => { platform = value }] },
  })
  const buttons = Matrix().props.children[0].props.children[0]
  for (const button of buttons) {
    button.props.onClick()
    const html = renderToStaticMarkup(Matrix())
    const rows = ACCOUNT_MATRIX.filter(row => !platform || row.platform === platform)
    assert.equal((html.match(/复制昵称/g) || []).length, rows.length)
    assert.equal((html.match(/复制简介/g) || []).length, rows.length)
    assert.equal((html.match(/复制产品链接/g) || []).length, rows.length)
    assert.equal((html.match(/保留原名/g) || []).length, rows.filter(row => row.keepName).length)
    for (const row of ACCOUNT_MATRIX) assert.equal(html.includes('@' + row.handle + '<'), rows.includes(row))
    for (const [id, product] of Object.entries(ACCOUNT_PROJECTS)) {
      const count = rows.filter(row => row.project === id).length
      assert.equal(html.includes(product.href), count > 0)
      if (count) assert.ok(html.includes(product.label + ' · ' + count))
    }
  }
})
