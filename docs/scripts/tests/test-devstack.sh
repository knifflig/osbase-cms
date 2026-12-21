#!/usr/bin/env bash
# Tests the session sites of scripts/devstack.sh offline: run "inside" the workspace (CODER_WORKSPACE_NAME
# is the stack's), with a throwaway home. Each session gets a port of its own from SITE_PORTS, keeps it,
# and frees it with `remove`; other sessions keep theirs.
# Run: scripts/tests/test-devstack.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

ds() { # session, then the command
  local s=$1; shift
  (cd "$root" && env -i PATH="$PATH" HOME="$tmp" CODER_WORKSPACE_NAME=ws DEVSTACK_WORKSPACE=ws \
    CODER_WORKSPACE_OWNER_NAME=me CODER_WORKSPACE_AGENT_NAME=main CODER_URL=https://coder.example \
    SITE_PORTS=39100-39102 DEVSTACK_SESSION="$s" bash scripts/devstack.sh "$@" 2>&1)
}

[ "$(ds aa-1 url)" = "https://39100--main--ws--me.coder.example" ] || fail "first session, first port: $(ds aa-1 url)"
[ "$(ds bb-2 url)" = "https://39101--main--ws--me.coder.example" ] || fail "second session, next port"
[ "$(ds aa-1 url)" = "https://39100--main--ws--me.coder.example" ] || fail "a session keeps its port"
mkdir -p "$tmp/sessions/aa-1/site-src"
ds aa-1 remove > /dev/null
[ ! -e "$tmp/sessions/aa-1" ] || fail "remove deletes the session's folder"
grep -q '^aa-1 ' "$tmp/sessions/ports" && fail "remove frees the port"
grep -q '^bb-2 39101$' "$tmp/sessions/ports" || fail "other sessions keep theirs"
[ "$(ds cc-3 url)" = "https://39100--main--ws--me.coder.example" ] || fail "a freed port is used again"
ds cc-4 url > /dev/null
out=$(ds dd-5 url) && fail "no port left must fail: $out"
out=$(ds 'Bad_Id' url) && fail "a bad session id is refused: $out"

echo "devstack tests passed"
