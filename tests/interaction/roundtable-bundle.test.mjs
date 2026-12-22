import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
require('next/dist/server/config-utils').loadWebpackHook()
const config = require('../../next.config.js')

function ignores(runtime, context, request) {
  const build = {
    watchOptions: { ignored: /node_modules/ },
    resolve: { alias: {} },
    module: { rules: [] },
    plugins: [],
    experiments: {},
  }
  config.webpack(build, {
    isServer: runtime !== undefined,
    nextRuntime: runtime,
    defaultLoaders: { babel: { loader: 'babel-loader' } },
  })
  return build.plugins.some(plugin => plugin.checkIgnore?.({ context, request }) === false)
}

test('only Edge compilation skips the browser-only roundtable WebGL scene', () => {
  const directory = '/app/(site)/resources/big-interaction-whitepaper/roundtable'
  assert.equal(ignores('edge', directory, './tableScene'), true)
  assert.equal(ignores(undefined, directory, './tableScene'), false)
  assert.equal(ignores('nodejs', directory, './tableScene'), false)
  assert.equal(ignores('edge', directory, './RoundtableStage'), false)
  assert.equal(ignores('edge', '/app/other', './tableScene'), false)
})
