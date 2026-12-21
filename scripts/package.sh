#!/usr/bin/env bash
# Build the Chrome Web Store zip with only the extension's runtime files.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./manifest.json').version")
OUT="dist/experiment-detector-${VERSION}.zip"
mkdir -p dist
rm -f "$OUT"
zip -q -r "$OUT" manifest.json popup.html popup.css popup.js src icons -x '*.DS_Store'
echo "$OUT"
