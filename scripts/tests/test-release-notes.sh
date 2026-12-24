#!/usr/bin/env bash
# Tests scripts/release-notes.sh: it prints one version's section of a changelog, stops at the next
# version, does not mistake 1.0.1 for 1.0.10, and fails for a missing or empty section.
# Copied from osBase CMS's plugin repository (scripts/tests/test-release-notes.sh at b812e63), here with
# package.json's version.
# Run: scripts/tests/test-release-notes.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
notes="$root/scripts/release-notes.sh"
fail() { echo "FAIL: $*" >&2; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

cat >"$tmp/CHANGELOG.md" <<'MD'
# Changelog

## [1.0.10] - 2026-12-30

### Fixed

- Ten

## [1.0.2] - 2026-12-22

## [1.0.1] - 2026-12-21

Intro.

### Added

- One
MD

out=$("$notes" 1.0.1 "$tmp/CHANGELOG.md")
[ "$out" = "$(printf '\nIntro.\n\n### Added\n\n- One')" ] || fail "1.0.1: $out"

out=$("$notes" 1.0.10 "$tmp/CHANGELOG.md")
[ "$out" = "$(printf '\n### Fixed\n\n- Ten\n')" ] || fail "1.0.10: $out"

for v in 1.0.2 9.9.9; do
	set +e; out=$("$notes" "$v" "$tmp/CHANGELOG.md" 2>&1); code=$?; set -e
	[ "$code" = 1 ] || fail "$v exit code $code"
	[ "$out" = "$tmp/CHANGELOG.md has no section for $v" ] || fail "$v message: $out"
done

# the real changelog has a section for the version in package.json
"$notes" "$(node -p "require('$root/package.json').version")" "$root/CHANGELOG.md" >/dev/null || fail "CHANGELOG.md lacks package.json's version"
echo "release-notes: ok"
