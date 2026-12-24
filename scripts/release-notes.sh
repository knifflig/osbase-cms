#!/usr/bin/env bash
# Prints the description of a release: the lines under "## [<version>]" in CHANGELOG.md, up to the
# next version's heading. Exits 1 when the changelog has no section for the version, or an empty one.
# Run: scripts/release-notes.sh <version> [changelog]
# Copied from osBase CMS's plugin repository (scripts/release-notes.sh at b812e63).
# Own code: gh release create takes notes only from a file or a string, and none of the Keep a
# Changelog actions is pinned in this repository; one awk line does the job.
set -euo pipefail
version=${1:?usage: release-notes.sh <version> [changelog]}
changelog=${2:-CHANGELOG.md}
notes=$(awk -v h="## [$version]" 'index($0, h) == 1 { on = 1; next } on && /^## \[/ { exit } on' "$changelog")
if ! grep -q '[^[:space:]]' <<<"$notes"; then
	echo "$changelog has no section for $version" >&2
	exit 1
fi
printf '%s\n' "$notes"
