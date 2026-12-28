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
          <p>花了几个晚上写完一篇文章，发出去，刷新了好几次，还是没人说话。要是你也有过这样的时刻，我想请你试试，先去做一回别人的读者。</p>
          <p>比如，有人写了篇教程，你照着做，到第三步卡住了。后来你换了个设置，终于跑通了。回去告诉他，你改了哪里。也许他会补上一张图，也许你们聊着聊着，发现还有个更简单的办法。</p>
          <p><strong>主动走出去，真诚地回应，再把学到的东西带回自己的创作。</strong>这就是我说的大互动。</p>
          <p>大互动智能体能帮你发现值得读的作品，按你的安排参与交流，记下哪些话有了回应。过些日子翻翻记录，读者反复追问的那一步，或许就值得你专门写一篇。</p>
          <p>想和谁深聊，愿意为哪句话改稿，主意都在你。对方没回，也给彼此留点空。累了就喝口水，睡个好觉。</p>
          <p>愿你在创作的路上，既能被看见，也能遇到聊得来的朋友。</p>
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
