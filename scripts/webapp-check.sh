#!/usr/bin/env bash
# Checks the web app build pinned in pkg/webapp/webapp.json against the GitHub release the plugin
# version downloads it from, for the release workflows (release.yml for a prerelease, promote.yml with
# target plugin for a release) and release-check.sh:
#   - the release is webapp-<source> (scripts/webapp-pin.mjs --check, webappSource): for a plugin
#     prerelease x.y.z-pre.n the pin itself, webapp-<pin>; for a plugin release x.y.z the web app
#     release webapp-<x.y.z of the pin>;
#   - it is published, not a draft, and for a plugin release no prerelease (else: "promote the web app
#     first", Actions → Promote, target webapp);
#   - its website-<v>.zip has the pinned SHA-256, and so does its .sha256 file;
#   - pkg/webapp/status.css is the zip's status/status.css.
# Downloads the two files into DIR (curl, from the URLs the plugin downloads from; the release's state
# through gh's REST API, GITHUB_TOKEN). Prints the version of the release checked (<source>).
# Run: scripts/webapp-check.sh <plugin version> <dir> [repo (default: GITHUB_REPOSITORY, else knifflig/osbase-cms)]
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
plugin=${1:?usage: webapp-check.sh <plugin version> <dir> [repo]}
dir=${2:?usage: webapp-check.sh <plugin version> <dir> [repo]}
repo=${3:-${GITHUB_REPOSITORY:-knifflig/osbase-cms}}
# in a workflow run the message is an annotation of the run
die() { echo "${GITHUB_ACTIONS:+::error::}webapp-check: $*" >&2; exit 1; }

pin=$(node "$root/scripts/webapp-pin.mjs" --check --plugin-version "$plugin" --root "$root") || exit 1
version=$(jq -r .version <<< "$pin")
sha256=$(jq -r .sha256 <<< "$pin")
source=$(jq -r .source <<< "$pin")
tag="webapp-$source"
name="website-${source%-pre.*}.zip"
promote="promote the web app first (Actions → Promote, target webapp)"

# the REST API: a draft has no release by tag there, as nobody can download its files
if ! state=$(gh api "repos/$repo/releases/tags/$tag" --jq '"\(.draft) \(.prerelease)"' 2> /dev/null); then
  if [[ $plugin != *-pre.* ]]; then die "there is no published release $tag in $repo, which the release $plugin downloads the pinned web app $version from: $promote"; fi
  die "there is no published release $tag in $repo: publish it first (a push to the branch webapp makes prereleases)"
fi
[ "${state% *}" = false ] || die "$tag is a draft: nobody can download it; publish it"
if [[ $plugin != *-pre.* ]] && [ "${state#* }" != false ]; then
  die "$tag is a prerelease; the release $plugin downloads only from a web app release: $promote"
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
[ "$got" = "$sha256" ] || die "$tag's $name has SHA-256 $got, pkg/webapp/webapp.json pins $sha256 (another build: npm run webapp:pin <its version>)"
[ "$listed" = "$sha256" ] || die "$tag's $name.sha256 says $listed, pkg/webapp/webapp.json pins $sha256"
(cd "$root" && node --input-type=module -e '
import fs from "node:fs";
import { unzipSync } from "fflate";
const [zip, css] = process.argv.slice(1);
const f = unzipSync(new Uint8Array(fs.readFileSync(zip)), { filter: (e) => e.name === "status/status.css" })["status/status.css"];
process.exit(f !== undefined && Buffer.from(f).equals(fs.readFileSync(css)) ? 0 : 1);
' "$dir/$name" "$root/pkg/webapp/status.css") || die "pkg/webapp/status.css is not $name's status/status.css: npm run webapp:pin $version"
echo "webapp-check: the plugin $plugin downloads the pinned web app $version from $tag ($name, SHA-256 $sha256)" >&2
echo "$source"
