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
  status: 'live',
  method: 'SiteRegistry.putFile',
  network: 'BNB Smart Chain',
  chainId: 56,
  tapeId: TAPEOUT_XIANGQI_RELEASE.tapeId,
  container: TAPEOUT_XIANGQI_RELEASE.container,
  siteRegistry: '0xd006ffdd5Ae313B17729621A00999cD3C71CE5e6',
  onchainPath: RANBI_ONCHAIN_LEDGER_FILE,
  manifestHref: '/ranbi-ledger-onchain/manifest.json',
  transactionHash: '0x15fd41cef12edfa8e600b73ef6ca19311bb37cd2df7a16c466917bfb40c4abcd',
  anchoredAt: '2026-12-01 02:56:32 UTC',
  fileBytes: 489,
  sha256: 'b59aae48a3b9d067c14cb6ab70b39b079d12fc68492514f20df1e6f1d9ee02af',
  snapshotHash: '54fccd6ee1deb1045446f40a35e5cc42dd7390bad90810f00de6edc75f31bb6a',
  transfersHash: '11d6b63e829c7a208a64bd26f303a8373c25bebbd187f3d1095985a7cea572a5',
  transferCount: 35093,
  gasCost: '0.00002256135 BNB',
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

/** 链上 manifest 的 TapeKit 网关地址（与 putFile 路径一致，无 leading slash）。 */
export const RANBI_ONCHAIN_MANIFEST_GATEWAY = `${RANBI_LEDGER_BSC.tapeHost.replace(/\/?$/, '/')}ranbi-ledger/public-manifest-v1.json`

export const RANBI_ONCHAIN_HASHPORT = 'https://hashport.ai/app'

export const RANBI_ONCHAIN_TAPE_MARKET = 'https://tapeout.trade/markets/circuits'

/** 2026-12-01 主网锚定过程的事实记录，供 /ranbi/ledger/onchain 展示。 */
export const RANBI_ONCHAIN_ANCHOR_RECORD = Object.freeze({
  anchorDate: '2026-12-01',
  processor: '0xDDAB9ec73E07E96b1b000B5d84D60199a2Ff0Abd',
  circuitId: '122',
  domainBinding: '0x861EE183de2BBE4a6ecf9D15812C123b566a3DB7',
  tapeName: '122.6.tape',
  operatorWalletNote:
    'HashPort 上传时可选临时操作员钱包代签多笔 putFile；本次 putFile 交易哈希见 RANBI_ONCHAIN_RELEASE.transactionHash。',
  uploadPackPath: 'scripts/hashport-upload-pack/',
  obstacles: Object.freeze([
    {
      title: 'DeWEB 名字过期',
      detail:
        '122.6.tape 原到期日为 2026-10-23，过期后 DomainBinding 未激活，钱包预执行 putFile / bind 常会失败。',
    },
    {
      title: '电路市场挂单冻结',
      detail:
        'TapeOut 官方市场存在 Game / 1 BNB 挂单记录时，协议冻结容器改写权限，SiteRegistry.canEdit 为 false，HashPort 续期与上传返回 NotOwner。',
    },
    {
      title: 'HashPort 下拉扫描卡顿',
      detail:
        'hashport.ai/app 扫完全链 Opened 事件后需逐个核对持有人，界面可能长时间停在 Scanning… 100%，与链上权限无关。',
    },
    {
      title: '上传后 RPC rate limit 误报',
      detail:
        'putFile 上链成功后，控制台读链刷新列表时 hashport.ai/rpc 限流，页面可能显示 Failed: RPC rate limit；以链上 fileInfo 或 BscScan 为准。',
    },
  ]),
  procedure: Object.freeze([
    '在 tapeout.trade → Your listings 对电路 #122（处理器 0xDDAB…）执行 Delist，解除挂单冻结。',
    '在 hashport.ai/app 连接持有人钱包，选中 circuit #122 / 容器 0xFC74…。',
    '第 3 步 DeWEB：Activate for free，免费 bind 续期 122.6.tape（monthlyFee 为 0，只付 Gas）。',
    '第 2 步拖入仓库内 scripts/hashport-upload-pack/ 整个文件夹（仅含 ranbi-ledger/public-manifest-v1.json，不覆盖已有 index.html）。',
    'Start upload；可选 Upload via operator。OKX 确认 setOperator 与 putFile。',
    '执行 node scripts/anchor-ranbi-ledger-onchain.mjs --mark-live <tx> --gas-cost … 更新站内发布记录。',
  ]),
})