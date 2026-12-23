/** @type {import('next').NextConfig} */
const path = require('path')

const webLlmHeaders = [
  {
    key: 'Cross-Origin-Embedder-Policy',
    value: 'credentialless',
  },
  {
    key: 'Cross-Origin-Opener-Policy',
    value: 'same-origin',
  },
]

// Nextra 注册了一条不带 resourceQuery 条件的 .md/.mdx loader 规则，会和本站
// `*.md?raw` 的 asset/source 规则同时命中：MDX 编译器先把文档编译成 JS，
// asset/source 再把编译结果当字符串导出，后台文档页就显示成一段 JS 源码。
// Nextra 在自己的 webpack 包装器里先 push 规则，再调用本配置的 webpack，
// 因此这里能把 `?raw` 从它的规则中排除，让 ?raw 导入拿到文档原文。
function excludeRawQueryFromNextraMarkdown(rules) {
  for (const rule of rules || []) {
    if (!rule || !Array.isArray(rule.oneOf)) continue
    const usesNextraLoader = rule.oneOf.some((branch) =>
      Array.isArray(branch?.use) && branch.use.some((entry) =>
        entry && typeof entry.loader === 'string' && entry.loader.includes('nextra'),
      ),
    )
    if (!usesNextraLoader) continue
    rule.resourceQuery = { not: /^\?raw$/ }
  }
}

