import { createRichPageJsonLd } from '../../../lib/site/richPageSeo'
import JsonLd from './JsonLd'

export default function RichPageJsonLd({ pageId }) {
  return <JsonLd id={`rich-page-jsonld-${pageId}`} data={createRichPageJsonLd(pageId)} />
}
