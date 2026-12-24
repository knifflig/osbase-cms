#!/usr/bin/env bash
# Tests scripts/prerelease-tag.sh against a fake origin (a bare repository with tags): the first
# prerelease of a version is pre.1, the next one counts on from the highest (pre.10 after pre.9, not
# after pre.2), other versions' and odd tags don't count, and a released version fails.
# Run: scripts/tests/test-prerelease-tag.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
script="$root/scripts/prerelease-tag.sh"
fail() { echo "FAIL: $*" >&2; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

git init -q --bare "$tmp/origin.git"
commit=$(git --git-dir="$tmp/origin.git" -c user.name=t -c user.email=t@example.invalid commit-tree -m one "$(git --git-dir="$tmp/origin.git" mktree </dev/null)")
tag() { git --git-dir="$tmp/origin.git" update-ref "refs/tags/$1" "$commit"; }
next() { "$script" "$1" "$tmp/origin.git"; }

[ "$(next 1.0.0)" = webapp-1.0.0-pre.1 ] || fail "no tags: $(next 1.0.0)"

tag webapp-1.0.0-pre.1
tag webapp-1.0.0-pre.2
tag webapp-1.0.0-pre.9
tag webapp-1.0.1-pre.40
tag webapp-1.0.0-pre.x
tag webapp-1.0.00-pre.70
tag 1.0.0-pre.50
[ "$(next 1.0.0)" = webapp-1.0.0-pre.10 ] || fail "after pre.9: $(next 1.0.0)"
tag webapp-1.0.0-pre.10
[ "$(next 1.0.0)" = webapp-1.0.0-pre.11 ] || fail "after pre.10: $(next 1.0.0)"
[ "$(next 1.0.1)" = webapp-1.0.1-pre.41 ] || fail "1.0.1: $(next 1.0.1)"
[ "$(next 1.1.0)" = webapp-1.1.0-pre.1 ] || fail "1.1.0: $(next 1.1.0)"

tag webapp-1.0.0
set +e; out=$(next 1.0.0 2>&1); code=$?; set -e
[ "$code" = 1 ] || fail "released: exit code $code ($out)"
[[ $out == *"webapp-1.0.0 is released already"* ]] || fail "released: $out"

set +e; out=$(next 1.0 2>&1); code=$?; set -e
[ "$code" = 1 ] || fail "bad version: exit code $code"

# the default version is package.json's
v=$(node -p "require('$root/package.json').version")
[ "$("$script" "" "$tmp/origin.git" 2>&1 || true)" = "$(next "$v" 2>&1 || true)" ] || fail "default version"
echo "test-prerelease-tag: ok"
