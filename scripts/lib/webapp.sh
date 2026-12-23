# shellcheck shell=bash
# A session's web app: its Crumb & Co site (CMS site crumb-<id>) in the website app's build (app/dist),
# served in the stack's Coder workspace on a port of its own. Shared by scripts/session.sh and cleanup.sh;
# needs scripts/lib/env.sh with load_stack done, and the checkout's root as the working directory.
#
#   webapp_hash SITE        a hash of what a deploy ships: app/dist, the config and the server's version
#   webapp_deploy ID SITE   copies app/dist with a config.json to ~/osbase-sessions/<id>/app in the
#                           workspace and serves it on the session's port (SITE_PORTS)
#   webapp_status ID        "running (pid N)" or "not running"
#   webapp_url ID           https://<port>--<agent>--<workspace>--<owner>.<Coder host>
#   webapp_remove ID        stops it, deletes ~/osbase-sessions/<id>, frees its port; also what an older
#                           checkout deployed for the session (~/sessions/<id>, the old website app)
#
# config.json holds the stack's Supabase URL and publishable key, the site and the history router (the
# shape of app/src/cms/contract.ts appConfig, as src/core/website/url.ts servedConfig serves it, without
# preview and without a token). It goes into the archive on the ssh call's stdin, never into a command
# line or the output.
# In the workspace these are ours: ~/osbase-sessions/<id>/{app,serve.log,serve.pid} and
# ~/osbase-sessions/ports ("<id> <port>" lines, changed under ~/osbase-sessions/ports.lock).
# Own code: the app is static; `serve` (SERVE_VERSION, scripts/devstack.conf) serves it with the
# fallback to index.html the history router needs; Coder has no command that serves a folder on a port.
# shellcheck disable=SC2016 # the single-quoted scripts expand in the workspace, not here

_webapp_id() { [[ "${1:-}" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "webapp: bad session id '${1:-}'" >&2; return 2; }; }

# stops the server of session $1 (its own process group, setsid), in the workspace's home
_WEBAPP_STOP='stop() { if [ -f "$1" ]; then kill -- "-$(cat "$1")" 2> /dev/null || true; rm -f "$1"; fi; }'

_webapp_config() { # SITE: config.json on stdout, from the environment (no value in a command line)
  WEBAPP_SITE=$1 node -e '
    const e = process.env;
    process.stdout.write(JSON.stringify({ supabaseUrl: e.SUPABASE_URL, key: e.SUPABASE_ANON_KEY, site: e.WEBAPP_SITE, router: "history" }, null, 2) + "\n");'
}

webapp_hash() {
  {
    (cd app/dist && find . -type f ! -name config.json -print0 | LC_ALL=C sort -z | xargs -0 sha256sum)
    _webapp_config "$1"
    echo "serve@${SERVE_VERSION:-}"
  } | sha256sum | cut -c1-64
}

# the session's port (allocated once under a lock; taken ones and busy ones are skipped), then the
# workspace's owner and agent: "port owner agent"
_webapp_port() {
  ws_run "$1" "${SITE_PORTS:-3100-3199}" <<< '
    set -euo pipefail
    mkdir -p ~/osbase-sessions && touch ~/osbase-sessions/ports
    exec 9> ~/osbase-sessions/ports.lock && flock 9
    port=$(awk -v s="$1" "\$1 == s { print \$2 }" ~/osbase-sessions/ports)
    if [ -z "$port" ]; then
      for p in $(seq "${2%-*}" "${2#*-}"); do
        awk -v p="$p" "\$2 == p { f = 1 } END { exit !f }" ~/osbase-sessions/ports && continue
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
  host=$(sed -E 's#^https?://([^/:]+).*#\1#' <<< "${CODER_URL:-https://coder.zehe-gbr.de}")
  echo "https://$port--$agent--$DEVSTACK_WORKSPACE--$owner.$host"
}

webapp_status() {
  _webapp_id "$1" || return
  ws_run "$1" <<< '
    pid=$(cat ~/osbase-sessions/"$1"/serve.pid 2> /dev/null || true)
    # a zombie (an ended server whose parent has not reaped it) is not running
    state=$(awk "{ print \$3 }" "/proc/${pid:-none}/stat" 2> /dev/null || true)
    if [ -n "$state" ] && [ "$state" != Z ]; then echo "running (pid $pid)"; else echo "not running"; fi'
}

webapp_deploy() {
  local id=$1 site=$2 port stage
  _webapp_id "$id" || return
  [ -f app/dist/index.html ] || { echo "webapp: app/dist is not built" >&2; return 1; }
  read -r port _ < <(_webapp_port "$id") || true
  [ -n "${port:-}" ] || return 1
  echo "webapp: copying app/dist to $DEVSTACK_WORKSPACE:~/osbase-sessions/$id/app (site $site)"
  stage=$(mktemp -d)
  mkdir "$stage/app"
  cp -R app/dist/. "$stage/app/"
  rm -f "$stage/app/config.json"
  (umask 077 && _webapp_config "$site" > "$stage/app/config.json")
  # the archive is the command's stdin, so the command is a string here, not a script on stdin
  if ! COPYFILE_DISABLE=1 tar -C "$stage/app" -czf - . |
    ws_cmd "$_WEBAPP_STOP; d=~/osbase-sessions/$id && mkdir -p \$d && stop \$d/serve.pid &&
      rm -rf \$d/app.new && mkdir \$d/app.new && tar --warning=no-unknown-keyword -xzf - -C \$d/app.new &&
      rm -rf \$d/app && mv \$d/app.new \$d/app"; then
    rm -rf "$stage"
    return 1
  fi
  rm -rf "$stage"
  echo "webapp: serving it on port $port (serve@$SERVE_VERSION)"
  # a simple command in the background (not `a && b &`, whose subshell would hold the session open);
  # setsid makes it a process group of its own, which stop ends as a whole; the group's leader writes
  # its own pid (setsid forks when it would lead a group already, so $! is not always the leader)
  ws_run "${SERVE_VERSION:?SERVE_VERSION is not set (scripts/devstack.conf)}" "$port" "$id" <<< '
    cd ~/osbase-sessions/"$3" && rm -f serve.pid
    setsid nohup bash -c '"'"'echo $$ > serve.pid; exec npx -y "serve@$1" -s app -l "tcp://0.0.0.0:$2" --no-clipboard'"'"' _ "$1" "$2" \
      > serve.log 2>&1 < /dev/null &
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
  ws_run "$1" <<< "$_WEBAPP_STOP"'
    cd ~
    stop osbase-sessions/"$1"/serve.pid
    rm -rf osbase-sessions/"$1"
    if [ -f osbase-sessions/ports ]; then
      exec 9> osbase-sessions/ports.lock && flock 9
      awk -v s="$1" "\$1 != s" osbase-sessions/ports > osbase-sessions/ports.new && mv osbase-sessions/ports.new osbase-sessions/ports
      exec 9>&-
    fi
    # what an older checkout deployed for this session (the old website app)
    if [ -d sessions/"$1" ]; then
      stop sessions/"$1"/site.pid
      rm -rf sessions/"$1"
      if [ -f sessions/ports ]; then
        exec 8> sessions/ports.lock && flock 8
        awk -v s="$1" "\$1 != s" sessions/ports > sessions/ports.new && mv sessions/ports.new sessions/ports
      fi
    fi'
}
