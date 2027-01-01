#!/bin/sh
# Fetches three.js and esbuild into a throwaway folder and writes src/vendor/three.js
set -e
P=$(cd "$(dirname "$0")/.." && pwd); D=$(mktemp -d); trap 'cd /; rm -rf "$D"' EXIT
cd "$D"; export npm_config_cache="$D/cache"
npm init -y >/dev/null; npm i --silent --no-audit --no-fund three@0.188.0 esbuild
cp "$P/tools/three-parts.js" parts.js
npx esbuild parts.js --bundle --format=esm --minify --target=es2022 --legal-comments=eof --outfile="$P/src/vendor/three.js"
