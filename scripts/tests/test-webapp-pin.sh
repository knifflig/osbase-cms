#!/usr/bin/env bash
# Tests scripts/webapp-pin.mjs and scripts/webapp-check.sh offline, in a throwaway checkout (manifest.json,
# the scripts, node_modules linked): pinning a local zip writes pkg/webapp/webapp.json and status.css;
# a web app prerelease may be pinned for any plugin (the plugin pins the build); a zip that doesn't match
# its .sha256 file, one without status/status.css and a version that is none are refused and change
# nothing; --check reads the pin back with its source, the release a plugin version downloads it from
# (a prerelease: the pin itself, a release: the pin's x.y.z). webapp-check.sh, with stand-ins for gh (the
# release's state) and curl (its files), checks webapp-<pin> for a plugin prerelease and the release
# webapp-<x.y.z> for a plugin release, and refuses a draft or missing release, a web app prerelease for a
# plugin release ("promote the web app first"), and files that don't match.
# Run: scripts/tests/test-webapp-pin.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
fail() { echo "FAIL: $*" >&2; exit 1; }
tmp=$(mktemp -d)
[ -n "$tmp" ] && [ -d "$tmp" ] || fail "no temporary folder"
trap 'rm -rf "$tmp"' EXIT

repo=$tmp/repo
mkdir -p "$repo/scripts" "$repo/src/core/website" "$tmp/bin" "$tmp/z"
cp "$root/scripts/webapp-pin.mjs" "$root/scripts/webapp-check.sh" "$repo/scripts/"
cp "$root/src/core/website/webapp.ts" "$repo/src/core/website/"
ln -s "$root/node_modules" "$repo/node_modules"
echo '{"version": "1.1.1"}' > "$repo/manifest.json"
pin() { node "$repo/scripts/webapp-pin.mjs" "$@" --root "$repo" 2>&1; }

