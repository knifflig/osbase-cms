#!/usr/bin/env bash
# Tests scripts/lib/release.sh offline: npm and scripts/website-zip.mjs are stand-ins. Checks: the
# release files carry the website's hash; the release build is the plain `npm run build` (no hash passed
# in: it reads the committed pkg/website/website.sha256); a stale committed hash fails before any
# build; the checkout's main.js is the development build (`npm run build:dev`) again afterwards, also
# when the release build fails or lacks the hash.
# Run: scripts/tests/test-release-files.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

repo=$tmp/repo
mkdir -p "$repo/scripts/lib" "$repo/pkg/website" "$tmp/bin"
cp "$root/scripts/lib/release.sh" "$repo/scripts/lib/"
echo '{"version":"1.2.3"}' > "$repo/manifest.json"
cat > "$repo/scripts/website-zip.mjs" << 'EOF2'
import fs from 'node:fs';
const out = process.argv[process.argv.indexOf('--out') + 1];
fs.writeFileSync(`${out}/website-1.2.3.zip`, 'zip');
console.log('ab'.repeat(32));
EOF2
printf '%s\n' "$(printf 'ab%.0s' {1..32})" > "$repo/pkg/website/website.sha256"
# npm run build: the release build, with the committed hash (BROKEN: without it, FAIL: fails); a hash
# passed in WEBSITE_SHA256 is ignored, as esbuild.config.mjs does. npm run build:dev: the development build
cat > "$tmp/bin/npm" << 'EOF2'
#!/usr/bin/env bash
echo "npm $*" >> calls
case "$*" in
  "run build")
    [ "${FAIL:-}" != 1 ] || { echo "release main" > main.js; exit 1; }
    [ "${BROKEN:-}" = 1 ] && echo "release main" > main.js || echo "release main $(cat pkg/website/website.sha256)" > main.js ;;
  "run build:dev") echo "dev main" > main.js ;;
  *) exit 2 ;;
esac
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
[ "$(cat "$repo/calls")" = "$(printf 'npm run build\nnpm run build:dev')" ] || fail "the release is the plain npm run build, then the development build: $(cat "$repo/calls")"

# a committed hash that is not the website's: nothing is built, the reason is named
rm -rf "$repo/out" "$repo/calls"
echo "cd$(printf 'cd%.0s' {1..31})" > "$repo/pkg/website/website.sha256"
out=$(run X=1) || true
echo "$out" | grep -q "rc=1" || fail "a stale pkg/website/website.sha256 fails: $out"
echo "$out" | grep -q "run npm run website:hash" || fail "and says what to do: $out"
[ ! -f "$repo/calls" ] || fail "nothing is built with a stale hash: $(cat "$repo/calls")"
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "main.js stays the development build"
printf '%s\n' "$(printf 'ab%.0s' {1..32})" > "$repo/pkg/website/website.sha256"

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
if [ "$*" = "run build" ]; then echo "release main" > main.js; kill -TERM "$PPID"; else echo "dev main" > main.js; fi
EOF2
(cd "$repo" && env PATH="$tmp/bin:$PATH" bash -c 'say() { :; }; trap "exit 143" TERM; . scripts/lib/release.sh; release_files 1.2.3 out' > /dev/null 2>&1) || true
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "the development build is back after an interrupt"

echo "release-files: ok"
