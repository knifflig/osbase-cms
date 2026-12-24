#!/usr/bin/env bash
# Which version a push to main releases, for .github/workflows/release.yml: the newest released version
# in CHANGELOG.md, the first heading "## [x.y.z] - <date>" ("## [Unreleased]" is never one), and
# whether it is new, that is, origin has no tag of that name yet. A new version must be manifest.json's
# version and have an entry in versions.json; else the script fails and says which is wrong. An old one
# (its tag exists) needs no check: nothing is released.
# Prints, for $GITHUB_OUTPUT:
#   version=<x.y.z>
#   new=true|false
# Run: scripts/release-version.sh [folder with CHANGELOG.md, manifest.json and versions.json]
#      (default: the repository's root; the tags are looked up with git ls-remote on origin)
# Own code: one awk line and two jq calls, like scripts/release-notes.sh; no Keep a Changelog action
# is pinned in this repository.
set -euo pipefail
dir=${1:-$(cd "$(dirname "$0")/.." && pwd)}
die() { echo "release-version: $*" >&2; exit 1; }

version=$(awk 'match($0, /^## \[[0-9]+\.[0-9]+\.[0-9]+[^]]*\] - /) { v = $0; sub(/^## \[/, "", v); sub(/\].*/, "", v); print v; exit }' "$dir/CHANGELOG.md")
[ -n "$version" ] || die "CHANGELOG.md has no released version (a heading \"## [x.y.z] - <date>\")"

code=0
git -C "$dir" ls-remote --exit-code --tags origin "refs/tags/$version" > /dev/null 2>&1 || code=$?
case $code in
  0) new=false ;;
  2) # origin answered and has no such tag
    manifest=$(jq -r .version "$dir/manifest.json")
    [ "$manifest" = "$version" ] || die "CHANGELOG.md's newest version $version is not manifest.json's version $manifest"
    jq -e --arg v "$version" 'has($v)' "$dir/versions.json" > /dev/null || die "versions.json has no entry for $version"
    new=true ;;
  *) die "could not read the tags of origin (git ls-remote exit code $code)" ;;
esac
echo "version=$version"
echo "new=$new"
