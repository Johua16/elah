#!/usr/bin/env bash
# Copies the Elah web app into ios/www with its fonts bundled, so the iPhone app never needs the internet.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
WEB="${1:-$HERE/../web}"
FONTS="$HERE/../android/fonts"
OUT="$HERE/www"
rm -rf "$OUT"; mkdir -p "$OUT/fonts"
cp -R "$WEB/index.html" "$WEB/css" "$WEB/js" "$WEB/kjv.json" "$OUT/"
cp "$FONTS"/*.woff2 "$FONTS/fonts.css" "$OUT/fonts/"
# Swap the online font links for the bundled copy (works with macOS and GNU sed).
python3 - "$OUT/index.html" <<'PY'
import sys, re
p = sys.argv[1]; s = open(p).read()
s = "\n".join(l for l in s.split("\n") if "fonts.googleapis.com" not in l and "fonts.gstatic.com" not in l)
s = s.replace('<link rel="stylesheet" href="css/elah.css">', '<link rel="stylesheet" href="fonts/fonts.css">\n<link rel="stylesheet" href="css/elah.css">')
open(p, "w").write(s)
PY
echo "Synced web app to $OUT"
