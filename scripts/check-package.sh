#!/usr/bin/env bash
set -euo pipefail
manager=${1:?Expected npm, pnpm, yarn, bun or deno}
archive=${2:?Expected the path to a pnpm pack archive}
repo=$(cd "$(dirname "$0")/.." && pwd)
consumer=$(mktemp -d)
trap 'rm -rf "$consumer"' EXIT
cp "$archive" "$consumer/release.tgz"
cp "$repo/scripts/consumer.mts" "$consumer/"
cd "$consumer"
echo '{"name":"voice-consumer","private":true,"type":"module"}' > package.json
peers=('@mastra/core@^1.91.0' zod@4)
runner=(node)
case "$manager" in
  npm) npm install --no-fund --no-audit ./release.tgz "${peers[@]}" ;;
  pnpm) pnpm add ./release.tgz "${peers[@]}" ;;
  yarn) yarn add --registry https://registry.npmjs.org --non-interactive "mastra-gnani@file:$consumer/release.tgz" "${peers[@]}" ;;
  bun) bun add ./release.tgz "${peers[@]}"; runner=(bun) ;;
  deno)
    # Resolve the unpublished npm name to the contents of the same archive.
    tar -xzf release.tgz
    echo '{"nodeModulesDir":"auto","links":["./package"],"imports":{"mastra-gnani":"npm:mastra-gnani@*"}}' > deno.json
    echo '{"type":"module","dependencies":{"@mastra/core":"^1.91.0","zod":"^4"}}' > package.json
    deno install --quiet
    runner=(deno run --cached-only --allow-env --allow-read --allow-sys) ;;
  *) echo "Unknown manager: $manager" >&2; exit 2 ;;
esac
"$repo/node_modules/.bin/tsc" --strict --skipLibCheck --module nodenext --target es2022 consumer.mts
"${runner[@]}" consumer.mjs
