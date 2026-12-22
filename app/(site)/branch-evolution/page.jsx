import { readFile } from 'node:fs/promises'
import path from 'node:path'
import Dashboard from './Dashboard'

export const dynamic = 'force-static'
export const metadata = {
  title: '分支演进与迭代速度',
  description: '从 Git 和 GitHub 记录查看本站每日合并量、交付周期、AI 协作署名与问题进度。',
  alternates: { canonical: 'https://2aran.com/branch-evolution' },
}

export default async function BranchEvolutionPage() {
  const data = JSON.parse(await readFile(path.join(process.cwd(), 'public/data/iteration-history.json'), 'utf8'))
  const snapshot = JSON.parse(await readFile(path.join(process.cwd(), 'public/data/git-branch-evolution.json'), 'utf8'))
  return <Dashboard data={data} snapshot={snapshot} />
}
