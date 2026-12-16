import Image from 'next/image'

import { listOwnerCertificationsSorted, ownerCertificationFrame } from '../../../lib/site/ownerCertifications'

export default function OwnerCertifications() {
  const certifications = listOwnerCertificationsSorted()
  const frame = ownerCertificationFrame(certifications)

  return (
    <section id="certifications" className="scroll-mt-20 border-t border-[#1c2a3c]" aria-label="职业认证">
      <div className="mx-auto w-full max-w-[1120px] px-4 py-8">
        <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#5cd6c8]">
          Credentials · 职业认证
        </p>
        <h2 className="mt-2 border-b-0 pb-0 font-mono text-[20px] font-bold leading-8 text-[#e2ecf6] sm:text-[24px]">
          站长持有的职业认证
        </h2>
        <p className="mt-2 max-w-[760px] text-[13.5px] leading-7 text-[#9aabc0]">
          涂阿燃本人持有的职业认证。对外展示时，证书编号中间几位和验证二维码已隐藏，姓名与有效期仍可阅读。
        </p>
        <ul className="mt-6 grid gap-4 md:grid-cols-3">
          {certifications.map((item) => (
            <li key={item.id} id={item.id} className="scroll-mt-24">
              <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#1d2c3e] bg-[#0a1018]/65">
                <a
                  href={item.image}
                  target="_blank"
                  rel="noreferrer"
                  className="relative block overflow-hidden bg-[#faf9f7]"
                  style={{ aspectRatio: `${frame.width} / ${frame.height}` }}
                >
                  <Image
                    src={item.image}
                    alt={item.imageAlt}
                    fill
                    sizes="(min-width: 768px) 360px, 100vw"
                    className="object-contain"
                  />
                </a>
                <div className="flex flex-1 flex-col gap-2 px-4 py-4">
                  <time dateTime={item.date} className="font-mono text-[11px] text-[#5f7088]">
                    {item.dateLabel}
                  </time>
                  <h3 className="text-[15px] font-semibold leading-snug text-[#e2ecf6]">{item.name}</h3>
                  <p className="text-[12px] text-[#7f93ab]">
                    {item.org}
                    <br />
                    {item.note}
                  </p>
                  <p className="text-[13px] leading-6 text-[#9aabc0]">{item.summary}</p>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
