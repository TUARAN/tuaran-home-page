'use client'

import Image from 'next/image'
import Link from 'next/link'

import { CONTACT_PAGE_PATH, WECHAT_CONTACT } from '../../../lib/site/contactChannels'
import WeChatContact from './WeChatContact'

const SCENE_COPY = {
  register: {
    title: '注册遇到问题？',
    body: '可加站长微信直接沟通：反馈报错信息、登录注册优化建议；说明情况后也可协助领取燃币。备注「注册 + 邮箱」便于核对。',
  },
  login: {
    title: '登录遇到问题？',
    body: '可加站长微信直接沟通：反馈报错信息、登录注册优化建议；说明情况后也可协助领取燃币。备注「登录 + 邮箱」便于核对。',
  },
}

export default function AuthErrorSupport({ scene = 'login' }) {
  const copy = SCENE_COPY[scene] || SCENE_COPY.login

  return (
    <aside
      className="rounded-xl border border-[#d5c4a8] bg-[#faf6ef] p-4 dark:border-[#3d4a38] dark:bg-[#161c18]"
      role="note"
      aria-label="站长微信协助"
    >
      <p className="mb-1 text-sm font-semibold text-[#5c4a32] dark:text-[#d4c4a8]">{copy.title}</p>
      <p className="mb-3 text-sm leading-6 text-[#65665d] dark:text-[#9aa6b6]">{copy.body}</p>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Image
          src={WECHAT_CONTACT.qr}
          alt={WECHAT_CONTACT.qrAlt}
          width={108}
          height={108}
          className="h-[108px] w-[108px] shrink-0 rounded-lg border border-[#e0d8c8] bg-white object-contain dark:border-[#344052]"
          unoptimized
        />
        <div className="flex min-w-0 flex-col items-start gap-2">
          <WeChatContact tone="site" className="!rounded-lg !text-sm" />
          <Link
            href={CONTACT_PAGE_PATH}
            className="text-sm font-medium text-[#8b5a1f] underline-offset-2 hover:underline dark:text-[#d7a85c]"
          >
            查看全部联系方式
          </Link>
        </div>
      </div>
    </aside>
  )
}