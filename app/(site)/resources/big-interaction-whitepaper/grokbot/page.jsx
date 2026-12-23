export const metadata = {
  title: '大互动理论 · Grokbot 秘籍',
  alternates: { canonical: 'https://x.2aran.com/theory' },
  robots: { index: false, follow: true },
}

// 旧地址只做跳转，保持纯静态：edge + redirect() 会多打包约 0.16 MiB 的边缘函数，
// 客户端组件会写进每个边缘函数的清单，两者都会推高公开站 Worker 体积。
export default function GrokbotPage() {
  return (
    <>
      <meta httpEquiv="refresh" content="0;url=/theory#grokbot" />
      <p>Grokbot 秘籍已并入《大互动理论》。<a href="https://x.2aran.com/theory#grokbot">阅读 Grokbot 秘籍</a></p>
    </>
  )
}
