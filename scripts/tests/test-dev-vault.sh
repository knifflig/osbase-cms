#!/usr/bin/env bash
# Tests how scripts/dev-vault.mjs places a session's vault: by default ./mockups with its state in
# .setup-state/vault and DevTools port 9334; DEV_VAULT_DIR, DEV_STATE_DIR, DEV_PORT and JUMP_VAULT_ID
# move everything, so sessions do not share a folder, config dir or port. Offline, starts nothing.
# Run: scripts/tests/test-dev-vault.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
paths() { env -u DEV_VAULT_DIR -u DEV_STATE_DIR -u DEV_PORT -u JUMP_VAULT_ID DEV_SESSION_FILE="$tmp/none.json" "$@" node "$root/scripts/dev-vault.mjs" paths; }
fail() { echo "FAIL: $*" >&2; exit 1; }

default=$(paths)
[ "$default" = "{\"folder\":\"$root/mockups\",\"userData\":\"$root/.setup-state/vault/obsidian-userdata\",\"state\":\"$root/.setup-state/vault\",\"port\":9334,\"vaultId\":\"\"}" ] || fail "default: $default"

session=$(paths DEV_VAULT_DIR=/tmp/wt-b/mockups DEV_STATE_DIR=/tmp/wt-b/.setup-state/vault DEV_PORT=9401 JUMP_VAULT_ID=crumb-b-1a2b)
[ "$session" = '{"folder":"/tmp/wt-b/mockups","userData":"/tmp/wt-b/.setup-state/vault/obsidian-userdata","state":"/tmp/wt-b/.setup-state/vault","port":9401,"vaultId":"crumb-b-1a2b"}' ] || fail "session: $session"

# the checkout's session gives the defaults
echo '{"devtoolsPort": 9407, "vaultId": "crumb-s-0000"}' > "$tmp/session.json"
from_session=$(paths DEV_SESSION_FILE="$tmp/session.json")
case $from_session in *'"port":9407,"vaultId":"crumb-s-0000"}') ;; *) fail "session defaults: $from_session" ;; esac

set +e
out=$(env -u JUMP_VAULT_ID DEV_SESSION_FILE="$tmp/none.json" node "$root/scripts/dev-vault.mjs" wipe 2>&1); code=$?
set -e
[ "$code" = 1 ] || fail "wipe without a vault id exit code $code"
case "$out" in *"JUMP_VAULT_ID is not set"*) ;; *) fail "wipe without a vault id: $out" ;; esac

echo "dev-vault tests passed"
