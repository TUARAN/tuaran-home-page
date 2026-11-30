import { buildDistributorInstallGuide } from '../../../../../lib/distribution/installGuide.js'

export const dynamic = 'force-static'
export const revalidate = 3600

/** 给 Agent 读的阿燃分发 Skill 安装说明。 */
export function GET() {
  return new Response(buildDistributorInstallGuide(), {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  })
}
