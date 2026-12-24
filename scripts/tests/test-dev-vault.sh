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

# website-dev: pkg/website/dist for phones, without maps and config.example*, replacing the old copy
dist=$tmp/dist
mkdir -p "$dist/assets"
echo '<title>W</title>' > "$dist/index.html"
echo 'a' > "$dist/assets/a.js"
echo 'm' > "$dist/assets/a.js.map"
echo '{}' > "$dist/config.example.json"
devdir=$tmp/v/.obsidian/plugins/osbase-cms/website-dev
wd() { env -u JUMP_VAULT_ID DEV_SESSION_FILE="$tmp/none.json" DEV_VAULT_DIR="$tmp/v" DEV_STATE_DIR="$tmp/state" DEV_WEBSITE_DIST="$1" node "$root/scripts/dev-vault.mjs" website-dev; }
out=$(wd "$dist")
case "$out" in *"2 files"*) ;; *) fail "website-dev: $out" ;; esac
[ -f "$devdir/index.html" ] && [ -f "$devdir/assets/a.js" ] || fail "website-dev did not copy the build"
[ ! -e "$devdir/assets/a.js.map" ] && [ ! -e "$devdir/config.example.json" ] || fail "website-dev copied maps or config.example"
rm "$dist/assets/a.js" && echo 'b' > "$dist/assets/b.js"
wd "$dist" > /dev/null
[ -f "$devdir/assets/b.js" ] && [ ! -e "$devdir/assets/a.js" ] || fail "website-dev kept the old copy's files"
[ ! -e "$devdir.new" ] || fail "website-dev left website-dev.new"
set +e
out=$(wd "$tmp/no-dist" 2>&1); code=$?
set -e
case "$out" in *"no website build"*) ;; *) fail "website-dev without a build: $out" ;; esac
[ "$code" = 0 ] || fail "website-dev without a build but with an old copy: exit $code"
rm -rf "$devdir"
set +e
wd "$tmp/no-dist" > /dev/null 2>&1; code=$?
set -e
[ "$code" = 1 ] || fail "website-dev with nothing at all: exit $code"

# wipe right after `start`: the window exists before Obsidian's app does, so the wipe waits for it
script=$(env -u DEV_VAULT_DIR -u DEV_STATE_DIR -u DEV_PORT DEV_SESSION_FILE="$tmp/none.json" JUMP_VAULT_ID=crumb-w-0001 node "$root/scripts/dev-vault.mjs" wipe-script)
out=$(SCRIPT="$script" node -e '
const vm = require("node:vm");
const ctx = vm.createContext({ setTimeout });
setTimeout(() => {
  ctx.app = { plugins: { plugins: { "supabase-jump": {
    settings: { vaultId: "crumb-w-0001" }, connection: { ready: true }, stopServices() {},
    sync: { wipeVault: async () => "wiped" } } } } };
}, 300);
vm.runInContext(process.env.SCRIPT, ctx).then((r) => console.log(r), (e) => console.log("error: " + e.message));
' 2>&1)
[ "$out" = wiped ] || fail "wipe waits until Obsidian and SupaBase Jump are loaded: $out"

# seed-diff: what turns the vault into the seed (removals never touch the config folder)
sv=$tmp/sv sd=$tmp/sd
mkdir -p "$sv/old" "$sv/keep" "$sv/.obsidian" "$sd/keep" "$sd/new" "$sd/.obsidian"
echo same > "$sv/keep/a.md"; echo same > "$sd/keep/a.md"
echo old > "$sv/b.md"; echo new > "$sd/b.md"
echo x > "$sv/old/x.jpg"
echo mine > "$sv/.obsidian/workspace.json"
echo y > "$sd/new/y.md"
echo '{}' > "$sd/.obsidian/app.json"
diff=$(env -u JUMP_VAULT_ID DEV_SESSION_FILE="$tmp/none.json" DEV_VAULT_DIR="$sv" node "$root/scripts/dev-vault.mjs" seed-diff "$sd")
[ "$diff" = '{"remove":["old/x.jpg"],"write":[".obsidian/app.json","b.md","new/y.md"],"folders":["old"]}' ] || fail "seed-diff: $diff"

echo "dev-vault tests passed"
