#!/usr/bin/env bash
# Checks the web app pinned in pkg/webapp/webapp.json against its GitHub release, for the release
# workflows (release.yml for a prerelease, promote-plugin.yml for a release) and release-check.sh:
#   - the plugin version may use it (scripts/webapp-pin.mjs --check: a release x.y.z only a released
#     web app, a prerelease x.y.z-pre.n any);
#   - the release webapp-<version> is published, not a draft, and for a plugin release no prerelease;
#   - its website-<v>.zip has the pinned SHA-256, and so does its .sha256 file;
#   - pkg/webapp/status.css is the zip's status/status.css.
# Downloads the two files into DIR (curl, from the URLs the plugin downloads from; the release's state
# through gh's REST API, GITHUB_TOKEN). Prints the pinned version.
# Run: scripts/webapp-check.sh <plugin version> <dir> [repo (default: GITHUB_REPOSITORY, else knifflig/osbase-cms)]
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
plugin=${1:?usage: webapp-check.sh <plugin version> <dir> [repo]}
dir=${2:?usage: webapp-check.sh <plugin version> <dir> [repo]}
repo=${3:-${GITHUB_REPOSITORY:-knifflig/osbase-cms}}
die() { echo "webapp-check: $*" >&2; exit 1; }

pin=$(node "$root/scripts/webapp-pin.mjs" --check --plugin-version "$plugin" --root "$root") || exit 1
version=$(jq -r .version <<< "$pin")
sha256=$(jq -r .sha256 <<< "$pin")
base=${version%-pre.*}
tag="webapp-$version"
name="website-$base.zip"

# the REST API: a draft has no release by tag there, as nobody can download its files
state=$(gh api "repos/$repo/releases/tags/$tag" --jq '"\(.draft) \(.prerelease)"' 2> /dev/null) ||
  die "there is no published release $tag in $repo: publish it first (a push to the branch webapp makes prereleases, promote-webapp.yml releases)"
[ "${state% *}" = false ] || die "$tag is a draft: nobody can download it; publish it"
if [[ $plugin != *-pre.* ]] && [ "${state#* }" != false ]; then
  die "$tag is a prerelease; the release $plugin may use only a released web app: run promote-webapp.yml, then npm run webapp:pin ${version%-pre.*}"
fi

mkdir -p "$dir" && dir=$(cd "$dir" && pwd)
rm -f "$dir/$name" "$dir/$name.sha256"
# the public download URLs, the ones the plugin uses (src/core/website/release.ts)
url="https://github.com/$repo/releases/download/$tag/$name"
if ! { curl -fsSL -o "$dir/$name" "$url" && curl -fsSL -o "$dir/$name.sha256" "$url.sha256"; }; then
  die "could not download $url and its .sha256"
fi
[ -f "$dir/$name" ] && [ -f "$dir/$name.sha256" ] || die "$tag lacks $name or $name.sha256"
got=$(sha256sum "$dir/$name" | cut -d' ' -f1)
listed=$(awk '{ print tolower($1); exit }' "$dir/$name.sha256")
[ "$got" = "$sha256" ] || die "$tag's $name has SHA-256 $got, pkg/webapp/webapp.json pins $sha256: npm run webapp:pin $version"
[ "$listed" = "$sha256" ] || die "$tag's $name.sha256 says $listed, pkg/webapp/webapp.json pins $sha256"
(cd "$root" && node --input-type=module -e '
import fs from "node:fs";
import { unzipSync } from "fflate";
const [zip, css] = process.argv.slice(1);
const f = unzipSync(new Uint8Array(fs.readFileSync(zip)), { filter: (e) => e.name === "status/status.css" })["status/status.css"];
process.exit(f !== undefined && Buffer.from(f).equals(fs.readFileSync(css)) ? 0 : 1);
' "$dir/$name" "$root/pkg/webapp/status.css") || die "pkg/webapp/status.css is not $name's status/status.css: npm run webapp:pin $version"
echo "webapp-check: the plugin $plugin uses $tag ($name, SHA-256 $sha256)" >&2
echo "$version"