const nextConfig = {
  reactStrictMode: true,
  // 隔离构建用 NEXT_DIST_DIR=.next-<name>。验证结束后跑 npm run clean:next-dist，只删 .next-*，保留默认 .next。
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: ['@huggingface/transformers'],
  webpack: (config, { isServer, nextRuntime }) => {
    excludeRawQueryFromNextraMarkdown(config.module.rules)
    // Static pages keep their build-time data. Edge functions load catalog data from ASSETS/D1.
    if (nextRuntime === 'edge') {
      // PPT export runs only after a browser click; its Node dependencies cannot enter Edge SSR.
      config.resolve.alias = { ...config.resolve.alias, 'pptxgenjs$': false }
      const webpack = require('webpack')
      // RoundtableStage loads the WebGL scene in useEffect, after checking the browser's canvas.
      config.plugins.push(new webpack.IgnorePlugin({
        resourceRegExp: /^\.\/tableScene(?:\.js)?$/,
        contextRegExp: /[\\/]big-interaction-whitepaper[\\/]roundtable$/,
      }))
      config.plugins.push(new webpack.NormalModuleReplacementPlugin(/(?:^|\/)contentPipeline(?:\.js)?$/, (resource) => {
        resource.request = path.resolve(__dirname, 'lib/content/contentPipelineRuntime.js')
      }))
    }
    // 后台路线图与体检记录直接读取文档正本，构建时内联，不依赖 Edge 文件系统。
    config.module.rules.push({
      test: /(?:seo-geo-growth-roadmap|ui-ux-audit-roadmap|site-health-audit|cloudflare-usage-incidents|site-design-language|loading-motion-system|resource-book-reader|branch-management|annual-review-2026)\.md$/,
      include: [path.resolve(__dirname, 'docs')],
      resourceQuery: /^\?raw$/,
      type: 'asset/source',
    })
    config.resolve.alias = {
      ...config.resolve.alias,
      'transformers-web-runtime$': path.resolve(
        __dirname,
        'node_modules/@huggingface/transformers/dist/transformers.web.js',
      ),
    }
    if (!isServer) {
      // Next 默认会解析到 transformers.node.mjs，浏览器端必须用 web 构建
      config.resolve.alias = {
        ...config.resolve.alias,
        '@huggingface/transformers$': path.resolve(
          __dirname,
          'node_modules/@huggingface/transformers/dist/transformers.web.js',
        ),
      }
      config.resolve.conditionNames = ['browser', 'import', 'require', 'default']
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        path: false,
        crypto: false,
      }
      config.experiments = {
        ...config.experiments,
        asyncWebAssembly: true,
      }
      config.module.rules.push({
        test: /\.wasm$/,
        oneOf: [
          {
            // onnxruntime-web 的 asyncify 包约 26.8 MiB，超过 Cloudflare Pages 单文件 25 MiB。
            // transformers 运行时改从 jsDelivr 加载同一文件，不必写进静态产物。
            test: /ort-wasm-simd-threaded\.asyncify\.wasm$/,
            type: 'asset/resource',
            generator: { emit: false },
          },
          { type: 'asset/resource' },
        ],
      })
      // pptxgenjs 在浏览器构建时仍会出现 import('node:fs') / import('node:https')
      // 的字面量动态导入；用 NormalModuleReplacementPlugin 把它们重写到空模块。
      const webpack = require('webpack')
      config.plugins = config.plugins || []
      config.plugins.push(
        new webpack.NormalModuleReplacementPlugin(/^node:(fs|https|os|path)$/, (resource) => {
          resource.request = path.resolve(__dirname, 'lib/db/empty-module.js')
        }),
      )
    }
    return config
  },
  async headers() {
    return [
      {
        source: '/admin/blogger-eye',
        headers: [
          {
            key: 'Permissions-Policy',
            value: 'loopback-network=(self)',
          },
        ],
      },
      {
        source: '/web-llm',
        headers: webLlmHeaders,
      },
      {
        source: '/web-llm/:path*',
        headers: webLlmHeaders,
      },
      {
        source: '/web-llm/embed/:path*',
        headers: webLlmHeaders,
      },
    ]
  },
  async rewrites() {
    return [
      { source: '/sitemap.xml', destination: '/discovery/sitemap' },
      { source: '/rss.xml', destination: '/discovery/rss' },
    ]
  },
  async redirects() {
    return [
      { source: '/gpt/go', destination: 'https://xiaoyaoshijie.com/r/E14D31', permanent: false },
      { source: '/checkin/publishing', destination: '/checkin', permanent: false },
      { source: '/checkin/publishing/:path*', destination: '/checkin', permanent: false },
      {
        source: '/tools/syncblog-publisher',
        destination: '/tools/aran-distributor',
        permanent: true,
      },
      {
        source: '/publications',
        destination: '/resources/books',
        permanent: true,
      },
      {
        source: '/topics/frontend-cloud',
        destination: '/topics/architecture-cloud',
        permanent: true,
      },
      {
        source: '/site',
        destination: '/help#about-site',
        permanent: true,
      },
      {
        source: '/map',
        destination: '/help#site-map',
        permanent: true,
      },
      {
        source: '/privacy',
        destination: '/help#privacy',
        permanent: true,
      },
      {
        // 「智慧边界」已从资源库迁移到多维页面
        source: '/resources/wisdom-frontier',
        destination: '/wisdom-frontier',
        permanent: true,
      },
      {
        // 原「X 互关清理助手」已并入 X 大互动智能体
        source: '/resources/x-mutual-cleaner-extension',
        destination: '/resources/x-reply-clipboard-extension',
        permanent: true,
      },
      {
        // 原「X Article 自动发布」已并入X 大互动智能体的发帖任务「站长转发」
        source: '/resources/x-article-autopublisher-extension',
        destination: '/resources/x-reply-clipboard-extension/docs#site-forward',
        permanent: true,
      },
      {
        source: '/resources/x-clipboard-phrase',
        destination: '/tools',
        permanent: true,
      },
      {
        // 《币安人生》入口直接进入第一篇正文，旧章节路径收口到资源页
        source: '/resources/cz-memoirs/00-recommendations',
        destination: '/resources/cz-memoirs',
        permanent: true,
      },
      {
        // 《置身团内》原独立资料页已并入「置身 X 内」合集页
        source: '/resources/shen-zhi-tuan-nei',
        destination: '/resources/shen-zhi-ding-nei#tuan-nei',
        permanent: true,
      },
      {
        // 张居正调研已升级为专题工程页 /zhang-juzheng-book
        source: '/articles/research/topics/zhang-juzheng-book-project',
        destination: '/zhang-juzheng-book',
        permanent: true,
      },
      {
        // VibeCafé 调研从公司调研改为事项调研 · 产品
        source: '/articles/research/companies/vibecafe',
        destination: '/articles/research/topics/vibecafe',
        permanent: true,
      },
      {
        // 「腾讯八爪鱼」名实核对已改写为数阔「八爪鱼」专题
        source: '/articles/research/topics/tencent-bajiaoyu',
        destination: '/articles/research/topics/bazhuayu',
        permanent: true,
      },
      {
        source: '/articles/research/topics/2026-11-17-tencent-bajiaoyu',
        destination: '/articles/research/topics/bazhuayu',
        permanent: true,
      },
      {
        source: '/articles/tencent-bajiaoyu',
        destination: '/articles/research/topics/bazhuayu',
        permanent: true,
      },
      {
        source: '/articles/2026-11-17-tencent-bajiaoyu',
        destination: '/articles/research/topics/bazhuayu',
        permanent: true,
      },
      {
        // Codex 学习链接帖归档从事项调研调整为资源收集页
        source: '/articles/research/topics/codex-learning-resource-map-yichen',
        destination: '/resources/codex-learning-resource-map-yichen',
        permanent: true,
      },
      {
        source: '/articles/research/topics/2026-06-29-codex-learning-resource-map-yichen',
        destination: '/resources/codex-learning-resource-map-yichen',
        permanent: true,
      },
      {
        // /weekly 是历史路由，统一归入 /diary 持续更新
        source: '/weekly',
        destination: '/diary',
        permanent: true,
      },
      {
        source: '/downloads',
        destination: '/tools#downloads',
        permanent: true,
      },
      {
        source: '/browser-extensions',
        destination: '/tools#browser-extensions',
        permanent: true,
      },
      {
        source: '/desktop-apps',
        destination: '/tools#desktop-apps',
        permanent: true,
      },
      {
        // /bookmarks/people 已收敛为 /articles?tab=people 的人物调研
        source: '/bookmarks/people',
        destination: '/articles?tab=people',
        permanent: true,
      },
      {
        source: '/reading/biography',
        destination: '/reading?tab=biography',
        permanent: true,
      },
      {
        source: '/reading/psychology',
        destination: '/reading?tab=psychology',
        permanent: true,
      },
      {
        source: '/reading/sociology',
        destination: '/reading?tab=sociology',
        permanent: true,
      },
      {
        source: '/reading/wealth',
        destination: '/reading?tab=wealth',
        permanent: true,
      },
      {
        source: '/reading/history',
        destination: '/reading?tab=history',
        permanent: true,
      },
      {
        source: '/reading/philosophy',
        destination: '/reading?tab=philosophy',
        permanent: true,
      },
      {
        // D1 vs Supabase 两篇调研已合并为单篇双 tab
        source: '/articles/research/topics/cloudflare-d1-vs-supabase-vibe-coding',
        destination: '/articles/research/topics/cloudflare-d1-vs-supabase?v=cursor',
        permanent: true,
      },
      {
        source: '/articles/research/topics/2026-06-09-cloudflare-d1-vs-supabase-vibe-coding',
        destination: '/articles/research/topics/cloudflare-d1-vs-supabase?v=cursor',
        permanent: true,
      },
    ]
  },
  images: {
    // Migrated public media 302s to R2. `/_next/image` cannot follow those
    // redirects, so keep the optimizer off and let the browser load the original URL.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'wsrv.nl',
      },
      {
        protocol: 'https',
        hostname: 'p0-xtjj-private.juejin.cn',
      },
      {
        protocol: 'https',
        hostname: 'avatars.githubusercontent.com',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
    ],
  },
}

module.exports = require('nextra').default({})(nextConfig)
