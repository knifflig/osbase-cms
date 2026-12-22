#!/usr/bin/env bash
# Tests scripts/session.sh and scripts/cleanup.sh offline, in a throwaway git repository with an orphan
# mockups commit as the seed. Stand-ins record their calls: npm, curl (the stack's admin API), the
# Coder CLI, scripts/dev-vault.mjs and docs/scripts/devstack.sh. Checks: the vault is seeded from the
# pinned commit once, a rerun keeps the session, the stack is fixed, the site is registered and the web
# app deployed only with access, cleanup removes exactly its session and is idempotent, no secret is
# printed.
# Run: scripts/tests/test-session.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $1"; echo "--- output"; echo "${out:-}"; echo "--- calls"; cat "$calls"; exit 1; }
calls=$tmp/calls
: > "$calls"

repo=$tmp/repo
mkdir -p "$repo/scripts/lib" "$repo/docs/scripts" "$repo/supabase/versions" "$tmp/bin"
cp "$root/scripts/session.sh" "$root/scripts/cleanup.sh" "$repo/scripts/"
cp "$root/scripts/lib/env.sh" "$root/scripts/lib/deps.sh" "$repo/scripts/lib/"
echo 'select 1;' > "$repo/supabase/versions/cms.v5.sql"
echo '{}' > "$repo/package-lock.json"
mkdir -p "$repo/app" && echo '{}' > "$repo/app/package.json" && echo '{}' > "$repo/app/package-lock.json"
git -C "$repo" init -q -b feature/x
git -C "$repo" -c user.email=t@t -c user.name=t commit -q --allow-empty -m base
# the seed: an orphan commit with one note
seed_tree=$(cd "$repo" && printf 'hello\n' | git hash-object -w --stdin | xargs -I{} sh -c 'printf "100644 blob {}\tnote.md\n" | git mktree')
seed=$(git -C "$repo" -c user.email=t@t -c user.name=t commit-tree "$seed_tree" -m seed)
cat > "$repo/scripts/devstack.conf" << EOF
DEVSTACK=dev
MOCKUPS_REF=$seed
DEVTOOLS_PORTS=9450-9452
stack_dev_WORKSPACE=ws-dev
stack_dev_URL_VAR=T_URL
stack_dev_KEY_VAR=T_KEY
stack_dev_EMAIL_VAR=T_EMAIL
stack_dev_PASSWORD_VAR=T_PASSWORD
stack_dev_CODER_TOKEN_VAR=T_CODER
stack_other_WORKSPACE=ws-other
stack_other_URL_VAR=T_URL
stack_other_KEY_VAR=T_KEY
stack_other_EMAIL_VAR=T_EMAIL
stack_other_PASSWORD_VAR=T_PASSWORD
stack_other_CODER_TOKEN_VAR=T_CODER
EOF
mkdir -p "$repo/scripts" && cat > "$repo/scripts/dev-vault.mjs" << 'EOF'
EOF
# node runs the real JSON helpers; only scripts/dev-vault.mjs is a stand-in
real_node=$(command -v node)
cat > "$tmp/bin/node" << EOF
#!/usr/bin/env bash
if [ "\${1:-}" = scripts/dev-vault.mjs ]; then
  echo "vault \$2 port=\${DEV_PORT:-} id=\${JUMP_VAULT_ID:-} nosync=\${DEV_NO_SYNC:-}" >> "$calls"
  mkdir -p "\$DEV_STATE_DIR"
  case \$2 in
    running) [ -f "\$DEV_STATE_DIR/pid" ]; exit \$? ;;
    start) touch "\$DEV_STATE_DIR/pid" ;;
    stop) rm -f "\$DEV_STATE_DIR/pid" ;;
    wipe) echo "removed 3 files of vault \$JUMP_VAULT_ID from the server" ;;
    apply-seed) echo "seed folder holds: \$(ls "\$3")" >> "$calls" ;;
  esac
  exit 0
