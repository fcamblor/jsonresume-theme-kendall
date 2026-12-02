#!/usr/bin/env bash
# Generates the HTML resume and both PDFs, then publishes them to the
# fcamblor.github.io repository (commit + push on its master branch).
#
# SITE_DIR overrides the website checkout location.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SITE_DIR="${SITE_DIR:-$HOME/Documents/projects/third-party-oss/fcamblor.github.io}"
FILES=(resume.html resume.pdf resume-condensed.pdf)

# The build needs Node >= 22 (marked); fall back to nvm's latest v22 when the default node is older.
if ! node -e 'process.exit(+process.versions.node.split(".")[0] >= 22 ? 0 : 1)' 2>/dev/null; then
  NODE22="$(ls -d "$HOME"/.nvm/versions/node/v22.* 2>/dev/null | sort -V | tail -1 || true)"
  [ -n "$NODE22" ] || { echo "[deploy] Node 22 is required and was not found" >&2; exit 1; }
  export PATH="$NODE22/bin:$PATH"
fi
echo "[deploy] Using node $(node -v)"

[ -d "$SITE_DIR/.git" ] || { echo "[deploy] Website repository not found: $SITE_DIR" >&2; exit 1; }
if [ -n "$(git -C "$SITE_DIR" status --porcelain -- "${FILES[@]}")" ]; then
  echo "[deploy] $SITE_DIR has uncommitted changes on the resume files, aborting" >&2
  exit 1
fi

cd "$ROOT"
echo "[deploy] Generating HTML and PDFs"
npm run gen-all

echo "[deploy] Updating $SITE_DIR"
git -C "$SITE_DIR" pull --ff-only -q
cp "${FILES[@]}" "$SITE_DIR/"
git -C "$SITE_DIR" add -- "${FILES[@]}"

if git -C "$SITE_DIR" diff --cached --quiet; then
  echo "[deploy] Nothing changed, nothing to publish"
  exit 0
fi

SHA="$(git -C "$ROOT" rev-parse --short HEAD)"
git -C "$SITE_DIR" commit -q -m "Publish resume from jsonresume-theme-kendall@$SHA"
git -C "$SITE_DIR" push -q
echo "[deploy] Published: https://fcamblor.github.io/resume.html"
