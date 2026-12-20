#!/usr/bin/env bash
# Tests scripts/sync-docs.mjs in a throwaway copy of the repository layout.
# Run: scripts/tests/test-sync-docs.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp/scripts" "$tmp/vault/pages/main/Tutorials" "$tmp/vault/pages/_attachments"
cp "$root/scripts/sync-docs.mjs" "$tmp/scripts/"
book="$tmp/vault/pages/main"
echo "# Docs" > "$book/Documentation.md"
echo "# One" > "$book/Tutorials/One.md"
echo "# Home" > "$tmp/vault/pages/home.md"
echo "png" > "$tmp/vault/pages/_attachments/a.png"
run() { node "$tmp/scripts/sync-docs.mjs" "$@"; }
fail() { echo "FAIL: $1"; exit 1; }

run --check > /dev/null && fail "--check reports a missing copy"
run > /dev/null
[ -f "$tmp/docs/user-guide/main/Tutorials/One.md" ] || fail "copies the notes"
[ -f "$tmp/docs/user-guide/home.md" ] || fail "copies the home page"
[ -f "$tmp/docs/user-guide/_attachments/a.png" ] || fail "copies the images into _attachments"
run --check > /dev/null || fail "--check passes after a sync"

echo "# Changed" > "$book/Tutorials/One.md"
rm "$book/Documentation.md"
run --check > /dev/null && fail "--check sees a change"
[ -f "$tmp/docs/user-guide/main/Documentation.md" ] || fail "--check changes nothing"
run > /dev/null
grep -q Changed "$tmp/docs/user-guide/main/Tutorials/One.md" || fail "updates a changed note"
[ ! -e "$tmp/docs/user-guide/main/Documentation.md" ] || fail "removes a note gone from the vault"
mv "$book/Tutorials" "$tmp/vault/pages/Tutorials"
run > /dev/null
[ -f "$tmp/docs/user-guide/Tutorials/One.md" ] || fail "follows a moved folder"
[ ! -e "$tmp/docs/user-guide/main/Tutorials" ] || fail "removes a folder left empty"
[ -f "$tmp/docs/user-guide/_attachments/a.png" ] || fail "keeps the images when syncing the notes"
rm "$tmp/vault/pages/_attachments/a.png"
run > /dev/null
[ ! -e "$tmp/docs/user-guide/_attachments/a.png" ] || fail "removes an image gone from the vault"

rm -rf "$tmp/vault/pages"
run > /dev/null 2>&1 && fail "stops when a source folder is missing"
echo "sync-docs tests passed"
