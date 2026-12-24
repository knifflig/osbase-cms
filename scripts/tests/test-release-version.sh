#!/usr/bin/env bash
# Tests scripts/release-version.sh against a local origin: it takes the newest released version of the
# changelog (never [Unreleased], 1.0.10 above 1.0.9 as written), says new while origin has no tag of it
# and old once it has, and fails clearly for a new version that is not manifest.json's or has no
# versions.json entry, a changelog without a released version, and an origin it can't read.
# Run: scripts/tests/test-release-version.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
script=$root/scripts/release-version.sh
fail() { echo "FAIL: $*" >&2; exit 1; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
git() { command git -c user.email=t@t -c user.name=t -c init.defaultBranch=main -c push.negotiate=false "$@"; }

git init -q --bare "$tmp/origin.git"
repo=$tmp/repo
git init -q "$repo"
git -C "$repo" remote add origin "$tmp/origin.git"
cat > "$repo/CHANGELOG.md" << 'MD'
# Changelog

## [Unreleased]

- Not yet

## [1.0.10] - 2026-12-30

- Ten

## [1.0.9] - 2026-12-29
MD
echo '{"version":"1.0.10"}' > "$repo/manifest.json"
echo '{"1.0.9":"1.13.2","1.0.10":"1.13.2"}' > "$repo/versions.json"
git -C "$repo" add -A && git -C "$repo" commit -q -m base && git -C "$repo" push -q origin HEAD:main
git -C "$repo" tag 1.0.9 && git -C "$repo" push -q origin 1.0.9

out=$(bash "$script" "$repo")
[ "$out" = "$(printf 'version=1.0.10\nnew=true')" ] || fail "a version without a tag on origin is new: $out"

# a tag only in the local clone is not on origin: still new
git -C "$repo" tag 1.0.10
out=$(bash "$script" "$repo")
[ "$out" = "$(printf 'version=1.0.10\nnew=true')" ] || fail "only origin's tags count: $out"
git -C "$repo" push -q origin 1.0.10
out=$(bash "$script" "$repo")
[ "$out" = "$(printf 'version=1.0.10\nnew=false')" ] || fail "a version with its tag on origin is not new: $out"

# an old version is not checked against manifest.json: nothing is released
echo '{"version":"2.0.0"}' > "$repo/manifest.json"
out=$(bash "$script" "$repo")
[ "$out" = "$(printf 'version=1.0.10\nnew=false')" ] || fail "an old version needs no check: $out"

expect_fail() { # message, expected text
  set +e; out=$(bash "$script" "$repo" 2>&1); code=$?; set -e
  [ "$code" = 1 ] || fail "$1: exit code $code ($out)"
  echo "$out" | grep -qF "$2" || fail "$1: $out"
}
# a new version, below an [Unreleased] heading this time
{ printf '# Changelog\n\n## [1.1.0] - 2026-12-31\n\n- Eleven\n\n'; tail -n +3 "$repo/CHANGELOG.md"; } > "$tmp/c" && mv "$tmp/c" "$repo/CHANGELOG.md"
expect_fail "a new version that is not manifest.json's" "newest version 1.1.0 is not manifest.json's version 2.0.0"
echo '{"version":"1.1.0"}' > "$repo/manifest.json"
expect_fail "a new version without a versions.json entry" "versions.json has no entry for 1.1.0"
echo '{"1.1.0":"1.13.2"}' > "$repo/versions.json"
out=$(bash "$script" "$repo")
[ "$out" = "$(printf 'version=1.1.0\nnew=true')" ] || fail "the first released heading counts, wherever [Unreleased] is: $out"

printf '# Changelog\n\n## [Unreleased]\n\n- Soon\n' > "$repo/CHANGELOG.md"
expect_fail "a changelog with no released version" "CHANGELOG.md has no released version"

git -C "$repo" checkout -q -- CHANGELOG.md
git -C "$repo" remote set-url origin "$tmp/nowhere.git"
expect_fail "an origin that can't be read" "could not read the tags of origin"
echo "release-version: ok"
