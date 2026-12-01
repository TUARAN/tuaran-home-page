import Link from 'next/link'

import JsonLd from '../../../components/JsonLd'
import PageContainer from '../../../components/PageContainer'
import { SITE_URL } from '../../../../../lib/site/richPageSeo'
import {
  RANBI_LEDGER_BSC,
  RANBI_ONCHAIN_ANCHOR_RECORD,
  RANBI_ONCHAIN_HASHPORT,
  RANBI_ONCHAIN_MANIFEST_GATEWAY,
  RANBI_ONCHAIN_RELEASE,
  RANBI_ONCHAIN_TAPE_MARKET,
  isRanbiLedgerOnchainLive,
  ranbiOnchainExplorerTx,
} from '../../../../../lib/markets/ranbiOnchainLedger'

export const dynamic = 'force-static'

const PAGE_TITLE = '燃币账本链上发布记录 · BNB Chain'
const PAGE_DESCRIPTION =
  '燃币公开账本摘要通过 TapeKit SiteRegistry.putFile 写入 BNB Smart Chain。链上保存快照哈希与转账摘要，完整消耗记录可在站内 JSON 复核。'

export const metadata = {
  title: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  alternates: { canonical: '/ranbi/ledger/onchain' },
  openGraph: {
    title: PAGE_TITLE,
    description: PAGE_DESCRIPTION,
    url: '/ranbi/ledger/onchain',
    type: 'website',
  },
}

const pageJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'WebPage',
  name: PAGE_TITLE,
  description: PAGE_DESCRIPTION,
  url: `${SITE_URL}/ranbi/ledger/onchain`,
}

