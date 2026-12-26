#!/usr/bin/env bash
# Tests scripts/session.sh and scripts/cleanup.sh offline, in a throwaway git repository with an orphan
# mockups commit as the seed. Stand-ins record their calls: npm, npx (the web app's static server: a
# sleep), curl (the stack's admin API), scripts/dev-vault.mjs and the Coder CLI, whose `ssh` runs the
# command in a stand-in workspace (a folder as its home). Checks: the vault is seeded from the pinned
# commit once, a rerun keeps the session, the stack is fixed, the site is registered and the web app
# (webapp/dist, the worktree of the branch webapp, with its config.json) deployed only with access and never on a production stack, a rerun
# keeps an unchanged web app (a zombie or a recycled pid is not it), a deploy first removes the session's
# old website app (~/sessions/<id>) and skips its ports, bad values never reach the workspace, cleanup
# removes exactly its session (also after a failed first deploy, also a server that ignores TERM) and is
# idempotent, no secret is printed or passed on a command line.
# Run: scripts/tests/test-session.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
ws=$tmp/ws # the stand-in workspace's home
# "STATE START" of a process: the fields after the last ")" of /proc/<pid>/stat (the name before it may
# hold spaces and parentheses, as the stand-in server's does)
pstat() { local s f; s=$(cat "/proc/$1/stat" 2> /dev/null) || return 1; read -ra f <<< "${s##*) }"; echo "${f[0]} ${f[19]}"; }
# a process runs (a zombie, ended but not reaped by a parent, does not)
alive() { local st; st=$(pstat "$1" | cut -d' ' -f1); [ -n "$st" ] && [ "$st" != Z ]; }
# the servers the tests started run in process groups of their own: end them all
stop_all() { find "$ws" -name '*.pid' -exec sh -c 'kill -9 -- "-$(cat "$1")" 2> /dev/null' _ {} \; 2> /dev/null || true; }
others=() # other processes the tests started
end_all() { local p; stop_all; for p in "${others[@]}"; do kill -9 -- "-$p" "$p" 2> /dev/null || true; done; rm -rf "$tmp"; }
trap end_all EXIT
fail() { echo "FAIL: $1"; echo "--- output"; echo "${out:-}"; echo "--- calls"; cat "$calls"; exit 1; }
calls=$tmp/calls
: > "$calls"

