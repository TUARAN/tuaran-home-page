import JsonLd from '../../components/JsonLd'
import Product from '../_audit/Product'

const title = '东尼GEO · GEO 检测工具'
const description = '检测文章的 AI 引用就绪度，按平台和问题核对回答中的原文链接。'

export const metadata = {
  title,
  description,
  openGraph: { title, description, url: '/tools/tony-geo', type: 'website' },
  alternates: { canonical: '/tools/tony-geo' },
}

export default function Page() {
  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: '东尼GEO',
        url: 'https://2aran.com/tools/tony-geo',
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        inLanguage: 'zh-CN',
        description,
      }} />
      <Product mode="geo" />
    </>
  )
}
