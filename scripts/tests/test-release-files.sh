#!/usr/bin/env bash
# Tests scripts/lib/release.sh offline: npm and curl are stand-ins. release_files: the release build is the
# plain `npm run build` and carries the pinned web app's hash; a prerelease's manifest.json has its
# version stamped, a release's is the committed one; a missing pin fails before any build; the checkout's
# main.js is the development build (`npm run build:dev`) again afterwards, also when the release build
# fails, lacks the hash or is interrupted. release_webapp: the pinned zip from WEBAPP_ZIP or downloaded
# from the release the plugin's tag downloads it from (a prerelease: webapp-<pin>; a release: the web
# app release webapp-<x.y.z>, else "promote the web app first"), both checked against the pin, with its
# index.html.
# Run: scripts/tests/test-release-files.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
[ -n "$tmp" ] && [ -d "$tmp" ] || { echo "FAIL: no temporary folder" >&2; exit 1; }
trap 'rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

repo=$tmp/repo
mkdir -p "$repo/scripts/lib" "$repo/src/core/website" "$repo/pkg/webapp" "$tmp/bin" "$tmp/z"
cp "$root/scripts/lib/release.sh" "$repo/scripts/lib/"
cp "$root/scripts/webapp-pin.mjs" "$repo/scripts/"
cp "$root/src/core/website/webapp.ts" "$repo/src/core/website/"
ln -s "$root/node_modules" "$repo/node_modules"
printf '{\n\t"id": "x",\n\t"version": "1.2.3"\n}\n' > "$repo/manifest.json"
pinhash=$(printf 'ab%.0s' {1..32})
printf '{ "version": "1.0.0-pre.1", "sha256": "%s" }\n' "$pinhash" > "$repo/pkg/webapp/webapp.json"
# npm run build: the release build, with the pinned hash (BROKEN: without it, FAIL: fails); npm run build:dev: the development build
cat > "$tmp/bin/npm" << 'EOF'
#!/usr/bin/env bash
echo "npm $*" >> calls
case "$*" in
  "run build")
    [ "${FAIL:-}" != 1 ] || { echo "release main" > main.js; exit 1; }
    [ "${BROKEN:-}" = 1 ] && echo "release main" > main.js || echo "release main $(node -p 'require("./pkg/webapp/webapp.json").sha256')" > main.js ;;
  "run build:dev") echo "dev main" > main.js ;;
  *) exit 2 ;;
esac
EOF
chmod +x "$tmp/bin/npm"

run() { # TAG env assignments...; runs release_files TAG out in the repo
  local tag=$1; shift
  # shellcheck disable=SC2016 # expanded by the inner shell
  (cd "$repo" && env PATH="$tmp/bin:$PATH" "$@" bash -c 'say() { echo "say: $*"; }; . scripts/lib/release.sh; release_files "$0" out; echo "rc=$? hash=$RELEASE_HASH"' "$tag" 2>&1)
}

echo "dev main" > "$repo/main.js"
out=$(run 1.2.3-pre.4 X=1)
echo "$out" | grep -q "rc=0 hash=$pinhash" || fail "a good prerelease: $out"
grep -q "release main $pinhash" "$repo/out/main.js" || fail "the release main.js carries the pinned hash"
[ "$(node -p "require('$repo/out/manifest.json').version")" = 1.2.3-pre.4 ] || fail "a prerelease's manifest.json has the stamped version"
[ "$(node -p "require('$repo/out/manifest.json').id")" = x ] || fail "and the rest as committed"
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "the development build is back after a release"
[ "$(cat "$repo/calls")" = "$(printf 'npm run build\nnpm run build:dev')" ] || fail "the release is the plain npm run build, then the development build: $(cat "$repo/calls")"
rm -rf "$repo/out" "$repo/calls"
out=$(run 1.2.3 X=1)
echo "$out" | grep -q "rc=0" || fail "a good release: $out"
cmp -s "$repo/manifest.json" "$repo/out/manifest.json" || fail "a release's manifest.json is the committed one"

# no pin: nothing is built, the reason is named
rm -rf "$repo/out" "$repo/calls"
mv "$repo/pkg/webapp/webapp.json" "$tmp/pin.json"
out=$(run 1.2.3 X=1) || true
echo "$out" | grep -q "rc=1" || fail "no pin fails: $out"
echo "$out" | grep -q "npm run webapp:pin" || fail "and says what to do: $out"
[ ! -f "$repo/calls" ] || fail "nothing is built without a pin: $(cat "$repo/calls")"
mv "$tmp/pin.json" "$repo/pkg/webapp/webapp.json"

out=$(run 1.2.3 BROKEN=1) || true
echo "$out" | grep -q "rc=1" || fail "a main.js without the hash fails: $out"
echo "$out" | grep -q "does not carry the pinned web app's hash" || fail "and says why: $out"
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "the development build is back after a main.js without the hash"
[ ! -f "$repo/out/main.js" ] || fail "no release main.js is copied then"

