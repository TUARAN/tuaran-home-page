import Link from 'next/link'

import { isRanbiLedgerOnchainLive, RANBI_ONCHAIN_RELEASE, ranbiOnchainExplorerTx } from '../../../../lib/markets/ranbiOnchainLedger'

export default function RanbiLedgerOnchainBanner() {
  const live = isRanbiLedgerOnchainLive()
  const txHref = live ? ranbiOnchainExplorerTx(RANBI_ONCHAIN_RELEASE.transactionHash) : ''

  return (
    <section
      className={`mb-8 rounded-2xl border px-5 py-5 ${
        live
          ? 'border-[#7a5b1e]/40 bg-[#fbf3df] dark:border-amber-700/50 dark:bg-amber-950/35'
          : 'border-[var(--site-line)] bg-[var(--site-panel)]'
      }`}
    >
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#7a5b1e] dark:text-amber-200">
        {live ? 'BNB Chain · 已上链' : 'BNB Chain · 链上锚点'}
      </p>
      <h2 className="mt-2 font-serif text-[22px] leading-snug text-[var(--site-ink)]">
        {live ? '燃币消耗与公开转账记录已写入区块链' : '燃币消耗记录将锚定在 BNB Chain（TapeKit）'}
      </h2>
      <p className="mt-3 text-[14px] leading-7 text-[var(--site-muted)]">
        {live ? (
          <>
            本站每一笔公开燃币转账（含解锁、兑换、签到、销毁等消耗）都汇总在公开账本中；摘要 manifest 已通过 TapeKit{' '}
            <code className="rounded bg-black/5 px-1.5 py-0.5 text-[12px] dark:bg-white/10">SiteRegistry.putFile</code>{' '}
            写入 BNB Smart Chain，与{' '}
            <Link href="/tapeout-xiangqi" className="text-[#7a5b1e] underline underline-offset-2 dark:text-amber-200">
              链上中国象棋
            </Link>{' '}
            共用容器。链上文件保存快照哈希与转账摘要哈希；下载{' '}
            <Link href="/api/ranbi/ledger?scope=all" className="underline underline-offset-2">
              完整 JSON
            </Link>{' '}
            后可独立复核。
          </>
        ) : (
          <>
            完整流水仍在下方列表与 JSON API；链上只固定某一时刻的{' '}
            <strong className="font-medium text-[var(--site-ink)]">快照哈希</strong> 与{' '}
            <strong className="font-medium text-[var(--site-ink)]">转账摘要哈希</strong>，便于任何人核对「当时公布的消耗记录」未被篡改。发布流程参照链上中国象棋。
          </>
        )}
      </p>
      {live ? (
        <dl className="mt-4 grid gap-2 text-[12px] leading-6 sm:grid-cols-2">
          <div>
            <dt className="text-[var(--site-faint)]">链上路径</dt>
            <dd className="font-mono text-[var(--site-ink)]">{RANBI_ONCHAIN_RELEASE.onchainPath}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">锚定交易</dt>
            <dd>
              <a href={txHref} target="_blank" rel="noopener noreferrer" className="font-mono text-[#7a5b1e] underline underline-offset-2 dark:text-amber-200">
                {RANBI_ONCHAIN_RELEASE.transactionHash.slice(0, 14)}… ↗
              </a>
            </dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">快照哈希</dt>
            <dd className="break-all font-mono text-[11px] text-[var(--site-muted)]">{RANBI_ONCHAIN_RELEASE.snapshotHash}</dd>
          </div>
          <div>
            <dt className="text-[var(--site-faint)]">转账摘要</dt>
            <dd className="break-all font-mono text-[11px] text-[var(--site-muted)]">{RANBI_ONCHAIN_RELEASE.transfersHash}</dd>
          </div>
        </dl>
      ) : null}
      <p className="mt-4 text-[13px]">
        <Link href="/ranbi/ledger/onchain" className="text-[#7a5b1e] underline underline-offset-2 dark:text-amber-200">
          查看链上发布记录与核验方法
        </Link>
        {live && txHref ? (
          <>
            <span className="mx-2 text-[var(--site-muted)]">·</span>
            <a href={txHref} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
              在 BscScan 打开交易
            </a>
          </>
        ) : null}
      </p>
    </section>
  )
}