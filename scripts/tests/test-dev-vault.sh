#!/usr/bin/env bash
# Tests the vault selection of scripts/dev-vault.mjs (DEV_VAULT): each vault gets its own folder,
# config dir, state dir and DevTools port; an unknown name is refused. Offline, starts nothing.
# Run: scripts/tests/test-dev-vault.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
paths() { env -u OBSIDIAN_DEBUG_PORT "$@" node "$root/scripts/dev-vault.mjs" paths; }
fail() { echo "FAIL: $*" >&2; exit 1; }

default=$(paths)
[ "$default" = "{\"vault\":\"vault\",\"folder\":\"$root/vault\",\"userData\":\"$root/.obsidian-userdata\",\"state\":\"$root/.setup-state\",\"port\":9333}" ] || fail "default vault: $default"

mockups=$(paths DEV_VAULT=mockups)
[ "$mockups" = "{\"vault\":\"mockups\",\"folder\":\"$root/mockups\",\"userData\":\"$root/.obsidian-userdata-mockups\",\"state\":\"$root/.setup-state-mockups\",\"port\":9334}" ] || fail "mockups vault: $mockups"

set +e
out=$(DEV_VAULT=elsewhere node "$root/scripts/dev-vault.mjs" paths 2>&1); code=$?
set -e
[ "$code" = 2 ] || fail "unknown vault exit code $code"
case "$out" in *"unknown DEV_VAULT: elsewhere"*) ;; *) fail "unknown vault message: $out" ;; esac

echo "dev-vault tests passed"
