#!/usr/bin/env bash
# Regenerate the resume artifacts, then diff them against the online version.
# Reports land in .context/tmp/cmp/ (index.html is opened at the end).
set -euo pipefail
cd "$(dirname "$0")/.."

node22=$(ls -d "$HOME"/.nvm/versions/node/v22.*/bin 2>/dev/null | tail -1 || true)
[ -n "$node22" ] && export PATH="$node22:$PATH"
# poppler (pdftotext, pdftoppm) from Homebrew, wherever it is installed
for brew in "$HOME/tools/homebrew/bin" /opt/homebrew/bin /usr/local/bin; do
  [ -d "$brew" ] && export PATH="$PATH:$brew"
done
command -v pdftotext >/dev/null || { echo "pdftotext not found: brew install poppler" >&2; exit 1; }

npm run gen-all
python3 -I scripts/compare-online.py
open .context/tmp/cmp/index.html
