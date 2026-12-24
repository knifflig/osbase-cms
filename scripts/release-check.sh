#!/usr/bin/env bash
# Simulates a release of this checkout locally, the way testers and users get it through BRAT, without
# a tag, a push or CI (.github/workflows/release.yml makes a prerelease on every push to main,
# promote.yml with target plugin the release):
#   1. the release files the workflow would upload: main.js (the plain `npm run build`, which writes the
#      pinned web app of pkg/webapp/webapp.json into it), styles.css and manifest.json, its version stamped
#      <version>-pre.<n> for the prerelease (default; RELEASE_TAG names another) or as committed with
#      --release; the same checks: the pin is one (scripts/webapp-pin.mjs --check), the CHANGELOG.md
#      section of the version (the release's description, dated for --release) and its entry in
#      versions.json; and the community directory's automated review, which blocks installation on any
#      Error; it must leave no warning either (scripts/scan-like-obsidian.mjs --max-warnings 0)
#   2. the pinned web app build's release assets website-<v>.zip and .sha256, from the release the
#      plugin version downloads them from (src/core/website/webapp.ts, webappSource): the prerelease
#      downloads from webapp-<pin version>, --release from the web app release webapp-<x.y.z of the pin>
#      (which fails with "promote the web app first" until that release exists); downloaded from GitHub,
#      or the local zip WEBAPP_ZIP (before the release exists); they must have the pinned hash
#      (scripts/lib/release.sh)
#   3. a throwaway vault from the pinned seed (MOCKUPS_REF) with BRAT and without this plugin, in its
#      own Obsidian on its own DevTools port, not synced
#   4. BRAT installs the plugin's (pre)release as a frozen version; its GitHub requests are answered
#      from the local files, as the two releases (scripts/lib/brat-install.js)
#   5. checks: BRAT added it, the plugin loads with that version, its files are the release files, it
#      downloads its website zip from that web app release, the checksum matches and the unpacked
#      index.html is the zip's, no other GitHub request was made
# Run: scripts/release-check.sh [--release] [--keep]   (--keep leaves the throwaway vault and Obsidian running)
set -euo pipefail
cd "$(dirname "$0")/.."
here=$PWD
say() { echo "release-check: $*"; }
die() { say "FAIL: $*"; exit 1; }
keep=0 promoted=0
for a in "$@"; do
  case $a in
    --keep) keep=1 ;;
    --release) promoted=1 ;;
    *) die "unknown option $a (--release, --keep)" ;;
  esac
done

# shellcheck source=scripts/lib/env.sh
. scripts/lib/env.sh
# shellcheck source=scripts/lib/deps.sh
. scripts/lib/deps.sh
# shellcheck source=scripts/lib/release.sh
. scripts/lib/release.sh
load_conf

