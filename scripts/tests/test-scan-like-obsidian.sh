#!/usr/bin/env bash
# Tests scripts/scan-like-obsidian.mjs on a small repository: it passes clean code and code with only
# warnings, fails on each kind of Error the community scanner blocks a release for (an undescribed or
# forbidden disable comment, a static style, a <style> element, innerHTML), also in a second package
# such as app/ that has no type information, and leaves out the scanner's ignored files.
# Run: scripts/tests/test-scan-like-obsidian.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
scan="$root/scripts/scan-like-obsidian.mjs"
fail() { echo "FAIL: $*" >&2; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT

repo=$tmp/repo
mkdir -p "$repo/src" "$repo/app/src" "$repo/tests" "$repo/app/e2e" "$repo/scripts"
cat > "$repo/tsconfig.json" <<'JSON'
{ "compilerOptions": { "strict": true, "target": "ES2021", "module": "ESNext", "moduleResolution": "node", "lib": ["ES2021", "DOM"], "types": [] }, "include": ["src/**/*.ts"] }
JSON
cat > "$repo/src/main.ts" <<'TS'
export function add(a: number, b: number): number {
	return a + b;
}
TS
git -C "$repo" init -q

run() { # expected exit code, label
	set +e; out=$(node "$scan" --root "$repo" 2>&1); code=$?; set -e
	[ "$code" = "$1" ] || fail "$2: exit code $code, expected $1
$out"
}

run 0 "clean code"
echo "$out" | grep -q ' 0 errors' || fail "clean code: $out"

# a warning only (console.log in plugin code) does not block
printf 'export function hello(): void {\n\tconsole.log("hi");\n}\n' > "$repo/src/hello.ts"
run 0 "a warning"
echo "$out" | grep -q '1 warnings' || fail "a warning is counted: $out"

# Errors in the ignored files do not count
for f in tests/bad.ts app/e2e/bad.ts scripts/bad.ts app/src/bad.test.ts app/vite.config.ts; do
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

# the repository itself has no Errors
node "$scan" > "$tmp/self.txt" 2>&1 || fail "the repository has Errors: $(grep '^error' "$tmp/self.txt" | head -20)"
echo "scan-like-obsidian: ok"
