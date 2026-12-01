import { sha256 } from '../content/contentProof.js'
import { RANBI_PUBLIC_LEDGER_SCHEMA } from './ranbiPublicLedger.js'

export const RANBI_ONCHAIN_MANIFEST_SCHEMA = 'ranbi-onchain-ledger/v1'

const encoder = new TextEncoder()

/** 链上只锚定公开账本摘要；完整转账清单仍从站内 JSON API 下载后按规则复核。 */
export function buildRanbiOnchainManifest(ledger, { verifyOrigin = 'https://2aran.com' } = {}) {
  const snapshot = ledger?.snapshot
  if (!snapshot || !ledger?.snapshotHash) {
    throw new TypeError('ledger must include snapshot and snapshotHash')
  }
  const origin = String(verifyOrigin || 'https://2aran.com').replace(/\/$/, '')
  return {
    schema: RANBI_ONCHAIN_MANIFEST_SCHEMA,
    ledgerSchema: snapshot.schema || RANBI_PUBLIC_LEDGER_SCHEMA,
    generatedAt: ledger.generatedAt || new Date().toISOString(),
    snapshotHash: ledger.snapshotHash,
    transfersHash: snapshot.transfersHash,
    transferCount: Number(snapshot.transferCount || 0),
    totalSupply: Number(snapshot.totalSupply || 0),
    circulating: Number(snapshot.circulating || 0),
    burned: Number(snapshot.burned || 0),
    consistent: Boolean(snapshot.consistent),
    verifyUrl: `${origin}/api/ranbi/ledger?scope=all`,
    verifyPage: `${origin}/ranbi/ledger`,
  }
}

export function canonicalRanbiOnchainManifest(manifest) {
  const value = buildRanbiOnchainManifest({
    generatedAt: manifest.generatedAt,
    snapshotHash: manifest.snapshotHash,
    snapshot: {
      schema: manifest.ledgerSchema,
      transfersHash: manifest.transfersHash,
      transferCount: manifest.transferCount,
      totalSupply: manifest.totalSupply,
      circulating: manifest.circulating,
      burned: manifest.burned,
      consistent: manifest.consistent,
    },
  })
  return JSON.stringify(value)
}

export async function hashRanbiOnchainManifest(manifest) {
  return sha256(canonicalRanbiOnchainManifest(manifest))
}

export function manifestJsonBytes(manifest) {
  return encoder.encode(`${canonicalRanbiOnchainManifest(manifest)}\n`)
}