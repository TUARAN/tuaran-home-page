import { editions, RESUME_CANONICAL, RESUME_DESCRIPTION, RESUME_PATH, RESUME_TITLE } from '../../../../lib/site/resume'
import Resume, { resumePerson } from './Resume'

export const dynamic = 'force-static'

export const metadata = {
  title: RESUME_TITLE,
  description: RESUME_DESCRIPTION,
  alternates: { canonical: RESUME_PATH },
  openGraph: { title: RESUME_TITLE, description: RESUME_DESCRIPTION, url: RESUME_CANONICAL, type: 'profile' },
}

export default function ResumePage() {
  return (
    <Resume edition="apply" title={metadata.title} description={metadata.description}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(resumePerson(editions.apply)).replace(/</g, '\\u003c') }}
      />
    </Resume>
  )
}
