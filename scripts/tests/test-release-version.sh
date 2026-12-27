#!/usr/bin/env bash
# Tests scripts/release-version.sh: it takes the first dated version of a changelog and never a version
# listed as unreleased (## [Unreleased], ## [x.y.z] - Unreleased, no date), and fails when none is dated.
# Run: scripts/tests/test-release-version.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
rv="$root/scripts/release-version.sh"
fail() { echo "FAIL: $*" >&2; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

check() { # <expected> <changelog text>
	printf '%s\n' "$2" >"$tmp/CHANGELOG.md"
	out=$("$rv" "$tmp/CHANGELOG.md") || fail "no version for: $2"
	[ "$out" = "$1" ] || fail "expected $1, got $out for: $2"
}

check 1.1.1 "$(printf '# Changelog\n\n## [1.1.2] - Unreleased\n\n- Two\n\n## [1.1.1] - 2026-12-24\n\n- One\n')"
check 1.1.1 "$(printf '# Changelog\n\n## [Unreleased]\n\n### 1.1.2\n\n## [1.1.1] - 2026-12-24\n')"
check 1.1.1 "$(printf '## [1.1.2]\n\n## [1.1.1] - 2026-12-24\n')"
check 1.1.2 "$(printf '## [1.1.2] - 2026-12-27\n\n## [1.1.1] - 2026-12-24\n')"
check 1.0.10 "$(printf '## [1.0.10] - 2026-12-30\n\n## [1.0.9] - 2026-12-29\n')"
# a date that is not the whole rest of the heading is no date
check 1.1.1 "$(printf '## [1.1.2] - 2026-12-27 (unreleased)\n\n## [1.1.1] - 2026-12-24\n')"

printf '# Changelog\n\n## [Unreleased]\n\n## [1.0.0] - Unreleased\n' >"$tmp/CHANGELOG.md"
set +e; out=$("$rv" "$tmp/CHANGELOG.md" 2>&1); code=$?; set -e
[ "$code" = 1 ] || fail "no dated version: exit code $code"
[ "$out" = "$tmp/CHANGELOG.md lists no released version (## [x.y.z] - YYYY-MM-DD)" ] || fail "message: $out"

# this repository's own changelog has a released version
"$rv" "$root/CHANGELOG.md" >/dev/null || fail "CHANGELOG.md lists no released version"
# the release workflow's own step "Version and tag" (release.yml), with a stub gh that knows which
# releases exist: a version listed as unreleased is never taken, and an existing release ends the
# run successfully with released=true and nothing else done
step=$(awk '/- name: Version and tag/ { on = 1; next } on && /run: \|/ { body = 1; next }
	body && /[^ ]/ && !/^                  / { exit } body { sub(/^                  /, ""); print }' "$root/.github/workflows/release.yml")
grep -q 'scripts/release-version.sh' <<<"$step" || fail "release.yml's step Version and tag does not use scripts/release-version.sh"
run_step() { # <changelog> <manifest version> <existing releases...>; GITHUB_OUTPUT in $out, exit code in $code
	local dir="$tmp/run"; rm -rf "$dir"; mkdir -p "$dir/scripts" "$dir/bin"
	cp "$rv" "$root/scripts/release-notes.sh" "$dir/scripts/"
	printf '%s\n' "$1" >"$dir/CHANGELOG.md"
	printf '{"version": "%s"}\n' "$2" >"$dir/manifest.json"
	printf '{"%s": "1.13.2"}\n' "$2" >"$dir/versions.json"
	shift 2
	printf '%s\n' "$@" >"$dir/releases"
	# gh release view <tag> succeeds for the releases listed in RELEASES
	cat >"$dir/bin/gh" <<'STUB'
#!/usr/bin/env bash
[ "$1 $2" = "release view" ] && grep -qxF "$3" "$RELEASES"
STUB
	cat >"$dir/scripts/prerelease-tag.sh" <<'STUB'
#!/usr/bin/env bash
echo "$1-pre.1"
STUB
	chmod +x "$dir/bin/gh"
	: >"$dir/out"
	set +e
	(cd "$dir" && RELEASES="$dir/releases" PATH="$dir/bin:$PATH" GITHUB_OUTPUT="$dir/out" GITHUB_SHA=abc bash -e -c "$step") >"$dir/log" 2>&1
	code=$?
	set -e
	out=$(cat "$dir/out")
}
two_one=$(printf '## [1.1.2] - Unreleased\n\n- Two\n\n## [1.1.1] - 2026-12-24\n\n- One\n')
run_step "$two_one" 1.1.2 1.1.1
[ "$code" = 0 ] || fail "1.1.2 unreleased, 1.1.1 released: exit $code ($(cat "$tmp/run/log"))"
[ "$out" = "$(printf 'version=1.1.1\nreleased=true')" ] || fail "1.1.2 unreleased, 1.1.1 released: $out"
grep -q '::notice::1.1.1, the latest released version of CHANGELOG.md, is released already' "$tmp/run/log" || fail "no notice: $(cat "$tmp/run/log")"
run_step "$(printf '## [1.1.2] - 2026-12-27\n\n- Two\n\n## [1.1.1] - 2026-12-24\n')" 1.1.2 1.1.1
if [ "$code" != 0 ] || [ "$out" != "$(printf 'version=1.1.2\nreleased=false\ntag=1.1.2-pre.1')" ]; then
	fail "1.1.2 dated: exit $code, $out"
fi
run_step "$(printf '## [1.1.2] - 2026-12-27\n\n- Two\n')" 1.1.1 1.1.1
if [ "$code" != 1 ] || ! grep -q "CHANGELOG.md's latest released version is 1.1.2, manifest.json has 1.1.1" "$tmp/run/log"; then
	fail "manifest behind the changelog: exit $code"
fi

echo "test-release-version: ok"
