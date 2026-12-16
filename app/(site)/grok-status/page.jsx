import { createRichPageMetadata } from '../../../lib/site/richPageSeo'
import RichPageJsonLd from '../components/RichPageJsonLd'
import GrokStatusClient from './GrokStatusClient'

export const dynamic = 'force-static'

export const metadata = createRichPageMetadata('grok-status')

export default function GrokStatusPage() {
  return (
    <>
      <RichPageJsonLd pageId="grok-status" />
      <GrokStatusClient />
    </>
  )
}