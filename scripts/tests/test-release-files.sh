#!/usr/bin/env bash
# Tests scripts/lib/release.sh offline: npm and scripts/website-zip.mjs are stand-ins. Checks: the
# release files carry the website's hash; the checkout's main.js is the development build again
# afterwards, also when the release build fails or lacks the hash.
# Run: scripts/tests/test-release-files.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

repo=$tmp/repo
mkdir -p "$repo/scripts/lib" "$tmp/bin"
cp "$root/scripts/lib/release.sh" "$repo/scripts/lib/"
echo '{"version":"1.2.3"}' > "$repo/manifest.json"
cat > "$repo/scripts/website-zip.mjs" << 'EOF2'
import fs from 'node:fs';
const out = process.argv[process.argv.indexOf('--out') + 1];
fs.writeFileSync(`${out}/website-1.2.3.zip`, 'zip');
console.log('ab'.repeat(32));
EOF2
# npm run build: a release build when WEBSITE_SHA256 is set (BROKEN: without the hash, FAIL: fails)
cat > "$tmp/bin/npm" << 'EOF2'
#!/usr/bin/env bash
if [ -n "${WEBSITE_SHA256:-}" ]; then
  [ "${FAIL:-}" != 1 ] || { echo "release main" > main.js; exit 1; }
  [ "${BROKEN:-}" = 1 ] && echo "release main" > main.js || echo "release main $WEBSITE_SHA256" > main.js
else
  echo "dev main" > main.js
fi
EOF2
chmod +x "$tmp/bin/npm"

run() { # env assignments...; runs release_files 1.2.3 out in the repo
  # shellcheck disable=SC2016 # expanded by the inner shell
  (cd "$repo" && env PATH="$tmp/bin:$PATH" "$@" bash -c 'say() { echo "say: $*"; }; . scripts/lib/release.sh; release_files 1.2.3 out; echo "rc=$? hash=$RELEASE_HASH"' 2>&1)
}

echo "dev main" > "$repo/main.js"
out=$(run X=1)
echo "$out" | grep -q "rc=0 hash=$(printf 'ab%.0s' {1..32})" || fail "a good release: $out"
grep -q "release main abab" "$repo/out/main.js" || fail "the release main.js carries the hash"
[ -f "$repo/out/manifest.json" ] || fail "manifest.json is a release file"
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "the development build is back after a release"

rm -rf "$repo/out"
out=$(run BROKEN=1) || true
echo "$out" | grep -q "rc=1" || fail "a main.js without the hash fails: $out"
echo "$out" | grep -q "does not carry the website's hash" || fail "and says why: $out"
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "the development build is back after a main.js without the hash"
[ ! -f "$repo/out/main.js" ] || fail "no release main.js is copied then"

out=$(run FAIL=1) || true
echo "$out" | grep -q "rc=1" || fail "a failed release build fails: $out"
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "the development build is back after a failed release build"

# the script ends during the release build (an interrupt): the EXIT trap restores the development build
cat > "$tmp/bin/npm" << 'EOF2'
#!/usr/bin/env bash
if [ -n "${WEBSITE_SHA256:-}" ]; then echo "release main" > main.js; kill -TERM "$PPID"; else echo "dev main" > main.js; fi
EOF2
(cd "$repo" && env PATH="$tmp/bin:$PATH" bash -c 'say() { :; }; trap "exit 143" TERM; . scripts/lib/release.sh; release_files 1.2.3 out' > /dev/null 2>&1) || true
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "the development build is back after an interrupt"

echo "release-files: ok"
