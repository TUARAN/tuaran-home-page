import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const juejin = require('../../tools/x-reply-clipboard-extension/juejin/core.js')
const xhs = require('../../tools/x-reply-clipboard-extension/xhs/background.js')
const extensionDir = new URL('../../tools/x-reply-clipboard-extension/', import.meta.url)

test('掘金沸点像随口说一句，去掉套话与凑字数的观察尾句', async () => {
  const source = await readFile(new URL('juejin/background.js', extensionDir), 'utf8')
  assert.match(source, /const PIN_PROMPT = \[/)
  assert.match(source, /const PIN_SHAPE_HINTS = \[/)
  assert.match(source, /不要固定写成“先一句事实摘要，空行，再补一句点评或感慨”的两段式/)
  assert.match(source, /不要写得中规中矩或像摘要稿/)
  assert.match(source, /没有素材明确指出的内容就不要说/)
  assert.match(source, /这画面挺有意思/)
  assert.match(source, /标题算是把态度摆出来了/)
  assert.match(source, /禁止假对比/)
  for (const phrase of ['有待观察', '仍需更多信息', '目前只能确认', '具体效果如何', '从标题看']) {
    assert.match(source, new RegExp(phrase))
  }
  assert.match(source, /正文约 12～100 字/)
  const body = '有报道指出，AI 正在改动人类原创的设计，并且让不少人感到愤怒。报道提到节日贺卡、Canva 和 Vistaprint 等场景。'
  const raw = `${body}目前只能确认存在“惹怒用户”这一现象，具体改动方式与用户诉求仍待更多信息。`
  assert.equal(juejin.stripPinFiller(raw), body)
  assert.equal(juejin.cleanGenerated(JSON.stringify({ title: '测试', body: raw, sourceUrl: 'https://example.com/news' }), 'pin').body, body)
  const verbose = '一位开发者记录了自己借助 AI 助手规划并执行日本旅行的经历。文章标题直白地点出主题，内容应涉及行程安排、信息查询等旅途中的实际使用场景。\n\n这类个人实践记录的价值在于展示 AI 助手能承担多少工作，而非停留在单次问答的演示。不过具体效果如何、哪些环节真正省心，仍需看原文细节才能判断。'
  assert.equal(juejin.stripPinFiller(verbose), '一位开发者记录了自己借助 AI 助手规划并执行日本旅行的经历。')
  assert.equal(juejin.stripPinFiller('报道称，不少网站屏蔽 AI 爬虫。\n\n一边是训练模型，一边是屏蔽爬虫，这画面挺有意思。'), '报道称，不少网站屏蔽 AI 爬虫。')
  assert.equal(juejin.cleanGenerated(JSON.stringify({ title: '短沸点', body: '一句短沸点也够了。', sourceUrl: 'https://example.com/news' }), 'pin').body, '一句短沸点也够了。')
  const single = '有开发者分享了新的人工智能教学资源，目标是帮助教师更方便地准备课程。项目尝试让课堂直接使用现成材料，但具体效果仍需要结合教学场景检验。开放获取降低了尝试门槛，也给教师留下了自行调整内容的空间。'
  assert.equal(juejin.cleanGenerated(JSON.stringify({ title: '教学资源', body: single, sourceUrl: 'https://example.com/news' }), 'pin').body, single)
  assert.equal(juejin.formatPinBody('第一段。\n第二段。'), '第一段。\n\n第二段。')
})

test('小红书评论提示词和清洗都去掉「不是 A 而是 B」，并参考 X 的自然网感', () => {
  assert.match(xhs.COMMENT_SYSTEM_PROMPT, /风格参考 X 上自然的回帖/)
  assert.match(xhs.COMMENT_SYSTEM_PROMPT, /短小精悍、一针见血，口语、有网感/)
  assert.match(xhs.COMMENT_SYSTEM_PROMPT, /不是 A 而是 B/)
  assert.match(xhs.COMMENT_SYSTEM_PROMPT, /假对比/)
  assert.match(xhs.COMMENT_SYSTEM_PROMPT, /不要写成客观摘要、客服回复或小作文/)
  assert.equal(xhs.cleanComment('评论：这不是简单改版，而是客户在用脚投票。'), '客户在用脚投票。')
  assert.equal(xhs.cleanComment('这并不是 A，是 B。'), 'B。')
  assert.equal(xhs.cleanComment('这不是A而是B，确实如此'), 'B，确实如此')
  assert.equal(xhs.cleanComment('opus 5.5 更耐用'), 'opus 5.5 更耐用')
})


test('掘金评论增加多种形式提示，避免固定判断加补充的两段式', async () => {
  const source = await readFile(new URL('juejin/background.js', extensionDir), 'utf8')
  assert.match(source, /const JUEJIN_COMMENT_FORM_HINTS = \[/)
  assert.match(source, /function juejinCommentFormHint\(seed\)/)
  for (const hint of ['这次尽量短', '只接正文或沸点里的一个具体细节', '像顺手回帖', '直接从你的判断', '长度随内容', '一个具体场景或实际影响']) {
    assert.match(source, new RegExp(hint))
  }
  assert.match(source, /不要固定写成“先一句判断，逗号后再补一句”的两段式/)
  assert.match(source, /别固定先评价再补充/)
  assert.match(source, /简短的一个短句或随口反应也可以/)
  assert.doesNotMatch(source, /围绕一个具体做法补充正文没讲的适用条件/)
})
