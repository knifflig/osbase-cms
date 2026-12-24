#!/usr/bin/env bash
# Tests scripts/scan-like-obsidian.mjs on a small repository: it passes clean code and code with only
# warnings, fails on each kind of Error the community scanner blocks a release for (an undescribed or
# forbidden disable comment, a static style, a <style> element, innerHTML), also in a second package
# such as app/, and leaves out the scanner's ignored files. It reports a second package's unresolved
# imports as the scanner does (no-unsafe-*, its own node_modules left out) and not with --installed,
# the CSS lint's warnings, and fails on warnings beyond --max-warnings unless they are documented
# (an exception needs a reason and must still match a finding).
# Run: scripts/tests/test-scan-like-obsidian.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
scan="$root/scripts/scan-like-obsidian.mjs"
fail() { echo "FAIL: $*" >&2; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

repo=$tmp/repo
mkdir -p "$repo/src" "$repo/app/src" "$repo/tests" "$repo/app/e2e" "$repo/scripts" "$repo/.hidden" "$repo/pkg/website/src"
cat > "$repo/tsconfig.json" <<'JSON'
{ "compilerOptions": { "strict": true, "target": "ES2021", "module": "ESNext", "moduleResolution": "node", "lib": ["ES2021", "DOM"], "types": [] }, "include": ["src/**/*.ts"] }
JSON
cat > "$repo/src/main.ts" <<'TS'
export function add(a: number, b: number): number {
	return a + b;
}
TS
git -C "$repo" init -q

run() { # expected exit code, label, extra options
	set +e; out=$(node "$scan" --root "$repo" --warnings "${@:3}" 2>&1); code=$?; set -e
	[ "$code" = "$1" ] || fail "$2: exit code $code, expected $1
$out"
}

run 0 "clean code"
echo "$out" | grep -q ' 0 errors' || fail "clean code: $out"

# a warning only (console.log in plugin code) does not block
printf 'export function hello(): void {\n\tconsole.log("hi");\n}\n' > "$repo/src/hello.ts"
run 0 "a warning"
echo "$out" | grep -q '1 warnings' || fail "a warning is counted: $out"
rm "$repo/src/hello.ts"

# Errors in the ignored files do not count
for f in tests/bad.ts pkg/website/src/bad.ts app/e2e/bad.spec.ts scripts/bad.ts .hidden/bad.ts app/src/bad.test.ts app/vite.config.ts; do
	printf '// eslint-disable-next-line no-console\nconsole.log("x");\n' > "$repo/$f"
done
run 0 "ignored files"

check() { # file in the repository, its content, the rule that must be reported
	mkdir -p "$(dirname "$repo/$1")"
	printf '%s\n' "$2" > "$repo/$1"
	run 1 "$1 ($3)"
	echo "$out" | grep -q "^error $1:.*$3" || fail "$1: no $3 error
$out"
	rm "$repo/$1"
	run 0 "after removing $1"
}
check app/src/reveal.ts '// eslint-disable-next-line no-console
console.log("x");' 'eslint-comments/no-restricted-disable'
check app/src/lazy.ts '// eslint-disable-next-line @typescript-eslint/no-unused-vars
const x = 1;' 'eslint-comments/require-description'
check app/src/main.tsx 'document.body.style.cssText = "margin:0";' 'obsidianmd/no-static-styles-assignment'
check app/src/fonts.tsx 'const s = document.createElement("style"); document.head.append(s);' 'obsidianmd/no-forbidden-elements'
check app/src/snap.ts 'export function f(base: string): void { document.body.innerHTML = base; }' 'no-unsanitized/property'
check src/bad.ts 'export const run = (code: string): unknown => eval(code);' 'no-eval'

warns() { # file, its content, the rule that must be reported as a warning, then removes the file
	mkdir -p "$(dirname "$repo/$1")"
	printf '%s\n' "$2" > "$repo/$1"
	run 0 "$1 ($3)"
	echo "$out" | grep -q "^warning $1:.*$3" || fail "$1: no $3 warning
$out"
	set +e; node "$scan" --root "$repo" --max-warnings 0 > /dev/null 2>&1; code=$?; set -e
	[ "$code" = 1 ] || fail "$1: --max-warnings 0 passes a warning"
	rm "$repo/$1"
}
# the CSS lint: !important, :has, duplicates, unknown at-rules, partly supported features (Chrome 142)
warns styles.css '.a { color: red !important; }' 'declaration-no-important'
warns styles.css '.a:has(.b) { color: red; }' 'selector-pseudo-class-disallowed-list'
warns styles.css '.a { line-height: 1; line-height: 2; }' 'declaration-block-no-duplicate-properties'
warns app/src/site.css '@theme { --x: 1; }' 'at-rule-no-unknown'
warns styles.css '.a { columns: 2; }' 'plugin/no-unsupported-browser-features'
# source code: popout timers, and every createElement outside the plugin's own sources
warns src/timer.ts 'export function later(f: () => void): void { setTimeout(f, 1); }' 'obsidianmd/prefer-window-timers'
warns app/src/el.ts 'export const el = (d: Document): HTMLElement => d.createElement("link");' 'obsidianmd/prefer-create-el'

# a second package's own dependencies: unresolved like the scanner, resolved with --installed
printf '{ "compilerOptions": { "strict": true, "module": "ESNext", "moduleResolution": "bundler", "lib": ["ES2022", "DOM"], "types": [] }, "include": ["src"] }\n' > "$repo/app/tsconfig.json"
mkdir -p "$repo/app/node_modules/lib-of-app"
printf 'node_modules\n' > "$repo/.gitignore"
printf '{ "name": "lib-of-app", "types": "index.d.ts" }\n' > "$repo/app/node_modules/lib-of-app/package.json"
printf 'export declare function make(): { size: number };\n' > "$repo/app/node_modules/lib-of-app/index.d.ts"
printf 'import { make } from "lib-of-app";\nexport const size: number = make().size;\n' > "$repo/app/src/uses.ts"
run 0 "unresolved imports"
echo "$out" | grep -q '^warning app/src/uses.ts:2:.*no-unsafe-call' || fail "no no-unsafe-call for an unresolved import: $out"
run 0 "installed" --installed
echo "$out" | grep -q 'no-unsafe' && fail "no-unsafe-* with the package's dependencies installed: $out"
# a documented finding is listed with its reason and not counted
printf '[{ "file": "app/src/uses.ts", "rule": "@typescript-eslint/no-unsafe-call", "reason": "planted" }, { "file": "app/src/uses.ts", "rule": "@typescript-eslint/no-unsafe-member-access", "reason": "planted" }, { "file": "app/src/uses.ts", "rule": "@typescript-eslint/no-unsafe-assignment", "reason": "planted" }]\n' > "$tmp/exceptions.json"
run 0 "documented" --max-warnings 0 --exceptions "$tmp/exceptions.json"
echo "$out" | grep -q '^documented app/src/uses.ts:2:.*(documented: planted)' || fail "documented finding: $out"
# an exception without a reason is refused; one that matches no finding (stale) is an Error
printf '[{ "file": "app/src/uses.ts", "rule": "@typescript-eslint/no-unsafe-call", "reason": "" }]\n' > "$tmp/no-reason.json"
run 2 "an exception without a reason" --exceptions "$tmp/no-reason.json"
echo "$out" | grep -q 'each with a reason' || fail "no reason: $out"
printf '[{ "file": "app/src/gone.ts", "rule": "no-restricted-globals", "reason": "planted" }]\n' > "$tmp/stale.json"
run 1 "a stale exception" --exceptions "$tmp/stale.json"
echo "$out" | grep -q '^error app/src/gone.ts  no-restricted-globals  an exception that matches no finding' || fail "stale exception: $out"
rm -r "$repo/app/src/uses.ts" "$repo/app/tsconfig.json"

# the website app's own exceptions (pkg/website/scanner-exceptions.json) are well-formed, each with a reason
node -e 'const l = require(process.argv[1]); if (!Array.isArray(l) || !l.length || !l.every((e) => e.file && e.rule && typeof e.reason === "string" && e.reason.trim())) process.exit(1)' "$root/pkg/website/scanner-exceptions.json" ||
	fail "pkg/website/scanner-exceptions.json is not a list of {file, rule, reason}"

# the repository itself has no Errors
node "$scan" > "$tmp/self.txt" 2>&1 || fail "the repository has Errors: $(grep '^error' "$tmp/self.txt" | head -20)"
echo "scan-like-obsidian: ok"
