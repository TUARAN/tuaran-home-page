import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'
import vm from 'node:vm'

const require = createRequire(import.meta.url)
const contentPromise = readFile(new URL('../../tools/x-reply-clipboard-extension/content.js', import.meta.url), 'utf8')
const background = require('../../tools/x-reply-clipboard-extension/background.js')

function slice(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker)
  const end = source.indexOf(endMarker, start)
  assert.ok(start >= 0 && end > start, `${startMarker} … ${endMarker}`)
  return source.slice(start, end)
}

function modelHelpers(source, values = {}) {
  const context = vm.createContext({ ...values })
  vm.runInContext(`${slice(source, '  function normalizeModelSettings(', '  function showModelSaveNotice(')}
${slice(source, '  function readModelForm(', '  // 保存默认 / 自定义模型选择')}`, context)
  return context
}

function modelLoader(source, values = {}) {
  const context = vm.createContext({ validReplyMode: (value) => value, setTimeout, clearTimeout, sleep: async () => {}, renderPanel() {}, ...values })
  vm.runInContext(`let aiSettingsReadId = 0;
${slice(source, '  function normalizeModelSettings(', '  function showModelSaveNotice(')}
${slice(source, '  async function loadAiSettings() {', '  async function loadSchedulePace(')}`, context)
  return context
}

test('a new install uses the default model and needs no key', async () => {
  const content = await contentPromise
  const state = { modelMode: 'default' }
  const { modelReady, modelLabel, modelStatusText } = modelHelpers(content, { state })
  assert.equal(modelReady(), true)
  assert.equal(modelLabel(), '默认模型')
  assert.equal(modelStatusText(), '默认模型，可以直接开始')
  assert.match(content, /modelMode: "default"/)
  assert.doesNotMatch(content, /REPLY_PROVIDER_ORDER|replyProviders|validDeepSeekApiKey|aiKeySaved|nasSecretAvailable/)
  assert.deepEqual({ ...background.resolveModelConfig({}) }, { mode: 'default', ready: true, baseUrl: '', model: '', apiKey: '', label: '默认模型' })
})

test('legacy provider keys fall back to the default model instead of a provider chain', () => {
  const config = background.resolveModelConfig({ apiKey: 'sk-12345678', baiKey: 'sk-abcdefgh', replyProviders: ['deepseek', 'bai', 'nas'] })
  assert.equal(config.mode, 'default')
  assert.equal(config.ready, true)
})

test('custom model needs an endpoint and a model name; the key is optional', () => {
  assert.equal(background.resolveModelConfig({ modelMode: 'custom' }).ready, false)
  assert.equal(background.resolveModelConfig({ modelMode: 'custom', customBaseUrl: 'api.example.com', customModel: 'm' }).ready, false)
  const config = background.resolveModelConfig({ modelMode: 'custom', customBaseUrl: 'https://api.example.com/v1/chat/completions', customModel: 'qwen' })
  assert.equal(config.ready, true)
  assert.equal(config.baseUrl, 'https://api.example.com/v1')
  assert.equal(config.apiKey, '')
  assert.equal(config.label, 'qwen')
  assert.equal(background.normalizeModelBaseUrl('http://localhost:11434/v1/'), 'http://localhost:11434/v1')
})

test('the model form refuses an unfinished custom model and accepts the default', async () => {
  const content = await contentPromise
  const fields = { '[data-xrc-custom-base-url]': '', '[data-xrc-custom-model]': '', '[data-xrc-custom-api-key]': '' }
  let mode = 'custom'
  const panel = { querySelector(selector) {
    if (selector === '[data-xrc-model-mode]:checked') return { value: mode }
    return selector in fields ? { value: fields[selector] } : null
  } }
  const { readModelForm, modelFormError } = modelHelpers(content, { state: {} })
  assert.equal(modelFormError(readModelForm(panel)), '请填写自定义模型的接口地址')
  fields['[data-xrc-custom-base-url]'] = 'api.example.com'
  assert.equal(modelFormError(readModelForm(panel)), '接口地址需要以 http:// 或 https:// 开头')
  fields['[data-xrc-custom-base-url]'] = 'https://api.example.com/v1'
  assert.equal(modelFormError(readModelForm(panel)), '请填写模型名')
  fields['[data-xrc-custom-model]'] = 'gpt-4o-mini'
  assert.equal(modelFormError(readModelForm(panel)), '')
  mode = 'default'
  fields['[data-xrc-custom-base-url]'] = ''
  assert.equal(modelFormError(readModelForm(panel)), '')
})

test('loading settings restores the saved custom model', async () => {
  const chrome = { storage: { local: { get: async () => ({ xrcAiSettings: { modelMode: 'custom', customBaseUrl: 'https://api.example.com/v1', customModel: 'qwen', customApiKey: 'k' } }) } } }
  const state = { replyMode: 'ai', aiSettingsStatus: 'loading', modelMode: 'default' }
  const { loadAiSettings } = modelLoader(await contentPromise, { chrome, globalThis: { chrome }, state })
  await loadAiSettings()
  assert.equal(state.aiSettingsStatus, 'ready')
  assert.equal(state.modelMode, 'custom')
  assert.equal(state.customModel, 'qwen')
  assert.equal(state.aiStatus, '自定义模型 qwen，可以直接开始')
})

test('model settings stop waiting when storage does not answer', async () => {
  const chrome = { storage: { local: { get: () => new Promise(() => {}) } } }
  const state = { replyMode: 'ai', aiSettingsStatus: 'loading', modelMode: 'default' }
  const { loadAiSettings } = modelLoader(await contentPromise, { chrome, globalThis: { chrome }, state })
  const started = Date.now()
  await loadAiSettings()
  assert.ok(Date.now() - started < 4000)
  assert.equal(state.aiSettingsStatus, 'ready')
})