repo=$tmp/repo
mkdir -p "$repo/scripts/lib" "$repo/supabase/versions" "$tmp/bin" "$ws"
cp "$root/scripts/session.sh" "$root/scripts/cleanup.sh" "$repo/scripts/"
cp "$root/scripts/lib/env.sh" "$root/scripts/lib/deps.sh" "$root/scripts/lib/webapp.sh" "$repo/scripts/lib/"
echo 'select 1;' > "$repo/supabase/versions/cms.v5.sql"
echo '{}' > "$repo/package-lock.json"
echo '{"id": "osbase-cms", "version": "9.8.7"}' > "$repo/manifest.json"
git -C "$repo" init -q -b feature/x
git -C "$repo" -c user.email=t@t -c user.name=t commit -q --allow-empty -m base
# the web app: a local branch webapp (the clone has no origin), with its build committed, so the
# stand-in npm needs to build nothing; session.sh checks it out as the worktree ./webapp
src=$tmp/webapp-src
mkdir -p "$src/dist/assets" && echo '{}' > "$src/package.json" && echo '{}' > "$src/package-lock.json"
echo '<p>app</p>' > "$src/dist/index.html"
echo 'js' > "$src/dist/assets/app.js"
git -C "$src" init -q -b webapp && git -C "$src" add -A && git -C "$src" -c user.email=t@t -c user.name=t commit -q -m webapp
git -C "$repo" fetch -q "$src" webapp:webapp
# the seed: an orphan commit with one note
seed_tree=$(cd "$repo" && printf 'hello\n' | git hash-object -w --stdin | xargs -I{} sh -c 'printf "100644 blob {}\tnote.md\n" | git mktree')
seed=$(git -C "$repo" -c user.email=t@t -c user.name=t commit-tree "$seed_tree" -m seed)
cat > "$repo/scripts/devstack.conf" << EOF
DEVSTACK=dev
MOCKUPS_REF=$seed
DEVTOOLS_PORTS=9450-9452
SITE_PORTS=3190-3195
SERVE_VERSION=9.9.9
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
stack_prod_PRODUCTION=1
stack_prod_WORKSPACE=ws-prod
stack_prod_URL_VAR=T_URL
stack_prod_KEY_VAR=T_KEY
stack_prod_EMAIL_VAR=T_EMAIL
stack_prod_PASSWORD_VAR=T_PASSWORD
stack_prod_CODER_TOKEN_VAR=T_CODER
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
# with $tmp/down the web app's server does not answer
case "\$*" in *localhost*) [ ! -f "$tmp/down" ] || exit 7 ;; esac
echo '[{"ok":true}]'
EOF
# the static server: records how it was started and runs until it is stopped. Like npm's, its process
# title holds spaces, and its name (a script's file name) spaces and a ")". With $tmp/stubborn it ignores
# TERM. A script, not a link to sleep: a multi-call coreutils (uutils, Ubuntu 26.04) refuses a link
# under another name.
mkdir -p "$tmp/srv"
# shellcheck disable=SC2016 # the stand-in's own script: its $# and $1 expand when it runs
printf '#!/bin/bash\nif [ $# -gt 0 ]; then exec sleep "$1"; fi\nwhile :; do sleep 1; done\n' > "$tmp/srv/npm exec) serve"
chmod +x "$tmp/srv/npm exec) serve"
cat > "$tmp/bin/npx" << EOF
#!/usr/bin/env bash
echo "npx \$* in \$PWD" >> "$calls"
[ ! -f "$tmp/stubborn" ] || trap '' TERM
exec -a "npm exec serve" "$tmp/srv/npm exec) serve"
EOF
# a Coder CLI of the pinned version on PATH: session.sh picks it (ensure_coder) without a download
coder_version=$(grep -oE '^CODER_VERSION=.*:-[0-9.]+' "$root/scripts/lib/deps.sh" | grep -oE '[0-9.]+$')
printf '#!/bin/sh\necho "Coder v%s+path"\n' "$coder_version" > "$tmp/bin/coder"
# the Coder CLI: every argument goes to coder-argv (no secret may be there); `ssh WS -- bash -s -- ARGS`
# runs the script on stdin and `ssh WS -- COMMAND` the command, both in the stand-in workspace
cat > "$repo/scripts/coder" << EOF
#!/usr/bin/env bash
echo "coder \$1 \${2:-}" >> "$calls"
echo "\$*" >> "$tmp/coder-argv"
case \$1 in
  whoami) [ -n "\${CODER_SESSION_TOKEN:-}" ] ;;
  ssh)
    shift 3
    cd "$ws" && exec env -i PATH="\$PATH" HOME="$ws" SUPABASE_SERVICE_ROLE_KEY=service-s3cret \\
      CODER_WORKSPACE_OWNER_NAME=me CODER_WORKSPACE_AGENT_NAME=main \\
      bash -c 'if [ "\$1" = bash ] && [ "\$2" = -s ]; then shift 3; exec bash -s -- "\$@"; else exec bash -c "\$1"; fi' _ "\$@" ;;
esac
EOF
chmod +x "$tmp/bin/"* "$repo/scripts/coder"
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
[ "$(git -C "$repo/webapp" rev-parse HEAD)" = "$(git -C "$repo" rev-parse webapp)" ] || fail "./webapp is a worktree of the branch webapp (origin has none: the local one)"
grep -q "npm ci --no-audit --no-fund in webapp" "$calls" || fail "the web app's dependencies are installed"
grep -q "npm run build in webapp" "$calls" || fail "the web app is built (Open website serves webapp/dist)"
grep -q "^npm run build:dev in " "$calls" || fail "the plugin gets the development build (it serves webapp/dist and shows the commit)"
grep -q "^npm run build in $(basename "$repo")\$" "$calls" && fail "the plugin never gets the release build in a session"
[ "$(cat "$repo/.setup-state/coder-bin")" = "$tmp/bin/coder" ] || fail "session.sh picks the Coder CLI (ensure_coder)"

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

