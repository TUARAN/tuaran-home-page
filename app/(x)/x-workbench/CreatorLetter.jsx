'use client'

import { useEffect, useRef } from 'react'
import { IconMailOpened, IconX } from '@tabler/icons-react'
import s from './creatorLetter.module.css'

const SEEN = 'bigInteraction.creatorLetter.v1'
const reading = [
  ['查看详情', 'method'],
  ['迭代过程', 'history'],
  ['上手实践', 'quick-start'],
  ['效果复盘', 'review'],
]

export default function CreatorLetter() {
  const dialog = useRef(null)
  const trigger = useRef(null)
  const paper = useRef(null)

  function openLetter() {
    if (!dialog.current?.showModal || dialog.current.open) return
    dialog.current.showModal()
    try { window.sessionStorage.setItem(SEEN, '1') } catch { /* Reading works without storage. */ }
    paper.current.scrollTop = 0
    paper.current.focus({ preventScroll: true })
  }

  useEffect(() => {
    if (window.location.hash || new URLSearchParams(window.location.search).has('platform')) return
    try {
      if (window.sessionStorage.getItem(SEEN)) return
    } catch { /* Storage can be disabled. */ }
    openLetter()
  }, [])

  function onClose() {
    trigger.current?.focus({ preventScroll: true })
  }

  return (
    <>
      <button type="button" className={s.trigger} ref={trigger} aria-haspopup="dialog" onClick={openLetter}>
        <IconMailOpened size={18} aria-hidden="true" /> 给创作者的一封大互动书信
      </button>
      <dialog className={s.letter} ref={dialog} aria-labelledby="creator-letter-title" onClose={onClose}>
        <header className={s.header}>
          <span><IconMailOpened size={20} aria-hidden="true" /> 大互动智能体</span>
          <button type="button" className={s.close} aria-label="关闭书信" onClick={() => dialog.current.close()}>
            <IconX size={20} aria-hidden="true" />
          </button>
        </header>
        <article ref={paper} tabIndex={-1} className={s.paper}>
          <h2 id="creator-letter-title">给创作者的一封大互动书信</h2>
          <p>亲爱的创作者：</p>
          <p>咱俩要是都等着对方来打招呼，这辈子大概就这么错过去了。</p>
          <p>我在 X 上有个爱好，翻朋友的关注列表。一个我觉得有意思的人，他会关注谁？再顺着往里翻，经常能走到平常压根儿不会去的地方。</p>
          <p><strong>我想把这件事做大。认识更多原本遇不上的人，也别冷落了昨天还聊得挺投机的朋友。</strong></p>
          <p>大互动智能体能帮你在几个平台上排班，按各个账号的目标参与讨论、回复消息。至于哪句话说到你心坎上，哪件事你愿意花三个月跟人一起做，得你自己拿主意。</p>
          <p>你想认识一群什么样的人？有空来找我聊聊，说不定我就认识其中一位。</p>
          <p className={s.signature}>你的朋友<br /><strong>涂阿燃</strong></p>
        </article>
        <footer className={s.footer}>
          <nav aria-label="大互动延伸阅读">
            {reading.map(([label, id]) => <a key={id} href={`/theory#${id}`}>{label}</a>)}
          </nav>
          <button type="button" className={s.enter} onClick={() => dialog.current.close()}>进入工作台</button>
        </footer>
      </dialog>
    </>
  )
}
