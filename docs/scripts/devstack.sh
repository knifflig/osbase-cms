#!/usr/bin/env bash
# The site on the dev stack: the Coder workspace "osbase-cms-dev" (DEVSTACK_WORKSPACE), whose Supabase holds the
# test content. Its own loader runs SupaBase Jump's repository, so this script brings the site there itself,
# over `scripts/coder ssh`, onto port 3000, without a push:
#   scripts/devstack.sh env              write the workspace's Supabase URL and key, and the CMS site, into .env.local
#   scripts/devstack.sh deploy           build the static site here, copy out/ there, serve it on port 3000
#   scripts/devstack.sh deploy --server  copy the working tree there, build and run `next start` on port 3000
#   scripts/devstack.sh functions        install the template's edge functions (supabase/functions) there
#   scripts/devstack.sh url|status|logs|stop
#   scripts/devstack.sh remove           stop and delete a session's site and free its port (DEVSTACK_SESSION)
# With DEVSTACK_SESSION=<id> (scripts/session.sh of osbase-cms) every command works on that session's own
# site: ~/sessions/<id>/ (files, log, pid) on a port of its own from ~/sessions/ports, so the sites of
# several branches run side by side; CMS_SITE from the environment wins over .env.local.
# Without it: ~/obase-site*, ~/logs/obase-site.log, /tmp/obase-site.pid on port 3000. Those and our
# folders in ~/.functions in the workspace are ours. The workspace's loader refills ~/.functions on restart and on sync: deploy reinstalls.
# The single-quoted scripts below are meant to expand in the workspace, not here:
# shellcheck disable=SC2016
set -euo pipefail
cd "$(dirname "$0")/.."

