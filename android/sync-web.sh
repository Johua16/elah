#!/usr/bin/env bash
# Copies the Elah web app into the Android assets and bundles its fonts so the app never needs the internet.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
WEB="${1:-$HERE/../web}"
OUT="$HERE/app/src/main/assets/www"
rm -rf "$OUT"; mkdir -p "$OUT/fonts"
cp -r "$WEB/index.html" "$WEB/css" "$WEB/js" "$WEB/kjv.json" "$OUT/"
if [ ! -f "$HERE/fonts/fonts.css" ]; then
  mkdir -p "$HERE/fonts"
  UA="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"
  curl -sSfL -A "$UA" "https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Manrope:wght@400;500;600;700&display=swap" -o "$HERE/fonts/remote.css"
  i=0; cp "$HERE/fonts/remote.css" "$HERE/fonts/fonts.css"
  for url in $(grep -o 'https://fonts.gstatic.com/[^)]*' "$HERE/fonts/remote.css" | sort -u); do
    i=$((i+1)); name="f$i.woff2"; curl -sSfL "$url" -o "$HERE/fonts/$name"
    sed -i "s#$url#$name#g" "$HERE/fonts/fonts.css"
  done
  rm "$HERE/fonts/remote.css"
fi
cp "$HERE"/fonts/* "$OUT/fonts/"
# Swap the online font links for the bundled copy.
sed -i -e '/fonts.googleapis.com\|fonts.gstatic.com/d' -e 's#<link rel="stylesheet" href="css/elah.css">#<link rel="stylesheet" href="fonts/fonts.css">\n<link rel="stylesheet" href="css/elah.css">#' "$OUT/index.html"
echo "Synced web app to $OUT"
