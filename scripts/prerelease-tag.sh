#!/usr/bin/env bash
# Prints the tag of the plugin's next prerelease, <version>-pre.<n>: n is the highest n of the remote's
# tags <version>-pre.<n>, plus 1 (1 when there is none). Fails (exit 1) when the remote has the tag
# <version>: that version is released, and the next prerelease needs a new version in manifest.json
# (npm version). For .github/workflows/release.yml; the web app's branch has its twin for webapp-* tags.
# Run: scripts/prerelease-tag.sh [version (default: manifest.json's)] [remote (default: origin)]
# Own code: no pinned action numbers prereleases; git ls-remote reads the tags without fetching them.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
version=${1:-$(node -p "require('$root/manifest.json').version")}
remote=${2:-origin}
if ! [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "prerelease-tag: $version is not a version x.y.z" >&2
  exit 1
fi
tags=$(git -C "$root" ls-remote --tags --refs "$remote" "refs/tags/$version*") || {
  echo "prerelease-tag: could not read the tags of $remote" >&2
  exit 1
}
# shellcheck disable=SC2001 # one prefix off every line
tags=$(sed 's#.*refs/tags/##' <<< "$tags")
if grep -qxF "$version" <<< "$tags"; then
  echo "prerelease-tag: $version is released already: raise the version (npm version patch, CHANGELOG.md)" >&2
  exit 1
fi
prefix="$version-pre."
last=$(grep -F "$prefix" <<< "$tags" | sed "s#^$version-pre\.##" | grep -xE '[0-9]+' | sort -n | tail -n 1 || true)
echo "${prefix}$((${last:-0} + 1))"
