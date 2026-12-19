#!/usr/bin/env bash
# Tests scripts/sync-docs.mjs in a throwaway copy of the repository layout.
# Run: scripts/tests/test-sync-docs.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$tmp/scripts" "$tmp/vault/content/posts/obsidian-supabase-cms/Tutorials" "$tmp/vault/content/_attachments/obsidian-supabase-cms"
cp "$root/scripts/sync-docs.mjs" "$tmp/scripts/"
book="$tmp/vault/content/posts/obsidian-supabase-cms"
echo "# Docs" > "$book/Documentation.md"
echo "# One" > "$book/Tutorials/One.md"
echo "png" > "$tmp/vault/content/_attachments/obsidian-supabase-cms/a.png"
run() { node "$tmp/scripts/sync-docs.mjs" "$@"; }
fail() { echo "FAIL: $1"; exit 1; }

run --check > /dev/null && fail "--check reports a missing copy"
run > /dev/null
[ -f "$tmp/docs/user-guide/Tutorials/One.md" ] || fail "copies the notes"
[ -f "$tmp/docs/user-guide/_attachments/a.png" ] || fail "copies the images into _attachments"
run --check > /dev/null || fail "--check passes after a sync"

echo "# Changed" > "$book/Tutorials/One.md"
rm "$book/Documentation.md"
run --check > /dev/null && fail "--check sees a change"
[ -f "$tmp/docs/user-guide/Documentation.md" ] || fail "--check changes nothing"
run > /dev/null
grep -q Changed "$tmp/docs/user-guide/Tutorials/One.md" || fail "updates a changed note"
[ ! -e "$tmp/docs/user-guide/Documentation.md" ] || fail "removes a note gone from the vault"
[ -f "$tmp/docs/user-guide/_attachments/a.png" ] || fail "keeps the images when syncing the notes"

rm -rf "$tmp/vault/content/_attachments"
run > /dev/null 2>&1 && fail "stops when a source folder is missing"
echo "sync-docs tests passed"
