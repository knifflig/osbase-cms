#!/usr/bin/env bash
# Sets up the development environment. The same script on a developer's machine and in a Claude
# Code cloud session (.claude/settings.json runs it at every session start), so it is repeatable,
# quiet and never asks anything:
#   1. loads .env if there is one (cloud sessions get the same names as environment variables)
#   2. npm ci when package-lock.json changed, then a build of the plugin
#   3. on Linux: the libraries Obsidian needs and a virtual display (apt)
#   4. the development vault ./vault (gitignored, DEV_VAULT=mockups for ./mockups): Obsidian with
#      SupaBase Jump and this plugin, filled and synced from the development Supabase
#      (scripts/dev-vault.mjs says which components do that)
# Run: scripts/setup.sh        Skip Obsidian and the vault: SETUP_SKIP_VAULT=1 scripts/setup.sh
#
# Dependencies and the build must work (exit 1 otherwise). The vault part only warns: a session
# without a display or without credentials is still usable for everything but the vault.
# No secret is ever printed; .env is gitignored.
set -euo pipefail
cd "$(dirname "$0")/.."

say() { echo "setup: $*"; }
state=.setup-state
mkdir -p "$state"

if [ -f .env ]; then
  set -a
  # shellcheck source=/dev/null
  . ./.env
  set +a
fi

lock=$(cksum < package-lock.json)
if [ ! -d node_modules ] || [ "$(cat "$state/npm.lock" 2> /dev/null)" != "$lock" ]; then
  say "installing dependencies"
  npm ci --no-audit --no-fund > "$state/npm.log" 2>&1 || { tail -20 "$state/npm.log"; exit 1; }
  echo "$lock" > "$state/npm.lock"
fi
npm run build > "$state/build.log" 2>&1 || { tail -20 "$state/build.log"; exit 1; }

if [ "${SETUP_SKIP_VAULT:-}" = 1 ]; then
  say "ready (vault skipped)"
  exit 0
fi

# Obsidian is an Electron app: on Linux it needs these libraries and, without a screen, Xvfb
if [ "$(uname -s)" = Linux ] && ! command -v Xvfb > /dev/null; then
  if command -v apt-get > /dev/null; then
    say "installing Obsidian's system libraries"
    sudo=""
    [ "$(id -u)" = 0 ] || sudo="sudo -n"
    alsa=libasound2t64
    apt-cache show "$alsa" > /dev/null 2>&1 || alsa=libasound2
    {
      $sudo apt-get update -q &&
        DEBIAN_FRONTEND=noninteractive $sudo apt-get install -y -q --no-install-recommends \
          xvfb libgtk-3-0 libnotify4 libnss3 libxss1 "$alsa" libgbm1 libsecret-1-0 libdrm2 xdg-utils ca-certificates
    } > "$state/apt.log" 2>&1 || say "could not install them (see $state/apt.log): Obsidian will not start"
  else
    say "no apt-get here: install Xvfb and Obsidian's libraries yourself, or the vault stays off"
  fi
fi

vault() { node scripts/dev-vault.mjs "$@"; }

vault prepare || { say "the vault could not be prepared"; exit 0; }
if vault running; then
  vault reload-plugin > /dev/null || say "the plugin could not be reloaded in the running Obsidian"
else
  vault start || { say "Obsidian did not start (see $state/obsidian.log)"; exit 0; }
fi
if vault configured; then
  if vault wait-online > /dev/null; then
    say "ready: ./vault is synced"
  else
    say "Obsidian runs, but SupaBase Jump is not online (node scripts/dev-vault.mjs status)"
  fi
else
  say "ready: ./vault is not synced (no credentials, see .env.example)"
fi