out=$(run 1.2.3 FAIL=1) || true
echo "$out" | grep -q "rc=1" || fail "a failed release build fails: $out"
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "the development build is back after a failed release build"

# the script ends during the release build (an interrupt): the EXIT trap restores the development build
cat > "$tmp/bin/npm" << 'EOF'
#!/usr/bin/env bash
if [ "$*" = "run build" ]; then echo "release main" > main.js; kill -TERM "$PPID"; else echo "dev main" > main.js; fi
EOF
(cd "$repo" && env PATH="$tmp/bin:$PATH" bash -c 'say() { :; }; trap "exit 143" TERM; . scripts/lib/release.sh; release_files 1.2.3 out' > /dev/null 2>&1) || true
[ "$(cat "$repo/main.js")" = "dev main" ] || fail "the development build is back after an interrupt"

# release_webapp: a local zip, then a download (curl stand-in serving $tmp/z)
(cd "$root" && node --input-type=module -e '
  import fs from "node:fs";
  import { zipSync } from "fflate";
  fs.writeFileSync(process.argv[1], zipSync({ "index.html": new TextEncoder().encode("<title>App</title>") }, { mtime: new Date(1980, 0, 1) }));' "$tmp/z/website-1.0.0.zip")
zhash=$(sha256sum "$tmp/z/website-1.0.0.zip" | cut -d' ' -f1)
printf '{ "version": "1.0.0-pre.1", "sha256": "%s" }\n' "$zhash" > "$repo/pkg/webapp/webapp.json"
: > "$repo/pkg/webapp/status.css"
# shellcheck disable=SC2016 # the stand-in's own script
printf '%s\n' '#!/usr/bin/env bash' 'echo "curl $*" >> "$CALLS"' 'cp "$SERVED/$(basename "$4")" "$3"' > "$tmp/bin/curl"
chmod +x "$tmp/bin/curl"
web() { # env assignments... (TAG: the plugin's tag, default the prerelease 1.2.3-pre.1)
  # shellcheck disable=SC2016 # expanded by the inner shell
  (cd "$repo" && env PATH="$tmp/bin:$PATH" SERVED="${SERVED:-$tmp/z}" CALLS="$tmp/calls" "$@" bash -c 'say() { echo "say: $*"; }; . scripts/lib/release.sh; release_webapp web "${TAG:-1.2.3-pre.1}"; echo "rc=$? $WEBAPP_TAG $WEBAPP_ZIP_NAME $WEBAPP_VERSION"' 2>&1)
}
: > "$tmp/calls"
out=$(web WEBAPP_ZIP="$tmp/z/website-1.0.0.zip")
echo "$out" | grep -q "rc=0 webapp-1.0.0-pre.1 website-1.0.0.zip" || fail "a local zip: $out"
[ "$(cat "$repo/web/index.html")" = "<title>App</title>" ] || fail "its index.html is taken out"
grep -q "^$zhash  website-1.0.0.zip" "$repo/web/website-1.0.0.zip.sha256" || fail "a .sha256 file is made for it"
[ ! -s "$tmp/calls" ] || fail "a local zip downloads nothing: $(cat "$tmp/calls")"
echo "$zhash  website-1.0.0.zip" > "$tmp/z/website-1.0.0.zip.sha256"
rm -rf "$repo/web"
out=$(web X=1)
echo "$out" | grep -q "rc=0" || fail "a download: $out"
grep -q "https://github.com/knifflig/osbase-cms/releases/download/webapp-1.0.0-pre.1/website-1.0.0.zip$" "$tmp/calls" || fail "from the release webapp-1.0.0-pre.1: $(cat "$tmp/calls")"
# the release 1.2.3 with the same prerelease pin: the same build from the web app release webapp-1.0.0
: > "$tmp/calls"
rm -rf "$repo/web"
out=$(web TAG=1.2.3)
echo "$out" | grep -q "rc=0 webapp-1.0.0 website-1.0.0.zip 1.0.0$" || fail "a release downloads from webapp-1.0.0: $out"
grep -q "https://github.com/knifflig/osbase-cms/releases/download/webapp-1.0.0/website-1.0.0.zip$" "$tmp/calls" || fail "from the release webapp-1.0.0: $(cat "$tmp/calls")"
mkdir -p "$tmp/none"
out=$(web TAG=1.2.3 SERVED="$tmp/none") || true
echo "$out" | grep -q "promote the web app first" || fail "no web app release: says to promote the web app: $out"
echo "$out" | grep -q "rc=0" && fail "and returns 1: $out"
echo "x" >> "$tmp/z/website-1.0.0.zip"
out=$(web X=1) || true
echo "$out" | grep -q "pkg/webapp/webapp.json pins" || fail "a zip without the pinned hash fails: $out"
echo "$out" | grep -q "rc=0" && fail "and returns 1: $out"

echo "release-files: ok"
