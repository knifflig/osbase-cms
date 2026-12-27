#!/usr/bin/env bash
# Tests scripts/website-zip.mjs on a small fake build: the zip holds index.html, the assets and
# status/status.css (from dist-status), leaves out .vite/ and source maps, is the same bytes from two
# folders at two times, and its .sha256 file is sha256sum's. With a real build (dist/ and dist-status/
# after npm run build) it checks that zip's entries too, among them the publisher (export/publish.js and
# export/render.js), and that the publisher runs from the unpacked zip without node_modules.
# Run: scripts/tests/test-website-zip.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
zipper="$root/scripts/website-zip.mjs"
fail() { echo "FAIL: $*" >&2; exit 1; }
cd "$root"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
entries() { node --input-type=module -e "import { unzipSync } from 'fflate'; import fs from 'node:fs'; console.log(Object.keys(unzipSync(fs.readFileSync(process.argv[1]))).join('\n'))" "$1"; }

fake() {
	mkdir -p "$1/dist/assets" "$1/dist/.vite" "$1/dist/export" "$1/dist-status"
	echo '<!doctype html>' >"$1/dist/index.html"
	echo 'console.log(1)' >"$1/dist/assets/index-abc.js"
	echo '{}' >"$1/dist/assets/index-abc.js.map"
	echo '{}' >"$1/dist/.vite/manifest.json"
	echo 'export {}' >"$1/dist/export/render.js"
	echo 'export {}' >"$1/dist/export/publish.js"
	echo '.status{}' >"$1/dist-status/status.css"
}
fake "$tmp/a"
sleep 1
fake "$tmp/b"
touch -d '2001-01-01' "$tmp/b/dist/index.html"
(cd "$root" && node scripts/website-zip.mjs --dist "$tmp/a/dist" --status "$tmp/a/dist-status/status.css" --out "$tmp/a/out" --version 9.9.9 >"$tmp/a/hash" 2>/dev/null)
(cd "$tmp" && node "$zipper" --dist "$tmp/b/dist" --status "$tmp/b/dist-status/status.css" --out "$tmp/b/out" --version 9.9.9 >"$tmp/b/hash" 2>/dev/null)
cmp -s "$tmp/a/out/website-9.9.9.zip" "$tmp/b/out/website-9.9.9.zip" || fail "two zips of the same build differ"
[ "$(cat "$tmp/a/hash")" = "$(cat "$tmp/b/hash")" ] || fail "two hashes"
(cd "$tmp/a/out" && sha256sum -c --quiet website-9.9.9.zip.sha256) || fail ".sha256 file"
[ "$(cut -d' ' -f1 "$tmp/a/out/website-9.9.9.zip.sha256")" = "$(cat "$tmp/a/hash")" ] || fail "printed hash"
got=$(entries "$tmp/a/out/website-9.9.9.zip")
want=$(printf '%s\n' assets/index-abc.js export/publish.js export/render.js index.html status/status.css)
[ "$got" = "$want" ] || fail "entries: $got"

# a build that has its own status/status.css is refused
mkdir -p "$tmp/a/dist/status" && echo x >"$tmp/a/dist/status/status.css"
if node "$zipper" --dist "$tmp/a/dist" --status "$tmp/a/dist-status/status.css" --out "$tmp/c" --version 9.9.9 >/dev/null 2>&1; then fail "a dist with status/status.css"; fi
# no build: a clear error
if node "$zipper" --dist "$tmp/none" --out "$tmp/c" >/dev/null 2>&1; then fail "no build"; fi

# the real build, when there is one
if [ -f "$root/dist/index.html" ] && [ -f "$root/dist-status/status.css" ]; then
	node "$zipper" --out "$tmp/real" --version 0.0.0 >/dev/null 2>&1
	real=$(entries "$tmp/real/website-0.0.0.zip")
	grep -qx index.html <<<"$real" || fail "the build's zip has no index.html"
	grep -qx status/status.css <<<"$real" || fail "the build's zip has no status/status.css"
	grep -qx export/publish.js <<<"$real" || fail "the build's zip has no export/publish.js (the publisher)"
	grep -qx export/render.js <<<"$real" || fail "the build's zip has no export/render.js (the publisher's renderer)"
	# the publisher runs from the unpacked zip alone, outside this checkout (no node_modules above it):
	# without a CMS it names what to set, and on a wrong command line it shows its usage
	unpacked=$(mktemp -d); trap 'rm -rf "$tmp" "$unpacked"' EXIT
	node --input-type=module -e "import { unzipSync } from 'fflate'; import fs from 'node:fs'; import path from 'node:path'; for (const [name, data] of Object.entries(unzipSync(fs.readFileSync(process.argv[1])))) { const to = path.join(process.argv[2], name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, data); }" "$tmp/real/website-0.0.0.zip" "$unpacked/site"
	[ ! -e "$unpacked/node_modules" ] || fail "node_modules beside the unpacked zip"
	# a developer's own config (public/config.json, built into dist/) is no part of this test
	rm -f "$unpacked/site/config.json"
	out=$(cd "$unpacked/site" && env -u PUBLISH_SUPABASE_URL -u PUBLISH_SUPABASE_KEY -u PUBLISH_CMS_VAULT_ID node export/publish.js "$unpacked/out" 2>&1) && fail "the publisher ran without a CMS"
	grep -q 'Set PUBLISH_SUPABASE_URL, PUBLISH_SUPABASE_KEY, PUBLISH_CMS_VAULT_ID, or put a config.json' <<<"$out" || fail "the unpacked publisher: $out"
	code=0; out=$(cd "$unpacked/site" && node export/publish.js 2>&1) || code=$?
	if [ "$code" != 2 ] || ! grep -q 'usage: node export/publish.js <out> \[--site-url URL\] \[--images copy|alt\]' <<<"$out"; then
		fail "the unpacked publisher's usage ($code): $out"
	fi
	grep -q '\.map$' <<<"$real" && fail "the build's zip has source maps"
	grep -q '^\.vite/' <<<"$real" && fail "the build's zip has .vite/"
	cmp -s "$root/dist-status/status.css" <(node --input-type=module -e "import { unzipSync } from 'fflate'; import fs from 'node:fs'; process.stdout.write(unzipSync(fs.readFileSync(process.argv[1]))['status/status.css'])" "$tmp/real/website-0.0.0.zip") || fail "status/status.css is not dist-status/status.css"
	echo "test-website-zip: ok (and the build's zip)"
else
	echo "test-website-zip: ok (no build: npm run build checks the build's zip too)"
fi