# 4. with access: synced, registered, web app deployed. What the old website app deployed for this
# session (~/sessions/<id>) goes first; the ports of the old app's other sessions are skipped.
start_old() { # PIDFILE: an old app's server in a process group of its own
  # shellcheck disable=SC2016 # $$ is the new process group's leader
  setsid bash -c 'echo $$ > "$1"; exec sleep 600' _ "$1" > /dev/null 2>&1 < /dev/null &
  for _ in 1 2 3 4 5 6 7 8 9 10; do [ -s "$1" ] && break; sleep 0.2; done
  others+=("$(cat "$1")")
}
mkdir -p "$ws/sessions/$id"
printf '%s 3100\nold-other 3190\n' "$id" > "$ws/sessions/ports"
start_old "$ws/sessions/$id/site.pid"
old_pid=$(cat "$ws/sessions/$id/site.pid")
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/session.sh)
grep -q "vault wait-online" "$calls" || fail "it waits for the sync"
grep -q "cms.register_site('crumb-$id')" "$calls" || fail "it registers the site under its vault id"
! grep -q "cms.register_site('crumb-$id', " "$calls" || fail "it gives the site a name of its own: the vault id names it"
app=$ws/osbase-sessions/$id/app
[ ! -e "$ws/sessions/$id" ] || fail "a deploy removes the session's old website app"
! alive "$old_pid" || fail "and stops its server"
[ "$(cat "$ws/sessions/ports")" = "old-other 3190" ] || fail "and frees only its old port"
grep -q "^npx -y serve@9.9.9 -s app -l tcp://0.0.0.0:3191 --no-clipboard --no-port-switching in $ws/osbase-sessions/$id$" "$calls" ||
  fail "it serves the session's web app with the pinned serve on the first free port of SITE_PORTS (3190 is the old app's), never on another"
[ "$(cat "$app/index.html")" = "<p>app</p>" ] && [ -f "$app/assets/app.js" ] || fail "the web app is webapp/dist"
config=$(node -p "JSON.stringify(require('$app/config.json'))")
[ "$config" = '{"supabaseUrl":"https://db.example","key":"anon-k","vaultId":"crumb-'"$id"'","router":"history","pluginVersion":"9.8.7"}' ] ||
  fail "config.json: the stack's Supabase, the session's vault id, the history router, the plugin's version, no preview: $config"
echo "$out" | grep -qxF "session: web app: https://3191--main--ws-dev--me.coder.zehe-gbr.de" || fail "it prints the web app's address"
[ "$(node -p "require('$repo/.setup-state/session.json').siteUrl")" = "https://3191--main--ws-dev--me.coder.zehe-gbr.de" ] ||
  fail "session.json keeps the address"
grep -qx "$id 3191" "$ws/osbase-sessions/ports" || fail "the port is the session's"
pid=$(cat "$ws/osbase-sessions/$id/serve.pid")
alive "$pid" || fail "the server runs"
echo "$out" | grep -qE "s3cret|anon-k" && fail "no secret in the output"
grep -qE "s3cret|anon-k" "$repo/.setup-state/site-deploy.log" && fail "no secret in the deploy's log"
grep -qE "s3cret|anon-k" "$tmp/coder-argv" && fail "no secret on the Coder CLI's command line"

