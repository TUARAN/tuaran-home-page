import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { createRichPageMetadata } from '../../../lib/site/richPageSeo'
import RichPageJsonLd from '../components/RichPageJsonLd'
import Dashboard from './Dashboard'

export const dynamic = 'force-static'
export const metadata = createRichPageMetadata('branch-evolution')

export default async function BranchEvolutionPage() {
  const data = JSON.parse(await readFile(path.join(process.cwd(), 'public/data/iteration-history.json'), 'utf8'))
  const snapshot = JSON.parse(await readFile(path.join(process.cwd(), 'public/data/git-branch-evolution.json'), 'utf8'))
  return (
    <>
      <RichPageJsonLd pageId="branch-evolution" />
      <Dashboard data={data} snapshot={snapshot} />
    </>
  )
}
