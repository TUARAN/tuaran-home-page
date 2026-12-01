#!/usr/bin/env node
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  buildRanbiOnchainManifest,
  canonicalRanbiOnchainManifest,
  manifestJsonBytes,
} from '../lib/ledger/ranbiOnchainManifest.js'
import { RANBI_ONCHAIN_LEDGER_FILE } from '../lib/markets/ranbiOnchainLedger.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function valueAfter(args, flag) {
  const index = args.indexOf(flag)
  return index === -1 ? null : args[index + 1]
}

function usage() {
  return `Usage:
  node scripts/build-ranbi-ledger-onchain-pack.mjs
  node scripts/build-ranbi-ledger-onchain-pack.mjs --ledger ./ledger.json --write-release

Options:
  --ledger URL|PATH   默认 https://2aran.com/api/ranbi/ledger?scope=all
  --write-release     回写 lib/markets/ranbiOnchainLedger.js 中的摘要字段（不改 status / tx）`
}

async function loadLedger(source) {
  const target = String(source || 'https://2aran.com/api/ranbi/ledger?scope=all')
  if (/^https?:\/\//i.test(target)) {
    const response = await fetch(target)
    if (!response.ok) throw new Error(`ledger fetch failed: ${response.status}`)
    return response.json()
  }
  return JSON.parse(await readFile(resolve(target), 'utf8'))
}

async function patchReleaseModule({ sha256, fileBytes, ledger }) {
  const path = resolve(root, 'lib/markets/ranbiOnchainLedger.js')
  const text = await readFile(path, 'utf8')
  {
    const next = text
      .replace(/fileBytes: \d+/, `fileBytes: ${fileBytes}`)
      .replace(/sha256: '[^']*'/, `sha256: '${sha256}'`)
      .replace(/snapshotHash: '[^']*'/, `snapshotHash: '${ledger.snapshotHash}'`)
      .replace(/transfersHash: '[^']*'/, `transfersHash: '${ledger.snapshot.transfersHash}'`)
      .replace(/transferCount: \d+/, `transferCount: ${ledger.snapshot.transferCount}`)
    await writeFile(path, next, 'utf8')
  }
}

async function main() {
  const args = process.argv.slice(2)
  if (args.includes('--help')) {
    console.log(usage())
    return
  }
  const ledger = await loadLedger(valueAfter(args, '--ledger'))
  const manifest = buildRanbiOnchainManifest(ledger)
  const bytes = manifestJsonBytes(manifest)
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const outDir = resolve(root, 'public/ranbi-ledger-onchain')
  await mkdir(outDir, { recursive: true })
  const manifestPath = resolve(outDir, 'manifest.json')
  await writeFile(manifestPath, bytes)
  const sidecar = {
    schema: manifest.schema,
    generatedAt: manifest.generatedAt,
    snapshotHash: manifest.snapshotHash,
    transfersHash: manifest.transfersHash,
    transferCount: manifest.transferCount,
    sha256,
    fileBytes: bytes.byteLength,
    onchainPath: RANBI_ONCHAIN_LEDGER_FILE,
    canonical: canonicalRanbiOnchainManifest(manifest),
  }
  await writeFile(resolve(outDir, 'manifest.meta.json'), `${JSON.stringify(sidecar, null, 2)}\n`, 'utf8')
  if (args.includes('--write-release')) {
    await patchReleaseModule({ sha256, fileBytes: bytes.byteLength, manifest, ledger })
  }
  console.log(JSON.stringify(sidecar, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})