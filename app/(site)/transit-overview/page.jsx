import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { createRichPageMetadata } from '../../../lib/site/richPageSeo'
import RichPageJsonLd from '../components/RichPageJsonLd'
import TransitOverviewClient from './TransitOverviewClient'

export const dynamic = 'force-static'

export const metadata = createRichPageMetadata('transit-overview')

async function readTransitJson(name) {
  const filePath = path.join(process.cwd(), 'public/data/transit', name)
  return JSON.parse(await readFile(filePath, 'utf8'))
}

export default async function TransitOverviewPage() {
  const [manifest, summary, coreSitesPayload] = await Promise.all([
    readTransitJson('manifest.json'),
    readTransitJson('summary.json'),
    readTransitJson('core-sites.json'),
  ])

  return (
    <>
      <RichPageJsonLd pageId="transit-overview" />
      <TransitOverviewClient
        manifest={manifest}
        summary={summary}
        coreSites={coreSitesPayload.items || []}
      />
    </>
  )
}