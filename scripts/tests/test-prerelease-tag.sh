#!/usr/bin/env bash
# Tests scripts/prerelease-tag.sh against a local origin: the first prerelease of a version is
# <v>-pre.1; the next counts on from the highest (pre.10 after pre.9, not after pre.2); other versions'
# tags and webapp-* tags don't count; a released version (tag <v>) and a version that is no x.y.z fail.
# Run: scripts/tests/test-prerelease-tag.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
script=$root/scripts/prerelease-tag.sh
fail() { echo "FAIL: $*" >&2; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

git init -q --bare "$tmp/origin.git"
git init -q "$tmp/work"
cd "$tmp/work"
git -c user.name=t -c user.email=t@t commit -q --allow-empty -m one
git remote add origin "$tmp/origin.git"
git push -q origin HEAD:refs/heads/main 2> /dev/null
# the script reads the remote of its own checkout: a copy of it inside the test repository
mkdir -p scripts && cp "$script" scripts/ && echo '{"version": "1.1.1"}' > manifest.json
run() { bash scripts/prerelease-tag.sh "$@" 2>&1; }

[ "$(run)" = 1.1.1-pre.1 ] || fail "the first prerelease of manifest.json's version is 1.1.1-pre.1: $(run)"
for t in 1.1.1-pre.1 1.1.1-pre.2 1.1.1-pre.9 1.1.10-pre.4 1.1.0 webapp-1.1.1-pre.12 1.1.1-pre.x; do git tag "$t"; done
git push -q origin --tags 2> /dev/null
[ "$(run)" = 1.1.1-pre.10 ] || fail "after pre.9 comes pre.10 (numbers, not text; other versions and webapp-* left out): $(run)"
[ "$(run 1.1.10)" = 1.1.10-pre.5 ] || fail "another version counts its own: $(run 1.1.10)"
[ "$(run 1.2.0)" = 1.2.0-pre.1 ] || fail "a new version starts at pre.1: $(run 1.2.0)"
out=$(run 1.1.0) && fail "a released version fails: $out"
echo "$out" | grep -q "released already" || fail "and says so: $out"
out=$(run 1.1.1-pre.1) && fail "a version that is no x.y.z fails: $out"
out=$(run 1.1.1 nowhere) && fail "an unreachable remote fails: $out"
echo "prerelease-tag: ok"