# 1. the release files
ensure_deps || die "the build failed"
scan=$(node scripts/scan-like-obsidian.mjs --max-warnings 0 --warnings) || die "Obsidian's community scanner would find Errors or warnings:
$scan"
say "${scan##*$'\n'}"
version=$(node -p 'require("./manifest.json").version')
id=$(node -p 'require("./manifest.json").id')
if [ "$promoted" = 1 ]; then tag=$version; else tag=${RELEASE_TAG:-$version-pre.1}; fi
[[ $tag =~ ^${version//./\.}(-pre\.[0-9]+)?$ ]] || die "RELEASE_TAG=$tag is no prerelease of $version"
bash scripts/release-notes.sh "$version" > /dev/null || die "CHANGELOG.md has no section for $version (release.yml needs it)"
if [ "$promoted" = 1 ]; then
  grep -qE "^## \[${version//./\\.}\] - [0-9]{4}-[0-9]{2}-[0-9]{2}$" CHANGELOG.md || die "CHANGELOG.md has no dated section for $version (promote.yml needs it)"
fi
node -e 'process.exit(Object.hasOwn(require("./versions.json"), process.argv[1]) ? 0 : 1)' "$version" ||
  die "versions.json has no entry for $version (release.yml needs it)"
node scripts/webapp-pin.mjs --check --plugin-version "$tag" > /dev/null || die "pkg/webapp/webapp.json is no pin the plugin $tag can use"
repo=$(git remote get-url origin 2> /dev/null | sed -E 's#^(https://github.com/|git@github.com:)##; s#\.git$##; s#^http://[^/]+/git/##')
[[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || repo=knifflig/osbase-cms
work=$here/.setup-state/release
rm -rf "$work" && mkdir -p "$work/files" "$work/webapp"
# as release.yml: the plain release build; afterwards this checkout's development build again, also on
# a failure (scripts/lib/release.sh)
release_files "$tag" "$work/files" || die "the release files could not be made"
hash=$RELEASE_HASH
# 2. the pinned web app's release (the plugin always downloads it from knifflig/osbase-cms)
release_webapp "$work/webapp" "$tag" || die "the pinned web app's release files could not be had"
assets=("$WEBAPP_ZIP_NAME" "$WEBAPP_ZIP_NAME.sha256")
files=(main.js manifest.json)
[ ! -f styles.css ] || files+=(styles.css)
if [ "$promoted" = 1 ]; then kind=release; else kind=prerelease; fi
say "$kind $tag of $repo: ${files[*]}; web app release $WEBAPP_TAG: ${assets[*]}"
[ "$repo" = knifflig/osbase-cms ] || say "note: the plugin downloads its web app from knifflig/osbase-cms, not $repo: the check answers for that repository"
repo=knifflig/osbase-cms

# 3. the throwaway vault
port=""
range=${DEVTOOLS_PORTS:-9400-9499}
for p in $(seq "${range#*-}" -1 "${range%-*}"); do
  (exec 3<> "/dev/tcp/127.0.0.1/$p") 2> /dev/null || { port=$p && break; }
done
[ -n "$port" ] || die "no free DevTools port in $range"
export DEV_VAULT_DIR=$work/vault DEV_STATE_DIR=$work/state DEV_PORT=$port DEV_NO_SYNC=1 DEV_PLUGIN=none
# the plugin unpacks its website into the computer's cache folder (src/adapters/website-files.ts): a
# throwaway one, so the check downloads it every time (on macOS the folder is ~/Library/Caches: remove it)
export XDG_CACHE_HOME=$work/cache
[ "$(uname)" != Darwin ] || rm -rf "$HOME/Library/Caches/osbase-cms/website/${repo/\//__}/$WEBAPP_VERSION"
DEV_CACHE_DIR="$(dirname "$(cd "$(git rev-parse --git-common-dir)" && pwd)")/.obsidian-cache"
export DEV_CACHE_DIR
vault() { node scripts/dev-vault.mjs "$@"; }
ref=${MOCKUPS_REF:?MOCKUPS_REF is not set (scripts/devstack.conf)}
git cat-file -e "$ref^{commit}" 2> /dev/null || git fetch -q origin mockups 2> /dev/null || true
mkdir -p "$DEV_VAULT_DIR"
git archive "$ref" | tar -x -C "$DEV_VAULT_DIR" || die "the seed $ref is not in this repository (git fetch origin mockups)"
vault prepare > /dev/null || die "the vault could not be prepared"
finish() {
  [ "$keep" = 1 ] && { say "kept: $DEV_VAULT_DIR, Obsidian on DevTools port $port"; return; }
  vault stop > /dev/null 2>&1 || true
  rm -rf "$work"
}
trap finish EXIT
vault start || die "Obsidian did not start (see $DEV_STATE_DIR/obsidian.log)"

# 4. BRAT installs the (pre)release
prerelease=false
[ "$promoted" = 1 ] || prerelease=true
config=$(node -e 'const a=process.argv.slice(1);console.log(JSON.stringify({ repo: a[0], version: a[1], prerelease: a[2] === "true", id: a[3], dir: a[4], webappTag: a[5], webappVersion: a[6], webappDir: a[7], index: a[8], sha256: a[9], assets: a[10].split(" "), files: a.slice(11) }))' \
  "$repo" "$tag" "$prerelease" "$id" "$work/files" "$WEBAPP_TAG" "$WEBAPP_VERSION" "$work/webapp" "$work/webapp/index.html" "$hash" "${assets[*]}" "${files[@]}")
script=$(node -e 'const fs=require("fs");process.stdout.write(fs.readFileSync(process.argv[1],"utf8").replace("__CONFIG__",process.argv[2]))' scripts/lib/brat-install.js "$config")
result=$(vault eval "$script") || die "BRAT's install raised an error: $result"

# 5. the checks
check() { # description, JavaScript condition on the result r
  if node -e 'const r=JSON.parse(process.argv[1]);process.exit(eval(process.argv[2])?0:1)' "$result" "$2"; then
    echo "ok - $1"
  else
    echo "not ok - $1"
    failed=1
  fi
}
failed=0
check "BRAT's requests went to the local release" 'r.swapped'
check "BRAT added $repo at $tag" 'r.added'
check "BRAT keeps it as a frozen version" 'r.frozen'
check "the plugin loads" 'r.loaded'
check "with version $tag" "r.version === '$tag'"
check "its files are the release files" 'r.sameFiles'
check "it downloads its website from the release $WEBAPP_TAG" "r.requests.some((u) => u.endsWith('/releases/download/$WEBAPP_TAG/$WEBAPP_ZIP_NAME'))"
check "the website's checksum matches and it is unpacked" 'r.website.stamp === true'
check "the unpacked index.html is the zip's" 'r.website.index === true'
check "no other GitHub request" 'r.unexpected.length === 0'
[ "$failed" = 0 ] || die "$(node -e 'const r=JSON.parse(process.argv[1]);console.log(JSON.stringify({requests:r.requests,unexpected:r.unexpected,website:r.website}))' "$result")"
say "$kind $tag installs through BRAT and opens the web app $WEBAPP_VERSION"