# 4b. a rerun keeps a running, unchanged web app; a changed build, a stopped server or --redeploy deploys it
deploys() { grep -c "^npx" "$calls" || true; }
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/session.sh)
[ "$(deploys)" = 0 ] || fail "an unchanged, running web app is not deployed again"
echo "$out" | grep -q "web app: unchanged, https://3191--" || fail "the rerun says the web app is unchanged"
alive "$pid" || fail "and keeps its server"
echo '<p>app 2</p>' > "$repo/webapp/dist/index.html"
: > "$calls"
run "${creds[@]}" T_CODER=tok bash scripts/session.sh > /dev/null
[ "$(deploys)" = 1 ] || fail "a changed build deploys the web app again"
[ "$(cat "$app/index.html")" = "<p>app 2</p>" ] || fail "with the new build"
! alive "$pid" || fail "the old server is stopped"
pid=$(cat "$ws/osbase-sessions/$id/serve.pid")
kill -- "-$pid"
: > "$calls"
run "${creds[@]}" T_CODER=tok bash scripts/session.sh > /dev/null
[ "$(deploys)" = 1 ] || fail "a stopped web app is deployed again"
pid=$(cat "$ws/osbase-sessions/$id/serve.pid")
: > "$calls"
run "${creds[@]}" T_CODER=tok bash scripts/session.sh --redeploy > /dev/null
[ "$(deploys)" = 1 ] || fail "--redeploy deploys the web app"
! alive "$pid" || fail "--redeploy replaces the server"
grep -c . "$ws/osbase-sessions/ports" | grep -qx 1 || fail "a redeploy keeps the session's one port"
: > "$calls"
run "${creds[@]}" T_CODER=tok bash scripts/session.sh > /dev/null
[ "$(deploys)" = 0 ] || fail "after --redeploy a rerun keeps the web app"
pid=$(cat "$ws/osbase-sessions/$id/serve.pid")

# 4b'. a pid that is no longer the server's: a zombie (the server ended, its parent did not reap it) and
# a recycled pid (another process got it) are not running, and the other process is not stopped
kill -9 -- "-$pid"
sleep 0.3
(bash -c '"$1" 0 & echo $! > "$2"; exec sleep 600' _ "$tmp/srv/npm exec) serve" "$tmp/zombie.pid" > /dev/null 2>&1 < /dev/null &)
for _ in $(seq 50); do [ -s "$tmp/zombie.pid" ] && [ "$(pstat "$(cat "$tmp/zombie.pid")" | cut -d' ' -f1)" = Z ] && break; sleep 0.1; done
zpid=$(cat "$tmp/zombie.pid")
others+=("$(ps -o ppid= -p "$zpid" | tr -d ' ')")
[ "$(pstat "$zpid" | cut -d' ' -f1)" = Z ] || fail "the test has its zombie"
! alive "$zpid" || fail "alive: a zombie whose name holds spaces and a ')' does not run"
echo "$zpid" > "$ws/osbase-sessions/$id/serve.pid"
pstat "$zpid" | cut -d' ' -f2 > "$ws/osbase-sessions/$id/serve.pid.start"
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/session.sh)
[ "$(deploys)" = 1 ] || fail "a zombie server is not running: the web app is deployed again"
pid=$(cat "$ws/osbase-sessions/$id/serve.pid")
kill -9 -- "-$pid"
sleep 0.3
sleep 600 &
foreign=$!
disown "$foreign"
others+=("$foreign")
echo "$foreign" > "$ws/osbase-sessions/$id/serve.pid" # serve.pid.start is still the server's
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/session.sh)
[ "$(deploys)" = 1 ] || fail "a recycled pid is not the server: the web app is deployed again"
alive "$foreign" || fail "the process that got the server's pid is not stopped"
pid=$(cat "$ws/osbase-sessions/$id/serve.pid")

# 4b''. values that would reach the workspace's shell are checked; webapp_deploy itself refuses a
# production stack
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok SERVE_VERSION='1;touch x' bash scripts/session.sh)
grep -q "bad SERVE_VERSION" "$repo/.setup-state/site-deploy.log" || fail "a bad SERVE_VERSION is refused"
[ "$(deploys)" = 0 ] || fail "and nothing is deployed"
alive "$pid" || fail "or stopped"
set +e
out=$(cd "$repo" && env -i PATH="$tmp/bin:$PATH" HOME="$tmp" DEVSTACK=prod DEVSTACK_PRODUCTION=1 DEVSTACK_WORKSPACE=ws-prod \
  SERVE_VERSION=9.9.9 bash -c '. scripts/lib/env.sh; . scripts/lib/webapp.sh; webapp_deploy prod-1a2b crumb-prod-1a2b' 2>&1); code=$?