export default function RanbiLedgerOnchainPage() {
  const live = isRanbiLedgerOnchainLive()
  const txHref = ranbiOnchainExplorerTx(RANBI_ONCHAIN_RELEASE.transactionHash)

  return (
    <PageContainer width="narrow" className="py-12">
      <JsonLd data={pageJsonLd} />
      <header className="mb-8 border-b border-[var(--site-line)] pb-6">
        <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-[#fbf3df] px-3 py-1 text-[11px] font-bold uppercase tracking-[0.12em] text-[#7a5b1e] dark:bg-amber-950/30 dark:text-amber-200">
          Ranbi · BNB Chain
        </div>
        <h1 className="font-serif text-[32px] leading-tight tracking-wide text-[var(--site-ink)] md:text-[38px]">
          燃币账本链上发布记录
        </h1>
        <p className="mt-3 text-[14px] leading-7 text-[var(--site-muted)]">
          与{' '}
          <Link href="/tapeout-xiangqi" className="underline underline-offset-2">
            链上中国象棋
          </Link>{' '}
          相同：使用 TapeOut / TapeKit 在 BNB Smart Chain 上写入静态 JSON。链上文件不含登录名或邮箱，只锚定公开账本摘要；每一笔消耗与转账的完整清单仍由{' '}
          <Link href="/ranbi/ledger" className="underline underline-offset-2">
            燃币公开账本
          </Link>{' '}
          提供。
        </p>
        <p className="mt-3 text-[13px] leading-6">
          <Link href="/ranbi/ledger" className="underline underline-offset-2">
            返回公开账本
          </Link>
          <span className="mx-2 text-[var(--site-muted)]">·</span>
          <Link href={RANBI_ONCHAIN_RELEASE.manifestHref} className="underline underline-offset-2">
            下载 manifest 副本（与链上字节一致）
          </Link>
          {live ? (
            <>
              <span className="mx-2 text-[var(--site-muted)]">·</span>
              <a href={RANBI_ONCHAIN_MANIFEST_GATEWAY} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                从 TapeKit 网关读取 ↗
              </a>
            </>
          ) : null}
        </p>
      </header>

      <section className="mb-10 rounded-2xl border border-[var(--site-line)] bg-[var(--site-panel)] p-5">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[var(--site-muted)]">发布状态</p>
        <p className="mt-2 font-serif text-xl text-[var(--site-ink)]">
          {live ? '摘要 manifest 已写入主网' : 'manifest 已生成，等待持有人 putFile 签名'}
        </p>
        {live && RANBI_ONCHAIN_RELEASE.anchoredAt ? (
          <p className="mt-1 text-[13px] text-[var(--site-muted)]">锚定时间 {RANBI_ONCHAIN_RELEASE.anchoredAt}</p>
        ) : null}
        <dl className="mt-4 grid gap-3 text-[13px] sm:grid-cols-2">
          <div>
            <dt className="text-[var(--site-faint)]">网络</dt>
            <dd>{RANBI_ONCHAIN_RELEASE.network}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">TapeID</dt>
            <dd className="font-mono">{RANBI_ONCHAIN_RELEASE.tapeId}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">链上名字</dt>
            <dd className="font-mono text-[12px]">{RANBI_ONCHAIN_ANCHOR_RECORD.tapeName}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">持有人</dt>
            <dd className="break-all font-mono text-[12px]">{RANBI_LEDGER_BSC.holder}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">容器</dt>
            <dd className="break-all font-mono text-[12px]">{RANBI_ONCHAIN_RELEASE.container}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">处理器 · 电路</dt>
            <dd className="break-all font-mono text-[12px]">
              #{RANBI_ONCHAIN_ANCHOR_RECORD.circuitId} @ {RANBI_ONCHAIN_ANCHOR_RECORD.processor.slice(0, 10)}…
            </dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">SiteRegistry</dt>
            <dd className="break-all font-mono text-[12px]">{RANBI_ONCHAIN_RELEASE.siteRegistry}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">DomainBinding</dt>
            <dd className="break-all font-mono text-[12px]">{RANBI_ONCHAIN_ANCHOR_RECORD.domainBinding}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">链上路径</dt>
            <dd className="font-mono text-[12px]">{RANBI_ONCHAIN_RELEASE.onchainPath}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">方法</dt>
            <dd>{RANBI_ONCHAIN_RELEASE.method}</dd>
          </div>
          {RANBI_ONCHAIN_RELEASE.fileBytes ? (
            <div>
              <dt className="text-[var(--site-faint)]">文件体积</dt>
              <dd className="font-mono">{RANBI_ONCHAIN_RELEASE.fileBytes} bytes</dd>
            </div>
          ) : null}
          {RANBI_ONCHAIN_RELEASE.transferCount ? (
            <div>
              <dt className="text-[var(--site-faint)]">账本转账条数（摘要）</dt>
              <dd className="font-mono">{RANBI_ONCHAIN_RELEASE.transferCount.toLocaleString()}</dd>
            </div>
          ) : null}
          {RANBI_ONCHAIN_RELEASE.sha256 ? (
            <div className="sm:col-span-2">
              <dt className="text-[var(--site-faint)]">SHA-256</dt>
              <dd className="break-all font-mono text-[12px]">{RANBI_ONCHAIN_RELEASE.sha256}</dd>
            </div>
          ) : null}
          {live ? (
            <>
              <div className="sm:col-span-2">
                <dt className="text-[var(--site-faint)]">putFile 交易</dt>
                <dd>
                  <a href={txHref} target="_blank" rel="noopener noreferrer" className="break-all font-mono text-[12px] underline underline-offset-2">
                    {RANBI_ONCHAIN_RELEASE.transactionHash} ↗
                  </a>
                </dd>
              </div>
              {RANBI_ONCHAIN_RELEASE.gasCost ? (
                <div>
                  <dt className="text-[var(--site-faint)]">本次 Gas</dt>
                  <dd className="font-mono">{RANBI_ONCHAIN_RELEASE.gasCost}</dd>
                </div>
              ) : null}
              <div className="sm:col-span-2">
                <dt className="text-[var(--site-faint)]">TapeKit 网关</dt>
                <dd>
                  <a href={RANBI_ONCHAIN_MANIFEST_GATEWAY} target="_blank" rel="noopener noreferrer" className="break-all font-mono text-[12px] underline underline-offset-2">
                    {RANBI_ONCHAIN_MANIFEST_GATEWAY} ↗
                  </a>
                </dd>
              </div>
            </>
          ) : null}
        </dl>
      </section>

      {live ? (
        <section className="mb-10 rounded-2xl border border-[#7a5b1e]/30 bg-[#fbf3df]/50 p-5 dark:border-amber-800/40 dark:bg-amber-950/20">
          <h2 className="font-serif text-[20px] text-[var(--site-ink)]">
            {RANBI_ONCHAIN_ANCHOR_RECORD.anchorDate} 主网锚定过程
          </h2>
          <p className="mt-2 text-[14px] leading-7 text-[var(--site-muted)]">
            账本摘要与链上中国象棋共用容器 <code className="text-[12px]">{RANBI_ONCHAIN_RELEASE.container.slice(0, 10)}…</code>
            ，追加路径 <code className="text-[12px]">ranbi-ledger/public-manifest-v1.json</code>，保留已有{' '}
            <code className="text-[12px]">index.html</code> 静态页。写操作须由电路 NFT 持有人钱包签名。
          </p>

          <h3 className="mt-6 text-[13px] font-bold uppercase tracking-[0.1em] text-[var(--site-muted)]">操作步骤（已完成）</h3>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-[14px] leading-7 text-[var(--site-muted)]">
            {RANBI_ONCHAIN_ANCHOR_RECORD.procedure.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>

          <h3 className="mt-6 text-[13px] font-bold uppercase tracking-[0.1em] text-[var(--site-muted)]">曾出现的阻碍</h3>
          <ul className="mt-3 space-y-4 text-[14px] leading-7 text-[var(--site-muted)]">
            {RANBI_ONCHAIN_ANCHOR_RECORD.obstacles.map((item) => (
              <li key={item.title}>
                <strong className="font-medium text-[var(--site-ink)]">{item.title}</strong>
                <span className="mt-1 block">{item.detail}</span>
              </li>
            ))}
          </ul>

          <h3 className="mt-6 text-[13px] font-bold uppercase tracking-[0.1em] text-[var(--site-muted)]">官方入口</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] leading-7 text-[var(--site-muted)]">
            <li>
              上传控制台：{' '}
              <a href={RANBI_ONCHAIN_HASHPORT} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                hashport.ai/app ↗
              </a>
              （选 circuit #122，拖拽文件夹 {RANBI_ONCHAIN_ANCHOR_RECORD.uploadPackPath}）
            </li>
            <li>
              撤单 / 查挂单：{' '}
              <a href={RANBI_ONCHAIN_TAPE_MARKET} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                tapeout.trade 电路市场 ↗
              </a>
              （Your listings）
            </li>
            <li>续期 DeWEB：HashPort 第 3 步 Activate for free，链上名字 {RANBI_ONCHAIN_ANCHOR_RECORD.tapeName}</li>
          </ul>
          <p className="mt-4 text-[13px] leading-6 text-[var(--site-muted)]">{RANBI_ONCHAIN_ANCHOR_RECORD.operatorWalletNote}</p>
        </section>
      ) : null}

      <section className="mb-10 space-y-4 text-[14px] leading-7 text-[var(--site-muted)]">
        <h2 className="font-serif text-[20px] text-[var(--site-ink)]">如何核验消耗记录</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            下载{' '}
            <Link href="/api/ranbi/ledger?scope=all" className="underline underline-offset-2">
              完整公开账本 JSON
            </Link>
            （含每一笔 unlock、评论、签到、兑换与销毁转账）。
          </li>
          <li>按 <code className="text-[12px]">ranbi-public-ledger/v1</code> 规则重算快照哈希与转账摘要哈希，应与 manifest 中字段一致。</li>
          <li>
            {live ? (
              <>
                在{' '}
                <a href={RANBI_ONCHAIN_MANIFEST_GATEWAY} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                  TapeKit 网关
                </a>{' '}
                或容器 fileInfo 读取链上 manifest，核对 SHA-256 为 {RANBI_ONCHAIN_RELEASE.sha256.slice(0, 12)}…、体积 {RANBI_ONCHAIN_RELEASE.fileBytes}{' '}
                bytes。
              </>
            ) : (
              '主网 putFile 完成后，manifest 将可通过 TapeKit 网关读取。'
            )}
          </li>
        </ol>
        <p>
          发放、签到与扣款仍在站内 D1 完成；读者无需连接钱包。链上记录的是「某一时刻公布的账本摘要」，不是把全部动态业务搬上链。
        </p>
      </section>

      <section className="text-[13px] leading-6 text-[var(--site-muted)]">
        <h2 className="mb-3 font-serif text-[18px] text-[var(--site-ink)]">日后更新摘要</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            在本机执行 <code className="text-[12px]">npm run ranbi-ledger:onchain-pack</code> 生成{' '}
            <code className="text-[12px]">public/ranbi-ledger-onchain/manifest.json</code>。
          </li>
          <li>确认 {RANBI_ONCHAIN_ANCHOR_RECORD.tapeName} 仍有效、电路未挂单；持有人用 HashPort 覆盖同路径 putFile。</li>
          <li>
            签名成功后执行{' '}
            <code className="text-[12px]">node scripts/anchor-ranbi-ledger-onchain.mjs --mark-live 0x… --gas-cost …</code> 更新本页记录。
          </li>
        </ol>
        <p className="mt-4">
          容器入口：
          <a href={RANBI_LEDGER_BSC.tapeHost} target="_blank" rel="noopener noreferrer" className="ml-1 underline underline-offset-2">
            {RANBI_LEDGER_BSC.tapeHost} ↗
          </a>
        </p>
      </section>
    </PageContainer>
  )
}