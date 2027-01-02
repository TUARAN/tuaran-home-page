'use client'

import Image from 'next/image'
import { useId, useRef } from 'react'
import { IconMail, IconMessageCircle, IconX } from '@tabler/icons-react'

import WeChatContact from '../../(site)/components/WeChatContact'
import { EMAIL_CONTACT, WECHAT_CONTACT } from '../../../lib/site/contactChannels'
import u from './ui.module.css'
import s from './creatorJoin.module.css'

export default function CreatorJoin({ platform = '' }) {
  const dialog = useRef(null)
  const titleId = useId()
  const subject = '想一起试试大互动智能体' + (platform ? ' · ' + platform : '')
  const body = [
    '阿燃你好，我想试试大互动智能体。',
    '使用平台：' + platform,
    '我的作品或服务：',
    '我想认识的客户或读者：',
    '想聊的问题（获客、推广自己或平台创作者收益）：',
  ].join('\r\n')
  const email = EMAIL_CONTACT.href + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body)

  function openContact(event) {
    // 无脚本或浏览器不支持 dialog 时，链接仍可直接打开邮件草稿。
    if (!dialog.current?.showModal) return
    event.preventDefault()
    dialog.current.showModal()
  }

  return (
    <>
      <a className={`${u.btn} ${u.primary} ${s.trigger}`} href={email} onClick={openContact} aria-haspopup="dialog">
        <IconMessageCircle size={18} aria-hidden="true" />和站长聊聊
      </a>
      <dialog ref={dialog} className={s.dialog} aria-labelledby={titleId}>
        <div className={s.heading}>
          <h2 id={titleId}>聊聊你的作品和客户</h2>
          <button type="button" className={s.close} onClick={() => dialog.current.close()} aria-label="关闭联系方式">
            <IconX size={20} aria-hidden="true" />
          </button>
        </div>
        <p>我是阿燃。{platform ? `你在 ${platform} 上做什么？` : '你在哪个平台做什么？'} 发一件作品，告诉我你想接哪类单子，或想了解哪个平台的创作者收益。咱们一起挑一条值得回的评论，试试怎么介绍你的本事。</p>
        <div className={s.contact}>
          <Image unoptimized src={WECHAT_CONTACT.qr} alt={WECHAT_CONTACT.qrAlt} width={166} height={166} />
          <WeChatContact className={s.copy} />
          <a href={email}><IconMail size={16} aria-hidden="true" />{EMAIL_CONTACT.value}</a>
        </div>
        <p className={s.note}>我会和你确认插件的安装方式。请在自己的浏览器里登录，不要发送密码、验证码或密钥。</p>
      </dialog>
    </>
  )
}
