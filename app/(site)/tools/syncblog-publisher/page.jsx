import { redirect } from 'next/navigation'

/** 旧「AI 分发大师」介绍页 → 东尼分发 Skill */
export default function SyncblogPublisherLegacyPage() {
  redirect('/tools/aran-distributor')
}