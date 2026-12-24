#!/usr/bin/env bash
# Simulates a release of this checkout locally, the way users and testers get it through BRAT, without
# a tag, a push or CI (.github/workflows/release.yml runs only on a pushed tag):
#   1. the release files release.yml would upload: for the release website-<version> the website app
#      (pkg/website/) as website-<version>.zip with its .sha256 file, whose hash must be the committed
#      pkg/website/website.sha256; for the plugin's release <version> main.js (the plain `npm run build`,
#      which writes that hash into it), manifest.json and styles.css when there is one; the same checks: the CHANGELOG.md section of the
#      version (the release's description) and its entry in versions.json; and the community directory's
#      automated review, which blocks installation on any Error; it must leave no warning either
#      (scripts/scan-like-obsidian.mjs --max-warnings 0)
#   2. a throwaway vault from the pinned seed (MOCKUPS_REF) with BRAT and without this plugin, in its
#      own Obsidian on its own DevTools port, not synced
#   3. BRAT installs the version in manifest.json as a frozen version; its GitHub requests are answered
#      from the local release files, as the two releases (scripts/lib/brat-install.js)
#   4. checks: BRAT added it, the plugin loads with that version, its files are the release files, it
#      downloads its website zip from the release website-<version>, the checksum matches and the
#      unpacked index.html is the built one, no other GitHub request was made
# Run: scripts/release-check.sh [--keep]   (--keep leaves the throwaway vault and Obsidian running)
set -euo pipefail
cd "$(dirname "$0")/.."
here=$PWD
say() { echo "release-check: $*"; }
die() { say "FAIL: $*"; exit 1; }
keep=0
[ "${1:-}" != --keep ] || keep=1

# shellcheck source=scripts/lib/env.sh
. scripts/lib/env.sh
# shellcheck source=scripts/lib/deps.sh
. scripts/lib/deps.sh
# shellcheck source=scripts/lib/release.sh
. scripts/lib/release.sh
load_conf

# 1. the release files
ensure_deps || die "the build failed"
ensure_app || die "the website app's build failed"
scan=$(node scripts/scan-like-obsidian.mjs --max-warnings 0 --warnings) || die "Obsidian's community scanner would find Errors or warnings:
$scan"
say "${scan##*$'\n'}"
version=$(node -p 'require("./manifest.json").version')
id=$(node -p 'require("./manifest.json").id')
bash scripts/release-notes.sh "$version" > /dev/null || die "CHANGELOG.md has no section for $version (release.yml needs it)"
node -e 'process.exit(Object.hasOwn(require("./versions.json"), process.argv[1]) ? 0 : 1)' "$version" ||
  die "versions.json has no entry for $version (release.yml needs it)"
repo=$(git remote get-url origin 2> /dev/null | sed -E 's#^(https://github.com/|git@github.com:)##; s#\.git$##; s#^http://[^/]+/git/##')
[[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || repo=knifflig/osbase-cms
work=$here/.setup-state/release
rm -rf "$work" && mkdir -p "$work/files"
# as release.yml: the website zip (its hash must be the committed one), then the plain release build;
# afterwards this checkout's development build again, also on a failure (scripts/lib/release.sh)
release_files "$version" "$work/files" || die "the release files could not be made"
hash=$RELEASE_HASH
assets=("website-$version.zip" "website-$version.zip.sha256")
files=(main.js manifest.json)
[ ! -f styles.css ] || files+=(styles.css)
say "release $version of $repo: ${files[*]}; release website-$version: ${assets[*]}"

# 2. the throwaway vault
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
[ "$(uname)" != Darwin ] || rm -rf "$HOME/Library/Caches/osbase-cms/website/${repo/\//__}/$version"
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

# 3. BRAT installs the release
config=$(node -e 'const a=process.argv.slice(1);console.log(JSON.stringify({ repo: a[0], version: a[1], id: a[2], dir: a[3], dist: a[4], sha256: a[5], assets: a[6].split(" "), files: a.slice(7) }))' \
  "$repo" "$version" "$id" "$work/files" "$here/pkg/website/dist" "$hash" "${assets[*]}" "${files[@]}")
script=$(node -e 'const fs=require("fs");process.stdout.write(fs.readFileSync(process.argv[1],"utf8").replace("__CONFIG__",process.argv[2]))' scripts/lib/brat-install.js "$config")
result=$(vault eval "$script") || die "BRAT's install raised an error: $result"

# 4. the checks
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
check "BRAT added $repo at $version" 'r.added'
check "BRAT keeps it as a frozen version" 'r.frozen'
check "the plugin loads" 'r.loaded'
check "with version $version" "r.version === '$version'"
check "its files are the release files" 'r.sameFiles'
check "it downloads its website from the release website-$version" "r.requests.some((u) => u.endsWith('/releases/download/website-$version/website-$version.zip'))"
check "the website's checksum matches and it is unpacked" 'r.website.stamp === true'
check "the unpacked index.html is the built one" 'r.website.index === true'
check "no other GitHub request" 'r.unexpected.length === 0'
[ "$failed" = 0 ] || die "$(node -e 'const r=JSON.parse(process.argv[1]);console.log(JSON.stringify({requests:r.requests,unexpected:r.unexpected,website:r.website}))' "$result")"
say "release $version installs through BRAT"
