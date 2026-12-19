#!/usr/bin/env bash
# Tests scripts/setup.sh offline: npm and node are stand-ins that record how they were called.
# Run: scripts/tests/test-setup.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp/repo/scripts" "$tmp/bin"
cp "$root/scripts/setup.sh" "$tmp/repo/scripts/"
echo '{}' > "$tmp/repo/package-lock.json"
calls="$tmp/calls"

cat > "$tmp/bin/npm" <<EOF
#!/usr/bin/env bash
echo "npm \$*" >> "$calls"
[ "\$1" != ci ] || mkdir -p node_modules
EOF
# node scripts/dev-vault.mjs <command>: "running" says no, "configured" says whether the names are set
cat > "$tmp/bin/node" <<EOF
#!/usr/bin/env bash
echo "node \$2 [url=\${SUPABASE_URL:-}]" >> "$calls"
case "\$2" in
  running) exit 1 ;;
  configured) [ -n "\${JUMP_PASSWORD:-}" ] ;;
  start) [ ! -f "$tmp/fail-start" ] ;;
esac
EOF
chmod +x "$tmp/bin/npm" "$tmp/bin/node"

run() { (cd "$tmp/repo" && env -u SUPABASE_URL -u JUMP_PASSWORD PATH="$tmp/bin:$PATH" "$@" bash scripts/setup.sh 2>&1); }
fail() { echo "FAIL: $1"; echo "--- output"; echo "$out"; echo "--- calls"; cat "$calls"; exit 1; }
# Obsidian's libraries are not this test's business: pretend Xvfb is there
printf '#!/bin/sh\n' > "$tmp/bin/Xvfb" && chmod +x "$tmp/bin/Xvfb"

: > "$calls"
out=$(run)
grep -q "npm ci" "$calls" || fail "first run installs dependencies"
grep -q "npm run build" "$calls" || fail "first run builds"
grep -q "node prepare" "$calls" || fail "first run prepares the vault"
grep -q "node start" "$calls" || fail "first run starts the vault"
grep -q "node wait-online" "$calls" && fail "without credentials it must not wait for a sync"
echo "$out" | grep -q "not synced" || fail "it says that the vault is not synced"

: > "$calls"
out=$(run)
grep -q "npm ci" "$calls" && fail "second run must not reinstall"
grep -q "npm run build" "$calls" || fail "second run still builds"

printf 'SUPABASE_URL=https://db.example.test\nJUMP_PASSWORD=s3cret-value\n' > "$tmp/repo/.env"
: > "$calls"
out=$(run)
grep -q "node prepare \[url=https://db.example.test\]" "$calls" || fail ".env reaches the vault script"
grep -q "node wait-online" "$calls" || fail "with credentials it waits for the sync"
echo "$out" | grep -q "s3cret-value" && fail "the password must never be printed"

echo '{"changed": true}' > "$tmp/repo/package-lock.json"
: > "$calls"
out=$(run)
grep -q "npm ci" "$calls" || fail "a changed lockfile reinstalls"

: > "$calls"
out=$(run SETUP_SKIP_VAULT=1)
grep -q "^node" "$calls" && fail "SETUP_SKIP_VAULT=1 must not touch the vault"

touch "$tmp/fail-start"
: > "$calls"
out=$(run) || fail "a vault that does not start must not fail the setup"
echo "$out" | grep -q "did not start" || fail "it says that Obsidian did not start"

echo "setup script tests passed"
