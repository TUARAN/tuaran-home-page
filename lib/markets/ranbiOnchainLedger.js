import { TAPEOUT_XIANGQI_RELEASE } from './tapeoutXiangqi.js'

/** BNB Smart Chain · 与链上中国象棋共用 TapeKit 容器，仅追加账本摘要文件。 */
export const RANBI_LEDGER_BSC = Object.freeze({
  chainId: 56,
  name: 'BNB Smart Chain',
  explorer: 'https://bscscan.com',
  siteRegistry: '0xd006ffdd5Ae313B17729621A00999cD3C71CE5e6',
  holder: TAPEOUT_XIANGQI_RELEASE.holder,
  container: TAPEOUT_XIANGQI_RELEASE.container,
  tapeId: TAPEOUT_XIANGQI_RELEASE.tapeId,
  tapeHost: TAPEOUT_XIANGQI_RELEASE.publicUrl,
})

export const RANBI_ONCHAIN_LEDGER_FILE = '/ranbi-ledger/public-manifest-v1.json'

/** 由 scripts/build-ranbi-ledger-onchain-pack.mjs 与 anchor 脚本维护。 */
export const RANBI_ONCHAIN_RELEASE = Object.freeze({
  status: 'pending_anchor',
  method: 'SiteRegistry.putFile',
  network: 'BNB Smart Chain',
  chainId: 56,
  tapeId: TAPEOUT_XIANGQI_RELEASE.tapeId,
  container: TAPEOUT_XIANGQI_RELEASE.container,
  siteRegistry: '0xd006ffdd5Ae313B17729621A00999cD3C71CE5e6',
  onchainPath: RANBI_ONCHAIN_LEDGER_FILE,
  manifestHref: '/ranbi-ledger-onchain/manifest.json',
  transactionHash: '',
  anchoredAt: '',
  fileBytes: 489,
  sha256: 'b59aae48a3b9d067c14cb6ab70b39b079d12fc68492514f20df1e6f1d9ee02af',
  snapshotHash: '54fccd6ee1deb1045446f40a35e5cc42dd7390bad90810f00de6edc75f31bb6a',
  transfersHash: '11d6b63e829c7a208a64bd26f303a8373c25bebbd187f3d1095985a7cea572a5',
  transferCount: 35093,
  gasCost: '',
  note: '站内公开账本每笔转账与消耗记录，链上仅存可复核的摘要 manifest；完整清单从 verifyUrl 下载后按 ranbi-public-ledger/v1 重算哈希。',
  verifyUrl: 'https://2aran.com/api/ranbi/ledger?scope=all',
})

export function isRanbiLedgerOnchainLive() {
  return RANBI_ONCHAIN_RELEASE.status === 'live' && /^0x[a-fA-F0-9]{64}$/.test(RANBI_ONCHAIN_RELEASE.transactionHash || '')
}

export function ranbiOnchainExplorerTx(hash) {
  const value = String(hash || '').trim()
  return value ? `${RANBI_LEDGER_BSC.explorer}/tx/${value}` : ''
}