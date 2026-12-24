#!/usr/bin/env bash
# Prints the tag of the web app's next prerelease, webapp-<version>-pre.<n>: n is the highest n of the
# remote's tags webapp-<version>-pre.<n>, plus 1 (1 when there is none). Fails (exit 1) when the remote
# has the tag webapp-<version>: that version is released, and the next prerelease needs a new version in
# package.json. For .github/workflows/prerelease.yml.
# Run: scripts/prerelease-tag.sh [version (default: package.json's)] [remote (default: origin)]
# Own code: no pinned action numbers prereleases; git ls-remote reads the tags without fetching them.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
version=${1:-$(node -p "require('$root/package.json').version")}
remote=${2:-origin}
if ! [[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
	echo "prerelease-tag: $version is not a version x.y.z" >&2
	exit 1
fi
tags=$(git -C "$root" ls-remote --tags --refs "$remote" "refs/tags/webapp-$version*" | sed 's#.*refs/tags/##')
if grep -qxF "webapp-$version" <<<"$tags"; then
	echo "prerelease-tag: webapp-$version is released already: raise the version in package.json (and CHANGELOG.md)" >&2
	exit 1
fi
prefix="webapp-$version-pre."
last=$(grep -F "$prefix" <<<"$tags" | sed "s#^webapp-$version-pre\.##" | grep -xE '[0-9]+' | sort -n | tail -n 1 || true)
echo "${prefix}$(( ${last:-0} + 1 ))"
