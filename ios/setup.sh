#!/usr/bin/env bash
# One-time setup on your Mac: picks your bundle ID and Apple team, copies the web app in, and makes Elah.xcodeproj.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v xcodegen >/dev/null; then
  if command -v brew >/dev/null; then echo "Installing XcodeGen with Homebrew…"; brew install xcodegen
  else echo "Please install Homebrew (https://brew.sh), then run ./setup.sh again."; exit 1; fi
fi

if [ ! -f Config.local.xcconfig ]; then
  # Your Apple team ID, read from the development certificate Xcode made when you signed in.
  TEAM="$(security find-certificate -c "Apple Development" -p 2>/dev/null | openssl x509 -noout -subject 2>/dev/null | sed -n 's/.*OU *= *\([A-Z0-9]\{10\}\).*/\1/p' | head -1 || true)"
  if [ -z "$TEAM" ]; then
    echo "Your Apple team ID is in Xcode → Settings → Accounts → (your team), or at developer.apple.com/account → Membership."
    read -r -p "Apple team ID (10 letters/numbers): " TEAM
  else echo "Using Apple team $TEAM"; fi
  DEFAULT_ID="com.$(whoami | tr -cd 'a-zA-Z0-9' | tr 'A-Z' 'a-z').elah"
  read -r -p "Bundle ID for your Elah [$DEFAULT_ID]: " BID
  BID="${BID:-$DEFAULT_ID}"
  printf 'ELAH_BUNDLE_ID = %s\nDEVELOPMENT_TEAM = %s\n' "$BID" "$TEAM" > Config.local.xcconfig
  echo "Saved to Config.local.xcconfig"
fi

./sync-web.sh
xcodegen generate
echo
echo "Done. Next: open Elah.xcodeproj, plug in your iPhone, choose it at the top of Xcode, and press Run (⌘R)."