# a zip as the branch webapp's prerelease.yml makes it, with its .sha256 file
mkzip() { # FILE [with status/status.css: 1 (default) or 0]
  (cd "$root" && node --input-type=module -e '
    import fs from "node:fs";
    import { zipSync } from "fflate";
    const [out, css] = process.argv.slice(1);
    const files = { "index.html": new TextEncoder().encode("<title>App</title>") };
    if (css === "1") files["status/status.css"] = new TextEncoder().encode(":root { --ground: white; }\n");
    fs.writeFileSync(out, zipSync(files, { mtime: new Date(1980, 0, 1) }));' "$1" "${2:-1}")
  echo "$(sha256sum "$1" | cut -d' ' -f1)  $(basename "$1")" > "$1.sha256"
}
mkzip "$tmp/z/website-1.0.0.zip"
hash=$(cut -d' ' -f1 < "$tmp/z/website-1.0.0.zip.sha256")

out=$(pin 1.0.0-pre.1 --zip "$tmp/z/website-1.0.0.zip") || fail "main's plugin may pin a web app prerelease: $out"
echo "$out" | grep -q "needs a released web app" && fail "and is not told to repin for the release: $out"
[ "$(node -p "JSON.stringify(require('$repo/pkg/webapp/webapp.json'))")" = "{\"version\":\"1.0.0-pre.1\",\"sha256\":\"$hash\"}" ] || fail "webapp.json: $(cat "$repo/pkg/webapp/webapp.json")"
grep -q -- '--ground: white' "$repo/pkg/webapp/status.css" || fail "status.css is the zip's status/status.css"
out=$(pin --check) || fail "--check reads the pin: $out"
echo "$out" | grep -q '"version":"1.0.0-pre.1"' || fail "--check prints the pin: $out"
echo "$out" | grep -q '"source":"1.0.0-pre.1"' || fail "main's push (a prerelease) downloads it from webapp-1.0.0-pre.1: $out"

# a plugin release downloads the same build from the web app release: no new pin
out=$(pin --check --plugin-version 1.1.1) || fail "--check accepts a web app prerelease pin for the release 1.1.1: $out"
echo "$out" | grep -q '"source":"1.0.0"' || fail "the release 1.1.1 downloads it from webapp-1.0.0: $out"
out=$(pin --check --plugin-version 1.1.1-pre.2) || fail "--check for a plugin prerelease: $out"
echo "$out" | grep -q '"source":"1.0.0-pre.1"' || fail "a plugin prerelease downloads it from webapp-1.0.0-pre.1: $out"
out=$(pin --check --plugin-version 1.1) && fail "a plugin version that is none is refused: $out"
echo '{"version": "1.1.1-pre.3"}' > "$repo/manifest.json"
out=$(pin --check) || fail "a prerelease's manifest.json (1.1.1-pre.3): $out"
echo "$out" | grep -q '"source":"1.0.0-pre.1"' || fail "downloads from the pin: $out"
echo '{"version": "1.1.1"}' > "$repo/manifest.json"
out=$(pin 1.0.0 --zip "$tmp/z/website-1.0.0.zip") || fail "a released web app: $out"
out=$(pin --check --plugin-version 1.1.1) || fail "--check accepts it: $out"
echo "$out" | grep -q '"source":"1.0.0"' || fail "from webapp-1.0.0: $out"

# refused, and nothing changes
before=$(cat "$repo/pkg/webapp/webapp.json")
echo "$(printf 'ab%.0s' {1..32})  website-1.0.0.zip" > "$tmp/z/website-1.0.0.zip.sha256"
out=$(pin 1.0.0-pre.3 --zip "$tmp/z/website-1.0.0.zip") && fail "a zip that doesn't match its .sha256 is refused: $out"
echo "$out" | grep -q "its .sha256 file says" || fail "and says so: $out"
mkzip "$tmp/z/nocss.zip" 0
out=$(pin 1.0.0-pre.3 --zip "$tmp/z/nocss.zip") && fail "a zip without status/status.css is refused: $out"
echo "$out" | grep -q "no status/status.css" || fail "and says so: $out"
out=$(pin 1.0 --zip "$tmp/z/nocss.zip") && fail "a version that is none is refused: $out"
out=$(pin) && fail "no version: $out"
[ "$(cat "$repo/pkg/webapp/webapp.json")" = "$before" ] || fail "a refused pin changes nothing"

# webapp-check.sh: the release's state from gh (REST), its files from curl (stand-ins in $tmp/bin)
mkzip "$tmp/z/website-1.0.0.zip"
pin 1.0.0-pre.1 --zip "$tmp/z/website-1.0.0.zip" > /dev/null
# shellcheck disable=SC2016 # the stand-ins' own scripts
printf '%s\n' '#!/usr/bin/env bash' \
  '# gh api repos/<repo>/releases/tags/<tag> --jq ...: "<draft> <prerelease>" from $STATE, no release when it is empty' \
  'echo "gh $*" >> "$CALLS"' \
  '[ -n "${STATE:-}" ] || exit 1' \
  'echo "$STATE"' > "$tmp/bin/gh"
# shellcheck disable=SC2016 # the stand-ins' own scripts
printf '%s\n' '#!/usr/bin/env bash' \
  '# curl -fsSL -o FILE URL: the file of that name from $SERVED' \
  'echo "curl $*" >> "$CALLS"' \
  'cp "$SERVED/$(basename "$4")" "$3"' > "$tmp/bin/curl"
chmod +x "$tmp/bin/gh" "$tmp/bin/curl"
check() { PATH="$tmp/bin:$PATH" SERVED=$tmp/z CALLS=$tmp/calls bash "$repo/scripts/webapp-check.sh" "$@" "$tmp/dl" me/repo 2>&1; }
: > "$tmp/calls"
out=$(STATE="false true" check 1.1.1-pre.4) || fail "the pinned prerelease is there with its files: $out"
[ "$(tail -1 <<< "$out")" = 1.0.0-pre.1 ] || fail "prints the release checked: $out"
grep -q "releases/tags/webapp-1.0.0-pre.1" "$tmp/calls" || fail "asks for the release webapp-1.0.0-pre.1: $(cat "$tmp/calls")"
grep -q "https://github.com/me/repo/releases/download/webapp-1.0.0-pre.1/website-1.0.0.zip" "$tmp/calls" || fail "downloads website-1.0.0.zip from it: $(cat "$tmp/calls")"
out=$(STATE="" check 1.1.1-pre.4) && fail "no published release is refused: $out"
out=$(STATE="true true" check 1.1.1-pre.4) && fail "a draft is refused: $out"
# the release 1.1.1 with the same prerelease pin: the web app release webapp-1.0.0
: > "$tmp/calls"
out=$(STATE="false false" check 1.1.1) || fail "the release 1.1.1 takes the pinned build from the release webapp-1.0.0: $out"
[ "$(tail -1 <<< "$out")" = 1.0.0 ] || fail "prints the release checked: $out"
grep -q "releases/tags/webapp-1.0.0 " "$tmp/calls" || fail "asks for the release webapp-1.0.0: $(cat "$tmp/calls")"
grep -q "https://github.com/me/repo/releases/download/webapp-1.0.0/website-1.0.0.zip" "$tmp/calls" || fail "downloads website-1.0.0.zip from it: $(cat "$tmp/calls")"
out=$(STATE="" check 1.1.1) && fail "no web app release webapp-1.0.0 is refused: $out"
echo "$out" | grep -q "promote the web app first (Actions → Promote, target webapp)" || fail "and says to promote the web app: $out"
out=$(STATE="false true" check 1.1.1) && fail "a web app prerelease for a plugin release is refused: $out"
echo "$out" | grep -q "promote the web app first" || fail "and says to promote the web app: $out"
cp "$repo/pkg/webapp/status.css" "$tmp/status.css"
echo ':root {}' > "$repo/pkg/webapp/status.css"
out=$(STATE="false true" check 1.1.1-pre.4) && fail "a status.css that is not the zip's is refused: $out"
echo "$out" | grep -q "status.css is not" || fail "and says so: $out"
cp "$tmp/status.css" "$repo/pkg/webapp/status.css"
echo "x" >> "$tmp/z/website-1.0.0.zip"
out=$(STATE="false true" check 1.1.1-pre.4) && fail "a zip without the pinned hash is refused: $out"
echo "$out" | grep -q "has SHA-256" || fail "and says so: $out"
echo "webapp-pin: ok"
