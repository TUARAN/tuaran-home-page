import {
  editions, resumeCertifications, resumeContacts, resumeEducation,
  resumeExperience, resumeProfile, resumeSameAs,
} from '../../../../lib/site/resume'
import ResumeToolbar from './ResumeToolbar'

function Bullets({ items }) {
  return (
    <ul className="list-disc space-y-1 pl-5 marker:text-slate-500 print:space-y-0">
      {items.map(item => <li key={item}>{item}</li>)}
    </ul>
  )
}

export function resumePerson({ path, skills }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: resumeProfile.name,
    url: 'https://2aran.com' + path,
    sameAs: resumeSameAs,
    jobTitle: resumeExperience[0].title,
    knowsAbout: skills,
  }
}

export default function Resume({ edition, title, description, children }) {
  const { role, path, skills, duties, projects, extra } = editions[edition]
  return (
    <main className="resume-page min-h-screen pb-8 print:min-h-0 print:pb-0">
      {children}
      <header className="resume-chrome mx-auto max-w-[840px] px-4 py-4">
        <ResumeToolbar edition={edition} url={path} title={title} text={description} />
      </header>
      <article className="resume-paper mx-auto max-w-[840px] bg-white px-5 py-8 text-[15px] leading-relaxed text-slate-900 sm:px-14 sm:py-12">
        <h1 className="text-3xl font-bold">{resumeProfile.name}</h1>
        <p className="mt-2 font-semibold">求职意向　{role}</p>
        <div className="mt-1 flex flex-wrap gap-x-5 text-sm text-slate-700">
          <span>{resumeProfile.location}</span>
          {resumeContacts.filter(item => ['邮箱', '微信', 'GitHub'].includes(item.label)).map(item => (
            item.href ? <a key={item.label} href={item.href}>{item.value}</a> : <span key={item.label}>{item.label} {item.value}</span>
          ))}
        </div>
        <h2>专业技能</h2>
        <Bullets items={skills} />
        <h2>工作经历</h2>
        {resumeExperience.map((job, index) => (
          <section key={job.org}>
            <h3 className="flex flex-wrap gap-x-5 sm:grid sm:grid-cols-[1fr_1.4fr_1.4fr]">
              <span>{job.period}</span><span>{job.org}</span><span>{job.title}</span>
            </h3>
            {duties[index] && <p>{duties[index]}</p>}
          </section>
        ))}
        <h2>项目经历</h2>
        {projects.map(project => (
          <section key={project.title}>
            <h3>{project.title}</h3>
            <Bullets items={project.bullets} />
          </section>
        ))}
        {extra && (
          <section>
            <h2>{extra.title}</h2>
            <h3>{extra.heading}</h3>
            <Bullets items={extra.bullets} />
          </section>
        )}
        <h2>教育背景与认证</h2>
        {resumeEducation.map(item => <p key={item.school}>{item.school}　　{item.degree}　　{item.period}</p>)}
        <p>{resumeCertifications.filter(item => item.featured).map(item => item.name).join('　｜　')}</p>
      </article>
    </main>
  )
}
