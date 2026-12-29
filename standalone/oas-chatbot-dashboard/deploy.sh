#!/usr/bin/env bash
set -euo pipefail

# Normal releases use the OAS plugin. Never replace the redirect with an accidental Pages deploy.
if [[ "${OAS_RESTORE_LEGACY_PAGES:-}" != "1" ]]; then
  echo "Use oas/build.sh for OAS. Legacy Pages restoration requires explicit opt-in." >&2
  exit 1
fi

project_dir="$(cd "$(dirname "$0")" && pwd)"
repo_dir="$(cd "$project_dir/../.." && pwd)"
stage_dir="$(mktemp -d "${TMPDIR:-/private/tmp}/oas-chatbot-dashboard-pages.XXXXXX")"
trap 'rm -rf "$stage_dir"' EXIT

cp "$project_dir/wrangler.toml" "$stage_dir/wrangler.toml"
mkdir "$stage_dir/site"
cp "$project_dir/site/"{_headers,_routes.json,robots.txt} "$stage_dir/site/"
printf 'Authentication required' > "$stage_dir/site/404.html"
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
if (!privateAssets.get('/')?.[1].includes('id="evaluation"')) throw Error('Missing overview')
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
