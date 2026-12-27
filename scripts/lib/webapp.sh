# shellcheck shell=bash
# A session's web app: its Crumb & Co site (the CMS site of its vault id crumb-<id>) in the website app's build (webapp/dist),
# served in the stack's Coder workspace on a port of its own. Shared by scripts/session.sh and cleanup.sh;
# needs scripts/lib/env.sh with load_stack done, and the checkout's root as the working directory.
#
#   webapp_hash VAULT_ID    a hash of what a deploy ships: webapp/dist, the config and the server's version
#   webapp_deploy ID VAULT_ID  removes the session's old website app (~/sessions/<id>), copies webapp/dist with a
#                           config.json to ~/osbase-sessions/<id>/app in the workspace and serves it on the
#                           session's port (SITE_PORTS); refused on a production stack
#   webapp_status ID        "running (pid N)" (the server is ours and its port answers) or "not running"
#   webapp_url ID           https://<port>--<agent>--<workspace>--<owner>.<Coder host>
#   webapp_remove ID        stops it, deletes ~/osbase-sessions/<id>, frees its port; also what an older
#                           checkout deployed for the session (~/sessions/<id>, the old website app)
#
# config.json holds the stack's Supabase URL and publishable key, the vault id (vaultId: it names the site), the history router and the
# plugin's version (pluginVersion, from manifest.json) (the
# shape of the web app's src/cms/contract.ts appConfig, as src/core/website/url.ts servedConfig serves it, without
# preview and without a token). It goes into the archive on the ssh call's stdin, never into a command
# line or the output.
# In the workspace these are ours: ~/osbase-sessions/<id>/{app,serve.log,serve.pid,serve.pid.start} and
# ~/osbase-sessions/ports ("<id> <port>" lines, changed under ~/osbase-sessions/ports.lock).
# Own code: the app is static; `serve` (SERVE_VERSION, scripts/devstack.conf) serves it with the
# fallback to index.html the history router needs; Coder has no command that serves a folder on a port.
# shellcheck disable=SC2016 # the single-quoted scripts expand in the workspace, not here

