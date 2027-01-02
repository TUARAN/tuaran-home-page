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
          <p>假如你是摄影师，咖啡店老板问你：“拍一套菜单多少钱？”你大概会先问他拍几道菜，什么时候要。</p>
          <p>我想请你往前翻两句。老板怎么知道你会拍？也许他问过一回“咖啡怎么拍得亮一点”，你给他看了两张图，两张都在窗边拍，第二张只在杯子旁多立了一张白纸。他记住你了。</p>
          <p><strong>我喜欢这样的自我介绍。对方先见识了你的本事，才问你接不接活儿。</strong></p>
          <p>大互动智能体能帮你在几个平台上排班、参与讨论、跟进回复。你来判断谁需要帮忙，什么时候值得拿出一件作品，哪一单愿意接。</p>
          <p>想拿平台创作者收益，咱们也可以一起看看你的账号能参与哪些计划，哪些作品计入了结算。带件你最得意的作品来聊聊吧。</p>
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