fi
exec "$real_node" "\$@"
EOF
cat > "$tmp/bin/npm" << EOF
#!/usr/bin/env bash
echo "npm \$* in \$(basename "\$PWD")" >> "$calls"
[ "\$1" != ci ] || mkdir -p node_modules
EOF
cat > "$tmp/bin/curl" << EOF
#!/usr/bin/env bash
data=""; for a in "\$@"; do case \$a in @-) data=\$(cat) ;; esac; done
prev=""; for a in "\$@"; do [ "\$prev" = --data-binary ] && [ "\$a" != @- ] && data=\$a; prev=\$a; done
echo "curl \$data" >> "$calls"
echo '[{"ok":true}]'
EOF
cat > "$repo/docs/scripts/coder" << EOF
#!/usr/bin/env bash
echo "coder \$1 \${2:-}" >> "$calls"
case \$1 in
  whoami) [ -n "\${CODER_SESSION_TOKEN:-}" ] ;;
  ssh) cat > /dev/null; printf 'service-s3cret' ;;
esac
EOF
cat > "$repo/docs/scripts/devstack.sh" << EOF
#!/usr/bin/env bash
echo "devstack \$* session=\${DEVSTACK_SESSION:-} site=\${CMS_SITE:-}" >> "$calls"
[ "\$1" != url ] || echo "https://3100--main--ws-dev--me.example"
[ "\$1" != status ] || cat "$tmp/site-status" 2> /dev/null || echo "not running"
EOF
chmod +x "$tmp/bin/"* "$repo/docs/scripts/"*
git -C "$repo" add -A && git -C "$repo" -c user.email=t@t -c user.name=t commit -q -m scripts

run() { (cd "$repo" && env -i PATH="$tmp/bin:$PATH" HOME="$tmp" "$@" 2>&1); }
creds=(T_URL=https://db.example T_KEY=anon-k T_EMAIL=me@example T_PASSWORD=pw-s3cret)

# 1. no access: the vault is seeded and runs without sync
out=$(run "${creds[@]}" bash scripts/session.sh) || fail "a session without access must not fail"
[ "$(cat "$repo/mockups/note.md")" = hello ] || fail "the vault is seeded from MOCKUPS_REF"
grep -q "nosync=1" "$calls" || fail "without access SupaBase Jump stays unconfigured"
grep -q "^curl" "$calls" && fail "without access nothing reaches the stack"
id=$(node -p "require('$repo/.setup-state/session.json').id")
case $id in feature-x-????) ;; *) fail "session id from the branch: $id" ;; esac
grep -q "port=9450 id=crumb-$id" "$calls" || fail "first DevTools port and vault id crumb-<id>"
grep -q "npm ci --no-audit --no-fund in app" "$calls" || fail "the website app's dependencies are installed"
grep -q "npm run build in app" "$calls" || fail "the website app is built (Open website serves app/dist)"

# 2. a rerun keeps the session and the vault's files
echo changed > "$repo/mockups/note.md"
: > "$calls"
out=$(run "${creds[@]}" bash scripts/session.sh)
[ "$(node -p "require('$repo/.setup-state/session.json').id")" = "$id" ] || fail "a rerun keeps the id"
[ "$(cat "$repo/mockups/note.md")" = changed ] || fail "a rerun does not seed again"
grep -q "port=9450" "$calls" || fail "a rerun keeps the port"

# 2b. Jump got new settings while Obsidian runs: a restart, not a plugin reload
touch "$repo/.setup-state/vault/pid" "$repo/.setup-state/vault/jump-restart"
: > "$calls"
out=$(run "${creds[@]}" bash scripts/session.sh)
grep -q "vault restart" "$calls" || fail "new Jump settings restart Obsidian"
[ ! -e "$repo/.setup-state/vault/jump-restart" ] || fail "the restart mark is cleared"
: > "$calls"
out=$(run "${creds[@]}" bash scripts/session.sh)
grep -q "vault restart" "$calls" && fail "without new settings no restart"
grep -q "vault reload-plugin" "$calls" || fail "a running Obsidian reloads the plugin"

# 3. the stack is fixed for the session's life
set +e
out=$(run "${creds[@]}" bash scripts/session.sh --stack other); code=$?
set -e
[ "$code" = 1 ] || fail "switching the stack is refused"

# 4. with access: synced, registered, web app deployed
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/session.sh)
grep -q "vault wait-online" "$calls" || fail "it waits for the sync"
grep -q "cms.register_site('crumb-$id', 'crumb-$id')" "$calls" || fail "it registers the site"
grep -q "devstack deploy --server session=$id site=crumb-$id" "$calls" || fail "it deploys the session's web app"
grep -q "CMS_SITE=crumb-$id" "$repo/docs/.env.local" || fail "docs/.env.local names the session's site"
[ "$(stat -c %a "$repo/docs/.env.local")" = 600 ] || fail "docs/.env.local is private"
echo "$out" | grep -qE "s3cret|anon-k" && fail "no secret in the output"