WS=${DEVSTACK_WORKSPACE:-osbase-cms-dev}
SESSION=${DEVSTACK_SESSION:-}
SITE_PORTS=${SITE_PORTS:-3100-3199}
if [ -n "$SESSION" ]; then
  [[ "$SESSION" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "devstack: bad session id '$SESSION'" >&2; exit 2; }
  BASE="sessions/$SESSION" # relative to the workspace's home
  OUT="$BASE/site" SRC="$BASE/site-src" LOG="$BASE/site.log" PID="$BASE/site.pid"
else
  BASE="" OUT="obase-site" SRC="obase-site-src" LOG="logs/obase-site.log" PID="/tmp/obase-site.pid"
fi
SERVE_VERSION=$(node -p 'require("./package.json").devDependencies.serve')
export COPYFILE_DISABLE=1 # no macOS metadata files in the archives

say() { echo "devstack: $*" >&2; }
remote() {
  if [ "${CODER_WORKSPACE_NAME:-}" = "$WS" ]; then (cd ~ && bash -s -- "$@"); else scripts/coder ssh "$WS" -- bash -s -- "$@"; fi
}

# stops what the last deploy started; the server runs in its own process group (setsid)
STOP="cd ~ && if [ -f $PID ]; then kill -- \"-\$(cat $PID)\" 2> /dev/null || true; rm -f $PID; fi"

# the site's port: 3000, or the session's port from ~/sessions/ports (allocated once, under a lock)
site_port() {
  if [ -z "$SESSION" ]; then echo 3000; return; fi
  remote "$SESSION" "$SITE_PORTS" <<< '
    set -euo pipefail
    mkdir -p ~/sessions && touch ~/sessions/ports
    exec 9> ~/sessions/ports.lock && flock 9
    port=$(awk -v s="$1" "\$1 == s { print \$2 }" ~/sessions/ports)
    if [ -z "$port" ]; then
      for p in $(seq "${2%-*}" "${2#*-}"); do
        awk -v p="$p" "\$2 == p { f = 1 } END { exit !f }" ~/sessions/ports && continue
        (exec 3<> "/dev/tcp/127.0.0.1/$p") 2> /dev/null && continue
        port=$p && break
      done
      [ -n "$port" ] || { echo "no free port in $2" >&2; exit 1; }
      echo "$1 $port" >> ~/sessions/ports
    fi
    echo "$port"'
}

put_env() { # key value: replace or add a line of .env.local (mode 600)
  mkdir -p .setup-state && touch .env.local
  { grep -v "^$1=" .env.local || true; printf '%s=%s\n' "$1" "$2"; } > .setup-state/env.tmp
  mv .setup-state/env.tmp .env.local
  chmod 600 .env.local
}

cmd_env() {
  local values url key
  values=$(remote <<< 'printf "%s\n%s\n" "${NEXT_PUBLIC_SUPABASE_URL:-}" "${NEXT_PUBLIC_SUPABASE_ANON_KEY:-}"')
  url=$(sed -n 1p <<< "$values")
  key=$(sed -n 2p <<< "$values")
  [[ "$url" == https://* ]] && [ -n "$key" ] || { say "workspace $WS has no Supabase (is its Supabase switched on?)"; exit 1; }
  put_env NEXT_PUBLIC_SUPABASE_URL "$url"
  put_env NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY "$key"
  say ".env.local: Supabase of workspace $WS ($url)"
  # the CMS site to read: the one site the key sees (with several, set CMS_SITE yourself)
  local sites
  sites=$(curl -fsS -m 10 "$url/rest/v1/cms_site?select=site" -H "apikey: $key" -H "Authorization: Bearer $key" 2> /dev/null |
    node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log([...new Set(JSON.parse(s).map(r=>r.site))].join("\n"))}catch{}})' || true)
  if [ -n "$sites" ] && [ "$(grep -c . <<< "$sites")" = 1 ]; then
    put_env CMS_SITE "$sites"
    say ".env.local: CMS site $sites"
  else
    say "CMS site not set (the key sees ${sites:-no site}): set CMS_SITE"
  fi
}

cmd_url() {
  local owner agent host
  read -r owner agent < <(remote <<< 'echo "$CODER_WORKSPACE_OWNER_NAME $CODER_WORKSPACE_AGENT_NAME"')
  host=$(sed -E 's#^https?://([^/:]+).*#\1#' <<< "${CODER_URL:-https://coder.zehe-gbr.de}")
  echo "https://$(site_port)--$agent--$WS--$owner.$host"
}

deploy_static() {
  say "building the static site"
  SITE_MODE=static npm run -s build > /dev/null
  say "copying out/ to $WS:~/$OUT"
  # the archive is the command's stdin, so the command is a string here, not a script on stdin
  tar -C out -czf - . | remote_cmd "$STOP; rm -rf ~/$OUT.new && mkdir -p ~/$OUT.new ~/logs && tar --warning=no-unknown-keyword -xzf - -C ~/$OUT.new && rm -rf ~/$OUT && mv ~/$OUT.new ~/$OUT"
  # a simple command in the background (not `a && b &`, whose subshell would hold the session open);
  # setsid makes it a process group of its own, which `stop` ends as a whole
  remote "$SERVE_VERSION" "$PORT" "$OUT" "$LOG" "$PID" <<< '
    cd ~
    setsid nohup npx -y "serve@$1" "$3" -l "tcp://0.0.0.0:$2" --no-clipboard \
      > "$4" 2>&1 < /dev/null &
    echo $! > "$5"'
}

deploy_server() {
  say "copying the working tree to $WS:~/$SRC"
  # tracked and new files, without those deleted in the working tree
  git ls-files -co --exclude-standard -z | while IFS= read -r -d '' f; do [ -e "$f" ] && printf '%s\0' "$f"; done |
    tar --null -T - -czf - |
    remote_cmd "$STOP; rm -rf ~/$SRC && mkdir -p ~/$SRC ~/logs && tar --warning=no-unknown-keyword -xzf - -C ~/$SRC"
  say "installing and building in $WS (a few minutes)"
  # the CMS site key travels along; languages and everything else come from the CMS
  local site
  site=${CMS_SITE:-$(sed -n 's/^CMS_SITE=//p' .env.local 2> /dev/null | tail -1)}
  [ -n "$site" ] || { say "CMS_SITE is not set: run scripts/devstack.sh env"; exit 1; }
  remote "$PORT" "$site" "$SRC" "$LOG" "$PID" <<< '
    set -euo pipefail
    cd ~ && log=~/$4 pid=$5 && [[ $pid == /* ]] || pid=~/$5
    cd ~/"$3"
    umask 077
    secret=$(node -e "process.stdout.write(require(\"crypto\").randomBytes(32).toString(\"base64url\"))")
    printf "NEXT_PUBLIC_SUPABASE_URL=%s\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=%s\nFLAGS_SECRET=%s\nCMS_SITE=%s\n" \
      "$NEXT_PUBLIC_SUPABASE_URL" "$NEXT_PUBLIC_SUPABASE_ANON_KEY" "$secret" "$2" > .env.local
    npm ci --no-audit --no-fund > "$log" 2>&1
    SITE_MODE=server npx next build >> "$log" 2>&1
    SITE_MODE=server setsid nohup npx next start -p "$1" >> "$log" 2>&1 < /dev/null &
    echo $! > "$pid"' || { say "failed, see: scripts/devstack.sh logs"; exit 1; }
}

cmd_status() {
  remote "$PORT" "$PID" <<< '
    cd ~
    pid=$(cat "$2" 2> /dev/null || true)
    if [ -n "$pid" ] && kill -0 "$pid" 2> /dev/null; then
      echo "running (pid $pid), http://localhost:$1 answers $(curl -s -o /dev/null -m 5 -w "%{http_code}" "http://localhost:$1/" || echo none)"
    else
      echo "not running"
    fi'
}

wait_up() {
  for _ in $(seq 30); do
    if remote "$PORT" <<< 'curl -fs -o /dev/null -m 5 "http://localhost:$1/"'; then return 0; fi
    sleep 2
  done
  say "the site did not come up, see: scripts/devstack.sh logs"
  return 1
}

# the dev stack's edge runtime serves ~/.functions (one folder per function); ours replace their folders only
cmd_functions() {
  local names
  names=$(find supabase/functions -mindepth 1 -maxdepth 1 -type d -exec basename {} \; | tr '\n' ' ')
  [ -n "$names" ] || { say "no functions in supabase/functions"; return 0; }
  # shellcheck disable=SC2086 # names are folder names without spaces
  COPYFILE_DISABLE=1 tar --no-xattrs -C supabase/functions --exclude '*.test.ts' -czf - $names |
    scripts/coder ssh "$WS" -- "cd ~/.functions && rm -rf $names && tar --warning=no-unknown-keyword -xzf -"
  say "edge functions installed in $WS: $names"
  # the runtime starts once ~/.functions/main exists; without a router of the workspace's own, ours serves
  # (written aside and moved in whole, so the runtime never sees a half-written one)
  scripts/coder ssh "$WS" -- 'cd ~/.functions &&
    if [ ! -e main ] || grep -qs "obase-cms-starter dev router" main/index.ts; then
      rm -rf .main.new && mkdir .main.new && cat > .main.new/index.ts && rm -rf main && mv .main.new main
    else cat > /dev/null; fi' < scripts/devstack/functions-main.ts
  local api code=""
  api=$(sed -n 's/^NEXT_PUBLIC_SUPABASE_URL=//p' .env.local 2> /dev/null | tail -1)
  [ -n "$api" ] || return 0
  # an unknown key: 404 from the function itself means the runtime and the router are up
  for _ in $(seq 15); do
    code=$(curl -s -o /dev/null -m 10 -w '%{http_code}' "$api/functions/v1/cms-media/obase-probe.png" || true)
    [ "$code" = 404 ] && { say "cms-media answers at $api/functions/v1/cms-media/"; return 0; }
    sleep 2
  done
  say "cms-media does not answer yet (HTTP ${code:-none}); the edge runtime may still be starting"
}

# a command string over ssh whose stdin is data (an archive), not a script
remote_cmd() {
  if [ "${CODER_WORKSPACE_NAME:-}" = "$WS" ]; then (cd ~ && bash -c "$1"); else scripts/coder ssh "$WS" -- "$1"; fi
}

cmd_remove() {
  [ -n "$SESSION" ] || { say "remove needs DEVSTACK_SESSION"; exit 2; }
  remote "$SESSION" "$BASE" <<< "$STOP"'
    cd ~ && rm -rf "$2"
    if [ -f ~/sessions/ports ]; then
      exec 9> ~/sessions/ports.lock && flock 9
      awk -v s="$1" "\$1 != s" ~/sessions/ports > ~/sessions/ports.new && mv ~/sessions/ports.new ~/sessions/ports
    fi'
  say "removed the site of session $SESSION"
}

PORT=$(case "${1:-}" in deploy | status | url) site_port ;; *) echo 3000 ;; esac)

case "${1:-}" in
  env) cmd_env ;;
  functions) cmd_functions ;;
  deploy)
    cmd_functions
    if [ "${2:-}" = --server ]; then deploy_server; else deploy_static; fi
    wait_up
    say "deployed: $(cmd_url) (owner only; signed in to Coder in the browser)"
    ;;
  url) cmd_url ;;
  status) cmd_status ;;
  logs) remote "$LOG" <<< 'cd ~ && tail -n "${LINES:-80}" "$1" 2> /dev/null || echo "no log yet"' ;;
  stop) remote <<< "$STOP" && say "stopped" ;;
  remove) cmd_remove ;;
  *)
    sed -n '2,16p' "$0" | sed 's/^# \{0,1\}//'
    exit 2
    ;;
esac
