#!/usr/bin/env bash
# Runs scripts/setup.sh the way a Claude Code cloud session does: as root in a fresh Ubuntu 24.04
# container with no display, and checks that Obsidian starts with both plugins loaded and that
# its secret storage works without a keyring. No credentials, so no sync.
# Run: scripts/tests/test-linux.sh   (needs Docker; the container is removed afterwards)
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
NODE_VERSION=${NODE_VERSION:-22.21.1}

docker run --rm -i -v "$root:/src:ro" -e NODE_VERSION="$NODE_VERSION" \
  ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391 bash -s <<'EOF'
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update -q > /dev/null && apt-get install -y -q --no-install-recommends curl ca-certificates xz-utils > /dev/null
arch=$(uname -m); [ "$arch" = aarch64 ] && arch=arm64; [ "$arch" = x86_64 ] && arch=x64
curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-linux-$arch.tar.xz" | tar -xJ -C /usr/local --strip-components 1

mkdir /work && cd /src
tar -cf - --exclude ./node_modules --exclude ./.obsidian-cache --exclude ./.obsidian-userdata --exclude ./vault \
  --exclude ./.setup-state --exclude ./.env --exclude ./.git --exclude ./main.js . | tar -xf - -C /work
cd /work

echo "== first run"
bash scripts/setup.sh
echo "== second run (must not reinstall or restart)"
pid=$(cat .setup-state/obsidian.pid)
bash scripts/setup.sh
[ "$pid" = "$(cat .setup-state/obsidian.pid)" ] || { echo "FAIL: Obsidian was restarted"; exit 1; }

status=$(node scripts/dev-vault.mjs status)
echo "$status"
echo "$status" | grep -q '"supabase-jump"' || { echo "FAIL: SupaBase Jump is not enabled"; exit 1; }
echo "$status" | grep -q '"cms": true' || { echo "FAIL: this plugin is not loaded"; exit 1; }

echo "== secret storage without a keyring"
secret=$(node scripts/dev-vault.mjs eval "(app.secretStorage.setSecret('cms-test', 'kept'), app.secretStorage.getSecret('cms-test'))")
[ "$secret" = '"kept"' ] || { echo "FAIL: secret storage returned $secret"; exit 1; }

echo "== Obsidian CLI"
# < /dev/null: the CLI would otherwise read the rest of this script from stdin
cli=$(scripts/obsidian eval code="app.vault.getName()" < /dev/null 2>&1) || true
echo "$cli"
echo "$cli" | grep -q vault || { echo "FAIL: the CLI does not reach the vault"; exit 1; }

node scripts/dev-vault.mjs stop
echo "linux setup test passed"
EOF
