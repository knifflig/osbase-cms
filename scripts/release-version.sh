#!/usr/bin/env bash
# Prints the latest released version of CHANGELOG.md: the first heading `## [x.y.z] - YYYY-MM-DD`.
# A version listed as unreleased (`## [Unreleased]`, `## [x.y.z] - Unreleased`, or any heading with no
# date) is never taken: the release workflow publishes a prerelease only of a dated version, because a
# version is released by its merge into main and its changelog section can't change after that.
# Exits 1 when the changelog lists no released version.
# Run: scripts/release-version.sh [changelog]
# Own code: a grep over the headings; none of the Keep a Changelog actions is pinned in this repository.
set -euo pipefail
changelog=${1:-CHANGELOG.md}
version=$(grep -m1 -oE '^## \[[0-9]+\.[0-9]+\.[0-9]+\] - [0-9]{4}-[0-9]{2}-[0-9]{2}[[:space:]]*$' "$changelog" | sed -E 's/^## \[([^]]+)\].*/\1/') || true
if [ -z "$version" ]; then
	echo "$changelog lists no released version (## [x.y.z] - YYYY-MM-DD)" >&2
	exit 1
fi
printf '%s\n' "$version"
