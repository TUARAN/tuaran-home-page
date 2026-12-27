'use client'

import { useEffect, useRef } from 'react'
import { mount } from '../../../../lib/admin/taskPool/panel.mjs'

export default function Pool({ onTasks }) {
  const host = useRef(null)
  useEffect(() => mount(host.current, false, onTasks), [onTasks])
  return <div ref={host} />
}