# 4b. a rerun keeps a running, unchanged web app; a change, a stopped site or --redeploy deploys it
echo "running (pid 1), http://localhost:3100 answers 200" > "$tmp/site-status"
deploys() { grep -c "devstack deploy" "$calls" || true; }
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/session.sh)
[ "$(deploys)" = 0 ] || fail "an unchanged, running web app is not deployed again"
echo "$out" | grep -q "web app: unchanged" || fail "the rerun says the web app is unchanged"
echo "changed" >> "$repo/docs/README.md"
: > "$calls"
run "${creds[@]}" T_CODER=tok bash scripts/session.sh > /dev/null
[ "$(deploys)" = 1 ] || fail "a change in docs/ deploys the web app again"
echo "not running" > "$tmp/site-status"
: > "$calls"
run "${creds[@]}" T_CODER=tok bash scripts/session.sh > /dev/null
[ "$(deploys)" = 1 ] || fail "a stopped web app is deployed again"
echo "running (pid 1), http://localhost:3100 answers 200" > "$tmp/site-status"
: > "$calls"
run "${creds[@]}" T_CODER=tok bash scripts/session.sh --redeploy > /dev/null
[ "$(deploys)" = 1 ] || fail "--redeploy deploys the web app"
: > "$calls"
run "${creds[@]}" T_CODER=tok bash scripts/session.sh > /dev/null
[ "$(deploys)" = 0 ] || fail "after --redeploy a rerun keeps the web app"

# 4c. --reseed while syncing: the seed goes in through Obsidian (started if stopped), never with Jump's
# wipe, which would drop the deletion records and let other devices upload removed files again
rm -f "$repo/.setup-state/vault/pid"
echo stale > "$repo/mockups/stale.md"
: > "$calls"
run "${creds[@]}" T_CODER=tok bash scripts/session.sh --reseed > /dev/null
grep -q "vault start" "$calls" || fail "--reseed starts a stopped Obsidian to apply the seed"
grep -q "vault apply-seed" "$calls" || fail "--reseed applies the seed through Obsidian"
grep -q "seed folder holds: note.md" "$calls" || fail "apply-seed gets the extracted seed"
grep -q "vault wipe" "$calls" && fail "--reseed does not wipe the vault on the server"
grep -q "vault restart" "$calls" || fail "--reseed restarts Obsidian, so the plugins load their new settings"
[ -e "$repo/mockups/stale.md" ] || fail "--reseed while syncing leaves removals to apply-seed (Obsidian)"
rm "$repo/mockups/stale.md"

# 4d. --reseed without sync: the folder is replaced
echo stale > "$repo/mockups/stale.md"
: > "$calls"
run bash scripts/session.sh --reseed > /dev/null
grep -q "vault apply-seed" "$calls" && fail "without sync --reseed replaces the folder"
[ ! -e "$repo/mockups/stale.md" ] && [ "$(cat "$repo/mockups/note.md")" = hello ] || fail "--reseed without sync seeds the folder again"

# 5. cleanup: exactly this session, then nothing
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/cleanup.sh)
grep -q "vault wipe" "$calls" || fail "cleanup purges the vault with Jump's wipe"
grep -q "cms.unregister_site('crumb-$id')" "$calls" || fail "cleanup removes the site"
grep -q "devstack remove session=$id" "$calls" || fail "cleanup removes the web app"
[ ! -e "$repo/mockups" ] && [ ! -e "$repo/.setup-state/session.json" ] || fail "cleanup removes the local session"
grep -qs " $id " "$repo/.git/osbase-sessions/devtools-ports" && fail "cleanup frees the DevTools port"
echo "$out" | grep -qE "s3cret|anon-k" && fail "no secret in the cleanup output"
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/cleanup.sh)
echo "$out" | grep -q "nothing to do" || fail "a second cleanup does nothing"
[ ! -s "$calls" ] || fail "a second cleanup calls nothing"

# 6. cleanup without access keeps a session that reached the stack
out=$(run "${creds[@]}" T_CODER=tok bash scripts/session.sh)
set +e
out=$(run "${creds[@]}" bash scripts/cleanup.sh); code=$?
set -e
[ "$code" = 1 ] || fail "cleanup without access fails"
[ -e "$repo/.setup-state/session.json" ] || fail "and keeps the session for a later run"

echo "session tests passed"
