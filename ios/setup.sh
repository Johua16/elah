#!/usr/bin/env bash
# One-time setup on your Mac: picks your bundle ID and Apple team, copies the web app in, and makes Elah.xcodeproj.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v xcodegen >/dev/null; then
  if command -v brew >/dev/null; then echo "Installing XcodeGen with Homebrew…"; brew install xcodegen
  else echo "Please install Homebrew (https://brew.sh), then run ./setup.sh again."; exit 1; fi
fi

if [ ! -f Config.local.xcconfig ]; then
  echo
  read -r -p "Are you in the paid Apple Developer Program (\$99/year)? [y/N]: " PAID
  case "$PAID" in [yY]*) SPEC=project.yml ;; *) SPEC=project-free.yml ;; esac

  # Your Apple team ID, read from the development certificate Xcode made when you signed in.
  TEAM="$(security find-certificate -c "Apple Development" -p 2>/dev/null | openssl x509 -noout -subject 2>/dev/null | sed -n 's/.*OU *= *\([A-Z0-9]\{10\}\).*/\1/p' | head -1 || true)"
  if [ -n "$TEAM" ]; then echo "Using Apple team $TEAM"
  elif [ "$SPEC" = project.yml ]; then
    echo "Your Team ID is at developer.apple.com/account → Membership details (10 letters/numbers)."
    read -r -p "Apple team ID: " TEAM
  else
    echo "No team found yet. That's fine: you'll pick your Personal Team in Xcode."
  fi

  DEFAULT_ID="com.$(whoami | tr -cd 'a-zA-Z0-9' | tr 'A-Z' 'a-z').elah"
  read -r -p "Bundle ID for your Elah [$DEFAULT_ID]: " BID
  BID="${BID:-$DEFAULT_ID}"
  printf 'ELAH_BUNDLE_ID = %s\nDEVELOPMENT_TEAM = %s\n' "$BID" "$TEAM" > Config.local.xcconfig
  echo "$SPEC" > .spec
  echo "Saved to Config.local.xcconfig"
fi
SPEC="$(cat .spec 2>/dev/null || echo project.yml)"

./sync-web.sh
xcodegen generate --spec "$SPEC"
echo
if [ "$SPEC" = project-free.yml ]; then
  echo "Made the free version: everything except the Screen Time lock."
  echo "In Xcode: click Elah (blue icon, top of the left list) → Signing & Capabilities → Team → your Personal Team."
fi
echo "Done. Next: open Elah.xcodeproj, plug in your iPhone, choose it at the top of Xcode, and press Run (⌘R)."
echo "To start over (for example after joining the paid program): rm Config.local.xcconfig .spec && ./setup.sh"
