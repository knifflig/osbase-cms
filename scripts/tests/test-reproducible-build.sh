#!/usr/bin/env bash
# Tests that the release build (`npm run build`) gives the same main.js anywhere, as Obsidian's release
# check needs (it builds again with `npm ci && npm run build` and compares with the released main.js):
# this checkout's files (committed and new, not ignored) are copied into two folders at different
# paths, each its own git repository with a different commit and no tags, and built there. The two
# main.js must be byte for byte the same, carry the hash in pkg/website/website.sha256 and neither
# folder's path. Both copies use this checkout's node_modules (a link), so run `npm ci` first.
# Run: scripts/tests/test-reproducible-build.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }
[ -d "$root/node_modules" ] || fail "no node_modules in $root: run npm ci first"

copy() { # folder, commit date: a copy of the checkout as its own repository with one commit
  mkdir -p "$1"
  (cd "$root" && git ls-files -z --cached --others --exclude-standard | while IFS= read -r -d '' f; do [ -e "$f" ] && printf '%s\0' "$f"; done |
    xargs -0 tar -cf -) | tar -xf - -C "$1"
  ln -s "$root/node_modules" "$1/node_modules"
  git -C "$1" init -q
  git -C "$1" add -A
  GIT_AUTHOR_DATE=$2 GIT_COMMITTER_DATE=$2 git -C "$1" -c user.email=t@t -c user.name=t commit -q -m copy
}
copy "$tmp/a" 2001-01-01T00:00:00Z
copy "$tmp/somewhere/else/b" 2002-02-02T00:00:00Z
[ "$(git -C "$tmp/a" rev-parse HEAD)" != "$(git -C "$tmp/somewhere/else/b" rev-parse HEAD)" ] || fail "the copies have different commits"

for d in "$tmp/a" "$tmp/somewhere/else/b"; do
  (cd "$d" && npm run build > build.log 2>&1) || { tail -20 "$d/build.log"; fail "npm run build failed in $d"; }
done
a=$tmp/a/main.js b=$tmp/somewhere/else/b/main.js
cmp -s "$a" "$b" || fail "the two release builds differ: $(cmp "$a" "$b" || true)"
hash=$(tr -d '[:space:]' < "$root/pkg/website/website.sha256")
grep -q "$hash" "$a" || fail "main.js does not carry the hash in pkg/website/website.sha256"
grep -q "$tmp" "$a" && fail "main.js carries the path of the folder it was built in"
grep -q "\"$(git -C "$tmp/a" rev-parse --short HEAD)\"" "$a" && fail "main.js carries the commit"
echo "reproducible-build: ok ($(wc -c < "$a") bytes, the same in both folders)"
