#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
output="${1:?choose a private output archive outside the repository}"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
mkdir -p "$stage"/{monitor,oas,lib/db}
cp -R functions "$stage/"
cp lib/*.js "$stage/lib/"
cp lib/db/d1.js "$stage/lib/db/"
cp monitor/schema.sql "$stage/monitor/"
cp oas/*.mjs "$stage/oas/"
cp oas/{index.cjs,openclaw.plugin.json} "$stage/"
printf '%s\n' '{"name":"oas-dashboard","type":"module","version":"1.0.0","openclaw":{"extensions":["./index.cjs"]}}' > "$stage/package.json"
node package-assets.mjs "$stage/lib/assets.js"
COPYFILE_DISABLE=1 tar --no-xattrs -czf "$output" -C "$stage" .
