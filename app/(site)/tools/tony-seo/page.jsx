import JsonLd from '../../components/JsonLd'
import Product from '../_audit/Product'

const title = '东尼SEO · SEO 检测工具'
const description = '检查网页标题、摘要、索引指令、图片和内外链，获取逐项修复建议。'

export const metadata = {
  title,
  description,
  openGraph: { title, description, url: '/tools/tony-seo', type: 'website' },
  alternates: { canonical: '/tools/tony-seo' },
}

export default function Page() {
  return (
    <>
      <JsonLd data={{
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: '东尼SEO',
        url: 'https://2aran.com/tools/tony-seo',
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        inLanguage: 'zh-CN',
        description,
      }} />
      <Product mode="seo" />
    </>
  )
}
