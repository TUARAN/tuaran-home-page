#!/usr/bin/env node
/**
 * 主网 putFile 须由持有人钱包签名。本脚本只打印核对项，或通过 --mark-live 记录已确认的交易哈希。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

import { RANBI_LEDGER_BSC, RANBI_ONCHAIN_LEDGER_FILE } from '../lib/markets/ranbiOnchainLedger.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function valueAfter(args, flag) {
  const index = args.indexOf(flag)
  return index === -1 ? null : args[index + 1]
}

function usage() {
  return `Usage:
  node scripts/anchor-ranbi-ledger-onchain.mjs
  node scripts/anchor-ranbi-ledger-onchain.mjs --mark-live 0x... --gas-cost 0.00015

先运行 npm run ranbi-ledger:onchain-pack，再使用 TapeKit / SiteRegistry.putFile 写入：
  网络: BSC Mainnet (56)
  合约: ${RANBI_LEDGER_BSC.siteRegistry}
  容器: ${RANBI_LEDGER_BSC.container}
  路径: ${RANBI_ONCHAIN_LEDGER_FILE}
  文件: public/ranbi-ledger-onchain/manifest.json`
}

async function markLive({ tx, gasCost }) {
  const path = resolve(root, 'lib/markets/ranbiOnchainLedger.js')
  const text = await readFile(path, 'utf8')
  const anchoredAt = new Date().toISOString().slice(0, 19).replace('T', ' ') + ' UTC'
  let next = text
    .replace(/status: '[^']*'/, "status: 'live'")
    .replace(/transactionHash: '[^']*'/, `transactionHash: '${tx}'`)
    .replace(/anchoredAt: '[^']*'/, `anchoredAt: '${anchoredAt}'`)
  if (gasCost) next = next.replace(/gasCost: '[^']*'/, `gasCost: '${gasCost}'`)
  await writeFile(path, next, 'utf8')
  console.log(`Marked live: ${tx}`)
}

async function main() {
  const args = process.argv.slice(2)
  if (args.includes('--help')) {
    console.log(usage())
    return
  }
  const tx = valueAfter(args, '--mark-live')
  if (tx) {
    if (!/^0x[a-fA-F0-9]{64}$/.test(tx)) throw new Error('invalid --mark-live tx hash')
    await markLive({ tx, gasCost: valueAfter(args, '--gas-cost') || '' })
    return
  }
  const meta = JSON.parse(await readFile(resolve(root, 'public/ranbi-ledger-onchain/manifest.meta.json'), 'utf8'))
  console.log(
    JSON.stringify(
      {
        network: RANBI_LEDGER_BSC,
        putFile: {
          path: RANBI_ONCHAIN_LEDGER_FILE,
          mime: 'application/json',
          bytes: meta.fileBytes,
          sha256: meta.sha256,
        },
        manifest: meta,
        handoff: '持有人确认 1 笔 SiteRegistry.putFile 后执行 --mark-live <tx>',
      },
      null,
      2
    )
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})