set -e
[ "$code" != 0 ] || fail "webapp_deploy refuses a production stack"
echo "$out" | grep -q "refused, stack prod is production" || fail "and says why"
[ ! -e "$ws/osbase-sessions/prod-1a2b" ] || fail "and deploys nothing there"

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

# 5. cleanup: exactly this session, then nothing. Another session's web app stays; what an older
# checkout deployed for this session (~/sessions/<id>, the old website app) goes too.
mkdir -p "$ws/osbase-sessions/other-1a2b/app" "$ws/sessions/$id"
echo "other-1a2b 3192" >> "$ws/osbase-sessions/ports"
printf '%s 3100\nother-1a2b 3101\n' "$id" > "$ws/sessions/ports"
start_old "$ws/sessions/$id/site.pid"
old_pid=$(cat "$ws/sessions/$id/site.pid")
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/cleanup.sh)
grep -q "vault wipe" "$calls" || fail "cleanup purges the vault with Jump's wipe"
grep -q "cms.unregister_site('crumb-$id')" "$calls" || fail "cleanup removes the site"
[ ! -e "$ws/osbase-sessions/$id" ] || fail "cleanup removes the web app's folder"
! alive "$pid" || fail "cleanup stops the web app's server"
grep -q "^$id " "$ws/osbase-sessions/ports" && fail "cleanup frees the web app's port"
grep -qx "other-1a2b 3192" "$ws/osbase-sessions/ports" && [ -d "$ws/osbase-sessions/other-1a2b/app" ] ||
  fail "cleanup keeps another session's web app"
[ ! -e "$ws/sessions/$id" ] || fail "cleanup removes what the old website app deployed"
! alive "$old_pid" || fail "and stops its server"
[ "$(cat "$ws/sessions/ports")" = "other-1a2b 3101" ] || fail "and frees only its old port"
echo "$out" | grep -q "web app of session $id removed" || fail "cleanup says it removed the web app"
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
id=$(node -p "require('$repo/.setup-state/session.json').id")
[ -d "$ws/osbase-sessions/$id/app" ] || fail "and its web app"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/cleanup.sh) || fail "a later cleanup with access finishes the job"
[ ! -e "$ws/osbase-sessions/$id" ] || fail "and removes the web app"

# 6b. a first deploy whose server never answers leaves no server, folder or port behind after cleanup,
# and a server that ignores TERM is killed
touch "$tmp/down" "$tmp/stubborn"
out=$(run "${creds[@]}" T_CODER=tok WEBAPP_WAIT=1 bash scripts/session.sh)
rm "$tmp/down"
echo "$out" | grep -q "the web app did not deploy" || fail "a deploy whose server does not answer fails"
id=$(node -p "require('$repo/.setup-state/session.json').id")
[ -z "$(node -p "require('$repo/.setup-state/session.json').siteUrl ?? ''")" ] || fail "and keeps no address"
pid=$(cat "$ws/osbase-sessions/$id/serve.pid")
alive "$pid" || fail "the failed deploy left its server (the case below means something)"
grep -q "^$id " "$ws/osbase-sessions/ports" || fail "and its port"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/cleanup.sh) || fail "cleanup after a failed deploy"
rm "$tmp/stubborn"
[ ! -e "$ws/osbase-sessions/$id" ] || fail "cleanup removes the folder of a web app that never came up"
! alive "$pid" || fail "cleanup stops its server, also one that ignores TERM"
grep -q "^$id " "$ws/osbase-sessions/ports" && fail "cleanup frees its port"

# 7. a production stack gets no session web app
: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok bash scripts/session.sh --stack prod)
id=$(node -p "require('$repo/.setup-state/session.json').id")
echo "$out" | grep -q "web app: none, stack prod is production" || fail "a production stack says it gets no web app"
[ "$(deploys)" = 0 ] && [ ! -e "$ws/osbase-sessions/$id" ] || fail "a production stack gets no web app"
grep -q "^coder ssh ws-prod" "$calls" || fail "the production test reached its stack (the check above means something)"
[ -z "$(node -p "require('$repo/.setup-state/session.json').siteUrl ?? ''")" ] || fail "and no address"

echo "session tests passed"
