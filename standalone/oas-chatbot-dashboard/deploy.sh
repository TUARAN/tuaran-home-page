#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "$0")" && pwd)"
repo_dir="$(cd "$project_dir/../.." && pwd)"
stage_dir="$(mktemp -d "${TMPDIR:-/private/tmp}/oas-chatbot-dashboard-pages.XXXXXX")"
trap 'rm -rf "$stage_dir"' EXIT

cp "$project_dir/wrangler.toml" "$stage_dir/wrangler.toml"
cp -R "$project_dir/site" "$stage_dir/site"
node "$project_dir/render-overview.mjs" "$stage_dir/site/index.html"
grep -q 'id="evaluation"' "$stage_dir/site/index.html"
cp "$project_dir/public/vendor/echarts.min.js" "$stage_dir/site/charts.js"
cp "$project_dir/public/monitor.css" "$stage_dir/site/panel.css"
cp -R "$project_dir/functions" "$stage_dir/functions"
cp -R "$project_dir/lib" "$stage_dir/lib"
# Supply the private notes only to the authenticated bundle, never the site renderer.
report="${OAS_CORPUS_REPORT:-$HOME/.config/oas-mango/corpus-verification.md}"
preview="${OAS_CARD_PREVIEW:-$HOME/.config/oas-mango/card-preview.json}"
if [[ -s "$preview" ]]; then export OAS_CARD_PREVIEW="$preview"; fi
if [[ -s "$report" ]]; then
  OAS_CORPUS_REPORT="$report" node "$project_dir/package-assets.mjs" "$stage_dir/assets.mjs"
else
  echo "Private corpus report unavailable. Packaging the inventory only." >&2
  node "$project_dir/package-assets.mjs" "$stage_dir/assets.mjs"
fi
node --input-type=module - "$stage_dir/assets.mjs" <<'JS'
import { pathToFileURL } from 'node:url'
const { privateAssets } = await import(pathToFileURL(process.argv[2]))
const html = privateAssets.get('/details')?.[1]
if (!html?.includes('/logout')) throw Error('Missing dashboard details')
for (const [, path] of html.matchAll(/<(?:script|link)\b[^>]*(?:src|href)="(\/[^"]+)"/g)) {
  if (path !== '/panel.js' && !privateAssets.get(path)?.[1]) throw Error('Missing dashboard asset: ' + path)
}
JS
mv "$stage_dir/assets.mjs" "$stage_dir/lib/assets.js"

cd "$stage_dir"
"$repo_dir/node_modules/.bin/wrangler" d1 execute HEALTH --remote --file "$project_dir/monitor/schema.sql" --yes
"$repo_dir/node_modules/.bin/wrangler" pages deploy --project-name oas-chatbot-dashboard --branch "${1:-main}"
