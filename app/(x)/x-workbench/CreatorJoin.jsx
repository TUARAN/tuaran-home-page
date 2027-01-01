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
  const subject = '申请加入大互动智能体' + (platform ? ' · ' + platform : '')
  const body = [
    '你好，我想了解大互动智能体的接入方式。',
    '使用平台：' + platform,
    '内容方向：',
    '想通过插件解决的问题或尝试的收益方式：',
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
        <IconMessageCircle size={18} aria-hidden="true" />联系站长加入
      </a>
      <dialog ref={dialog} className={s.dialog} aria-labelledby={titleId}>
        <div className={s.heading}>
          <h2 id={titleId}>加入大互动智能体</h2>
          <button type="button" className={s.close} onClick={() => dialog.current.close()} aria-label="关闭联系方式">
            <IconX size={20} aria-hidden="true" />
          </button>
        </div>
        <p>微信扫码或发邮件给站长，请注明「大互动{platform ? ' · ' + platform : ''}」，说说你在哪个平台创作、写什么，以及想尝试的收益方式。</p>
        <div className={s.contact}>
          <Image unoptimized src={WECHAT_CONTACT.qr} alt={WECHAT_CONTACT.qrAlt} width={166} height={166} />
          <WeChatContact className={s.copy} />
          <a href={email}><IconMail size={16} aria-hidden="true" />{EMAIL_CONTACT.value}</a>
        </div>
        <p className={s.note}>站长会和你确认适用的平台和安装方式。请在自己的浏览器登录，勿发送密码、验证码或密钥。</p>
      </dialog>
    </>
  )
}
