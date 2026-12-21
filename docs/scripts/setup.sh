#!/usr/bin/env bash
# Sets up the development environment. The same script on a developer's machine and in a Claude Code
# cloud session (.claude/settings.json runs it at every session start), so it is repeatable, quiet and
# never asks anything:
#   1. loads .env if there is one (cloud sessions get the same names as environment variables)
#   2. checks Node.js, runs npm ci when package-lock.json changed
#   3. the Coder CLI for the dev stack: the one on PATH if it matches the server, else a pinned,
#      checksum-verified download into .setup-state/bin (scripts/coder uses it with its own config)
#   4. .env.local: the Supabase URL and key of the dev stack's workspace (read over `coder ssh` if they
#      are not set yet) and a FLAGS_SECRET
#   5. checks the Supabase connection (npm run check:connection)
#   6. SETUP_E2E=1: Chromium for Playwright and Chrome for agent-browser
#   7. in Claude Code: node_modules/.bin on the agent's PATH (via $CLAUDE_ENV_FILE)
# Dependencies must install (exit 1 otherwise). Everything about the dev stack only warns: without a
# Coder login the app still builds from the demo snapshot (CMS_SOURCE=fixture) and the tests run.
# No secret is ever printed; .env, .env.local and .setup-state/ are gitignored.
set -euo pipefail
cd "$(dirname "$0")/.."

say() { echo "setup: $*"; }
state=.setup-state
mkdir -p "$state"

CODER_VERSION=2.40.1 # the zehe-gbr Coder's version: the CLI must match the server
WORKSPACE=${DEVSTACK_WORKSPACE:-osbase-cms-dev}

if [ -f .env ]; then
  set -a
  # shellcheck source=/dev/null
  . ./.env
  set +a
fi

# 2. Node.js and the dependencies
node_major=$(node -p 'process.versions.node.split(".")[0]' 2> /dev/null || echo 0)
if [ "$node_major" -lt 20 ]; then
  say "Node.js 20.9 or newer is needed (.nvmrc names the version CI uses)"
  exit 1
fi
lock=$(cksum < package-lock.json)
if [ ! -d node_modules ] || [ "$(cat "$state/npm.lock" 2> /dev/null)" != "$lock" ]; then
  say "installing dependencies"
  npm ci --no-audit --no-fund > "$state/npm.log" 2>&1 || { tail -20 "$state/npm.log"; exit 1; }
  echo "$lock" > "$state/npm.lock"
fi

# Claude Code sessions: put the project's CLIs (agent-browser, next, playwright) on the agent's PATH.
# A SessionStart hook may append exports to $CLAUDE_ENV_FILE for the session's later commands.
path_line="export PATH=\"$PWD/node_modules/.bin:\$PATH\""
if [ -n "${CLAUDE_ENV_FILE:-}" ] && ! grep -qsxF "$path_line" "$CLAUDE_ENV_FILE"; then
  echo "$path_line" >> "$CLAUDE_ENV_FILE"
fi

# 3. the Coder CLI
coder_ok() { "$1" version 2> /dev/null | head -1 | grep -q "v${CODER_VERSION%.*}\."; }
install_coder() {
  local os arch ext asset base tmp sum
  os=$(uname -s | tr '[:upper:]' '[:lower:]')
  case "$(uname -m)" in
    x86_64 | amd64) arch=amd64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) say "no Coder CLI for $(uname -m)"; return 1 ;;
  esac
  ext=tar.gz
  [ "$os" = darwin ] && ext=zip
  asset="coder_${CODER_VERSION}_${os}_${arch}.$ext"
  base="https://github.com/coder/coder/releases/download/v$CODER_VERSION"
  tmp=$(mktemp -d)
  if ! curl -fsSL -o "$tmp/$asset" "$base/$asset" ||
    ! curl -fsSL -o "$tmp/checksums.txt" "$base/coder_${CODER_VERSION}_checksums.txt"; then
    rm -rf "$tmp"
    return 1
  fi
  sum=$(grep " $asset\$" "$tmp/checksums.txt" | cut -d' ' -f1)
  if command -v sha256sum > /dev/null; then got=$(sha256sum "$tmp/$asset" | cut -d' ' -f1); else got=$(shasum -a 256 "$tmp/$asset" | cut -d' ' -f1); fi
  [ -n "$sum" ] && [ "$sum" = "$got" ] || { say "checksum mismatch for $asset"; rm -rf "$tmp"; return 1; }
  # the archives hold the binary as "coder" (zip) or "./coder" (tar): unpack all, keep the binary
  mkdir -p "$tmp/x" "$state/bin"
  if [ "$ext" = zip ]; then unzip -q "$tmp/$asset" -d "$tmp/x"; else tar -xzf "$tmp/$asset" -C "$tmp/x"; fi
  install -m 755 "$tmp/x/coder" "$state/bin/coder"
  rm -rf "$tmp"
}
coder_bin=$(cat "$state/coder-bin" 2> /dev/null || true)
if [ -z "$coder_bin" ] || ! coder_ok "$coder_bin"; then
  coder_bin=""
  if command -v coder > /dev/null && coder_ok "$(command -v coder)"; then
    coder_bin=$(command -v coder)
  elif coder_ok "$PWD/$state/bin/coder" || { say "installing the Coder CLI $CODER_VERSION"; install_coder; }; then
    coder_bin="$PWD/$state/bin/coder"
  else
    say "could not install the Coder CLI: no dev stack in this session"
  fi
  printf '%s' "$coder_bin" > "$state/coder-bin"
fi

# 4. .env.local (mode 600): values that are already set, in the environment or in the file, stay
touch .env.local
chmod 600 .env.local
has() { [ -n "${!1:-}" ] || grep -q "^$1=." .env.local; }
put() {
  { grep -v "^$1=" .env.local || true; printf '%s=%s\n' "$1" "$2"; } > "$state/env.tmp"
  mv "$state/env.tmp" .env.local
  chmod 600 .env.local
}
if ! has FLAGS_SECRET; then
  put FLAGS_SECRET "$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("base64url"))')"
fi
if ! has NEXT_PUBLIC_SUPABASE_URL || ! has NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || ! has CMS_SITE; then
  if [ -z "$coder_bin" ]; then
    :
  elif ! scripts/coder whoami > /dev/null 2>&1; then
    say "not signed in to Coder: run scripts/coder login (or set CODER_SESSION_TOKEN), then scripts/devstack.sh env"
  elif ! scripts/devstack.sh env > /dev/null 2> "$state/devstack-env.log"; then
    say "could not read the Supabase settings of workspace $WORKSPACE (see $state/devstack-env.log)"
  fi
fi

# 5. the connection
if npm run -s check:connection > "$state/connection.log" 2>&1; then
  say "ready: $(tail -1 "$state/connection.log")"
else
  say "ready, but: $(tail -1 "$state/connection.log")"
fi

# 6. optional: the browser for the end-to-end tests
if [ "${SETUP_E2E:-}" = 1 ]; then
  deps=""
  [ "$(uname -s)" = Linux ] && [ "$(id -u)" = 0 ] && deps="--with-deps"
  # shellcheck disable=SC2086
  npx playwright install $deps chromium > "$state/playwright.log" 2>&1 || say "Playwright's Chromium did not install (see $state/playwright.log)"
  # shellcheck disable=SC2086
  npx agent-browser install $deps > "$state/agent-browser.log" 2>&1 || say "agent-browser's Chrome did not install (see $state/agent-browser.log)"
fi