_webapp_id() { [[ "${1:-}" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "webapp: bad session id '${1:-}'" >&2; return 2; }; }

# the values that reach the workspace's shell
_webapp_check() { # NAME VALUE PATTERN
  [[ "$2" =~ $3 ]] || { echo "webapp: bad $1 '$2' (expected $3)" >&2; return 2; }
}

# Functions for the workspace's shell. A pid file holds the pid of the server's process group leader and
# PIDFILE.start its start time (field 22 of /proc/<pid>/stat), so a pid that was reused by another
# process is never taken for the server. A pid file without .start (an older checkout's) is ours when its
# process started no later than the file was written. The fields of /proc/<pid>/stat are read after the
# last ")": the process's name before it may hold spaces and parentheses.
#   proc PID          "STATE START" of a process
#   group PGID        a process of that group runs (zombies, ended but not reaped, do not count)
#   running PIDFILE   its server runs (not a zombie) and is ours
#   stop PIDFILE      ends its server's process group (TERM, up to about 5 s, then KILL), removes the file
#   lead VERSION PORT the server's group leader: notes its pid and start time, then becomes the server
_WEBAPP_PROC='
proc() { local s f; s=$(cat "/proc/$1/stat" 2> /dev/null) || return 1; read -ra f <<< "${s##*) }"; echo "${f[0]} ${f[19]}"; }
group() {
  local s f p
  for p in /proc/[0-9]*/stat; do
    s=$(cat "$p" 2> /dev/null) || continue
    read -ra f <<< "${s##*) }"
    [ "${f[2]}" = "$1" ] && [ "${f[0]}" != Z ] && return 0
  done
  return 1
}
_ours() { # PIDFILE START
  if [ -f "$1.start" ]; then [ "$2" = "$(cat "$1.start")" ]; return; fi
  local btime
  btime=$(sed -n "s/^btime //p" /proc/stat)
  [ $((btime + $2 / $(getconf CLK_TCK))) -le $(($(stat -c %Y "$1") + 5)) ]
}
running() {
  local pid st start
  pid=$(cat "$1" 2> /dev/null || true)
  [[ $pid =~ ^[0-9]+$ ]] && read -r st start < <(proc "$pid") && [ "$st" != Z ] && _ours "$1" "$start"
}
stop() {
  local pid st start mine=0
  pid=$(cat "$1" 2> /dev/null || true)
  if [[ $pid =~ ^[0-9]+$ ]]; then
    if read -r st start < <(proc "$pid") && [ "$st" != Z ]; then
      _ours "$1" "$start" && mine=1
    elif group "$pid"; then
      mine=1 # the leader ended; the kernel keeps its pid while its group lives, so the rest is ours
    fi
    if [ "$mine" = 1 ]; then
      kill -TERM -- "-$pid" 2> /dev/null || true
      for _ in $(seq 50); do group "$pid" || break; sleep 0.1; done
      ! group "$pid" || kill -KILL -- "-$pid" 2> /dev/null || true
    fi
  fi
  rm -f "$1" "$1.start"
}
lead() {
  local st start
  read -r st start < <(proc $$)
  echo "$start" > serve.pid.start && echo $$ > serve.pid
  exec npx -y "serve@$1" -s app -l "tcp://0.0.0.0:$2" --no-clipboard --no-port-switching
}
'

# what an older checkout deployed for session $1 (the old website app): ~/sessions/<id> and its port
_WEBAPP_LEGACY='
legacy_remove() {
  [ -d ~/sessions/"$1" ] || return 0
  stop ~/sessions/"$1"/site.pid
  rm -rf ~/sessions/"$1"
  if [ -f ~/sessions/ports ]; then
    exec 8> ~/sessions/ports.lock && flock 8
    awk -v s="$1" "\$1 != s" ~/sessions/ports > ~/sessions/ports.new && mv ~/sessions/ports.new ~/sessions/ports
    exec 8>&-
  fi
}
'

_webapp_config() { # VAULT_ID: config.json on stdout, from the environment (no value in a command line)
  WEBAPP_VAULT_ID=$1 node -e '
    const e = process.env;
    const config = { supabaseUrl: e.SUPABASE_URL, key: e.SUPABASE_ANON_KEY, vaultId: e.WEBAPP_VAULT_ID, router: "history" };
    // the plugin version the footer shows, as the plugin passes it (manifest.json of this checkout)
    try { config.pluginVersion = JSON.parse(require("fs").readFileSync("manifest.json", "utf8")).version; } catch { /* no manifest.json: left out */ }
    process.stdout.write(JSON.stringify(config, null, 2) + "\n");'
}

webapp_hash() {
  {
    (cd webapp/dist && find . -type f ! -name config.json -print0 | LC_ALL=C sort -z | xargs -0 sha256sum)
    _webapp_config "$1"
    echo "serve@${SERVE_VERSION:-}"
  } | sha256sum | cut -c1-64
}

# the session's port (allocated once under a lock; taken ones, those of the old website app in
# ~/sessions/ports and busy ones are skipped), then the workspace's owner and agent: "port owner agent"
_webapp_port() {
  local ports=${SITE_PORTS:-3100-3199}
  _webapp_check SITE_PORTS "$ports" '^[0-9]+-[0-9]+$' || return
  ws_run "$1" "$ports" <<< '
    set -euo pipefail
    mkdir -p ~/osbase-sessions && touch ~/osbase-sessions/ports
    exec 9> ~/osbase-sessions/ports.lock && flock 9
    port=$(awk -v s="$1" "\$1 == s { print \$2 }" ~/osbase-sessions/ports)
    if [ -z "$port" ]; then
      for p in $(seq "${2%-*}" "${2#*-}"); do
        awk -v p="$p" "\$2 == p { f = 1 } END { exit !f }" ~/osbase-sessions/ports && continue
        [ -f ~/sessions/ports ] && awk -v p="$p" "\$2 == p { f = 1 } END { exit !f }" ~/sessions/ports && continue
        (exec 3<> "/dev/tcp/127.0.0.1/$p") 2> /dev/null && continue
        port=$p && break
      done
      [ -n "$port" ] || { echo "no free port in $2" >&2; exit 1; }
      echo "$1 $port" >> ~/osbase-sessions/ports
    fi
    echo "$port ${CODER_WORKSPACE_OWNER_NAME:-} ${CODER_WORKSPACE_AGENT_NAME:-main}"'
}

webapp_url() {
  _webapp_id "$1" || return
  local port owner agent host
  read -r port owner agent < <(_webapp_port "$1") || true
  [ -n "${port:-}" ] && [ -n "${owner:-}" ] || { echo "webapp: no port or owner in workspace $DEVSTACK_WORKSPACE" >&2; return 1; }
  _webapp_check port "$port" '^[0-9]+$' || return
  host=$(sed -E 's#^https?://([^/:]+).*#\1#' <<< "${CODER_URL:-https://coder.zehe-gbr.de}")
  echo "https://$port--$agent--$DEVSTACK_WORKSPACE--$owner.$host"
}

# running: the server is ours, not a zombie, and its port answers
webapp_status() {
  _webapp_id "$1" || return
  ws_run "$1" <<< "$_WEBAPP_PROC"'
    d=~/osbase-sessions/"$1"
    port=$(awk -v s="$1" "\$1 == s { print \$2 }" ~/osbase-sessions/ports 2> /dev/null || true)
    if running "$d/serve.pid" && [[ $port =~ ^[0-9]+$ ]] &&
      curl -fs -o /dev/null -m 5 "http://localhost:$port/config.json"; then
      echo "running (pid $(cat "$d/serve.pid"))"
    else
      echo "not running"
    fi'
}

webapp_deploy() {
  local id=$1 vault=$2 port stage
  [ "${DEVSTACK_PRODUCTION:-}" != 1 ] || { echo "webapp: refused, stack ${DEVSTACK:-} is production: no session web app there" >&2; return 1; }
  _webapp_id "$id" || return
  : "${SERVE_VERSION:?SERVE_VERSION is not set (scripts/devstack.conf)}"
  _webapp_check SERVE_VERSION "$SERVE_VERSION" '^[0-9][0-9.]*$' || return
  [ -f webapp/dist/index.html ] || { echo "webapp: webapp/dist is not built" >&2; return 1; }
  # the old website app of this session goes first: its server and folder, and its port
  ws_run "$id" <<< "$_WEBAPP_PROC$_WEBAPP_LEGACY"'legacy_remove "$1"' || return 1
  read -r port _ < <(_webapp_port "$id") || true
  [ -n "${port:-}" ] || return 1
  _webapp_check port "$port" '^[0-9]+$' || return
  echo "webapp: copying webapp/dist to $DEVSTACK_WORKSPACE:~/osbase-sessions/$id/app (vault id $vault)"
  stage=$(mktemp -d)
  mkdir "$stage/app"
  cp -R webapp/dist/. "$stage/app/"
  rm -f "$stage/app/config.json"
  (umask 077 && _webapp_config "$vault" > "$stage/app/config.json")
  # the running server stops first; then the archive is the command's stdin, so that command is a
  # string (for the workspace's login shell), not a script on stdin
  if ! ws_run "$id" <<< "$_WEBAPP_PROC"'mkdir -p ~/osbase-sessions/"$1" && stop ~/osbase-sessions/"$1"/serve.pid' ||
    ! COPYFILE_DISABLE=1 tar -C "$stage/app" -czf - . |
    ws_cmd "d=~/osbase-sessions/$id &&
      rm -rf \$d/app.new && mkdir \$d/app.new && tar --warning=no-unknown-keyword -xzf - -C \$d/app.new &&
      rm -rf \$d/app && mv \$d/app.new \$d/app"; then
    rm -rf "$stage"
    return 1
  fi
  rm -rf "$stage"
  echo "webapp: serving it on port $port (serve@$SERVE_VERSION)"
  # a simple command in the background (not `a && b &`, whose subshell would hold the session open);
  # setsid makes it a process group of its own, which stop ends as a whole; the group's leader (lead)
  # writes its own pid (setsid forks when it would lead a group already, so $! is not always the leader)
  ws_run "$SERVE_VERSION" "$port" "$id" <<< "$_WEBAPP_PROC"'
    cd ~/osbase-sessions/"$3" && rm -f serve.pid serve.pid.start
    export -f proc lead
    setsid nohup bash -c "lead \"\$@\"" _ "$1" "$2" > serve.log 2>&1 < /dev/null &
    for _ in $(seq 50); do [ -s serve.pid ] && exit 0; sleep 0.1; done
    echo "the server did not start" >&2; exit 1' || return 1
  local _i
  for _i in $(seq "${WEBAPP_WAIT:-30}"); do
    if ws_run "$port" <<< 'curl -fs -o /dev/null -m 5 "http://localhost:$1/config.json"'; then
      echo "webapp: up on port $port"
      return 0
    fi
    sleep 2
  done
  echo "webapp: it did not come up, see ~/osbase-sessions/$id/serve.log in $DEVSTACK_WORKSPACE" >&2
  return 1
}

webapp_remove() {
  _webapp_id "$1" || return
  ws_run "$1" <<< "$_WEBAPP_PROC$_WEBAPP_LEGACY"'
    cd ~
    stop osbase-sessions/"$1"/serve.pid
    rm -rf osbase-sessions/"$1"
    if [ -f osbase-sessions/ports ]; then
      exec 9> osbase-sessions/ports.lock && flock 9
      awk -v s="$1" "\$1 != s" osbase-sessions/ports > osbase-sessions/ports.new && mv osbase-sessions/ports.new osbase-sessions/ports
      exec 9>&-
    fi
    legacy_remove "$1"'
}
