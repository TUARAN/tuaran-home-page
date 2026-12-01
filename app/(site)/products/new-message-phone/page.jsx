import MaintenanceNotice from '../../components/MaintenanceNotice'
import { MAINTENANCE_NOTICE } from '../../../../lib/content/maintenanceContent'
import { isMaintenancePathActive } from '../../../../lib/content/maintenanceRuntime'
import NewMessagePhoneContent, { PAGE_URL, title, description } from './NewMessagePhoneContent'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

const PAGE_PATH = '/products/new-message-phone'

export async function generateMetadata() {
  if (await isMaintenancePathActive(PAGE_PATH)) {
    return {
      title: MAINTENANCE_NOTICE,
      alternates: { canonical: PAGE_PATH },
      robots: { index: false, follow: false },
    }
  }
  return {
    title,
    description,
    keywords: ['新消息手机', '硬件平台应用', '富媒体消息', 'Chatbot', '智能体交互', '消息即服务'],
    alternates: { canonical: PAGE_PATH },
    openGraph: { title, description, url: PAGE_URL, type: 'website' },
    twitter: { card: 'summary', title, description },
  }
}

export default async function NewMessagePhonePage() {
  if (await isMaintenancePathActive(PAGE_PATH)) return <MaintenanceNotice />
  return <NewMessagePhoneContent />
}
