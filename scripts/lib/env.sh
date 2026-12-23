# shellcheck shell=bash
# Shared by scripts/setup.sh, session.sh, cleanup.sh and release-check.sh: the stack and its credentials.
#
#   load_conf            the keys of scripts/devstack.conf (an environment value wins)
#   load_stack [NAME]    picks a stack (NAME, else DEVSTACK) and resolves its credentials into the names the
#                        scripts use: DEVSTACK, DEVSTACK_WORKSPACE, SUPABASE_URL, SUPABASE_ANON_KEY,
#                        SUPABASE_EMAIL, SUPABASE_PASSWORD, CODER_SESSION_TOKEN, and DEVSTACK_PRODUCTION
#                        (1 for a production stack, else empty). Each value is looked up in
#                        this order: 1. the environment (a sandbox's variables), 2. a Coder account secret
#                        (in a Coder workspace these are environment variables already; elsewhere they are
#                        read from the stack's workspace over `coder ssh`), 3. .env.local of the checkout.
#   missing_creds        prints the names (never values) still empty after load_stack
#   coder_cli ARGS...    the Coder CLI with this checkout's own config (scripts/coder)
#   ws_run SCRIPT ARGS   runs a bash script (stdin) in the stack's workspace
#   ws_cmd COMMAND       runs a command string in the stack's workspace, its stdin is data (an archive)
#   admin_sql            runs the SQL on stdin with the stack's service role (pg-meta /pg/query), prints the
#                        JSON result; the service role key is read from the workspace and never printed
#   auth_admin M PATH    a GoTrue admin request (/auth/v1/admin/PATH) with the service role, JSON on stdin
#
# shellcheck disable=SC2016 # the single-quoted scripts expand in the workspace, not here
# Own code: no component maps per-stack variable names onto one set of names; the scripts share it here.

ENV_ROOT=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)

# KEY=value lines of a file into the environment, without overriding what is set already
_load_defaults() {
  local file=$1 line key value
  [ -f "$file" ] || return 0
  while IFS= read -r line || [ -n "$line" ]; do
    [[ "$line" =~ ^[[:space:]]*([A-Za-z_][A-Za-z0-9_]*)=(.*)$ ]] || continue
    key=${BASH_REMATCH[1]}
    value=${BASH_REMATCH[2]}
    [ -n "${!key:-}" ] || export "$key=$value"
  done < "$file"
}

load_conf() { _load_defaults "${DEVSTACK_CONF:-$ENV_ROOT/scripts/devstack.conf}"; }

# the value of a line NAME=... in .env.local, or nothing
_env_local() { sed -n "s/^$1=//p" "${ENV_LOCAL:-$ENV_ROOT/.env.local}" 2> /dev/null | tail -1; }

coder_cli() { CODER_URL=${CODER_URL:-https://coder.zehe-gbr.de} "$ENV_ROOT/scripts/coder" "$@"; }

# inside the stack's own workspace, locally; elsewhere over `coder ssh`
_in_workspace() { [ "${CODER_WORKSPACE_NAME:-}" = "$DEVSTACK_WORKSPACE" ]; }
ws_run() {
  if _in_workspace; then bash -s -- "$@"; else coder_cli ssh "$DEVSTACK_WORKSPACE" -- bash -s -- "$@"; fi
}
ws_cmd() {
  if _in_workspace; then bash -c "$1"; else coder_cli ssh "$DEVSTACK_WORKSPACE" -- "$1"; fi
}

_coder_ok() { _in_workspace || { [ -n "${CODER_SESSION_TOKEN:-}" ] && coder_cli whoami > /dev/null 2>&1; }; }

# NAME=base64 lines of the named variables, read in the stack's workspace (one ssh call)
_ws_values() {
  ws_run "$@" <<< 'for n in "$@"; do printf "%s=%s\n" "$n" "$(printf %s "${!n:-}" | base64 -w0)"; done' 2> /dev/null
}

load_stack() {
  load_conf
  DEVSTACK=${1:-${DEVSTACK:-osbase-cms-dev}}
  export DEVSTACK
  local id=${DEVSTACK//-/_} k
  local ws_var="stack_${id}_WORKSPACE"
  [ -n "${!ws_var:-}" ] || { echo "env: unknown stack '$DEVSTACK' (no stack_${id}_WORKSPACE in scripts/devstack.conf)" >&2; return 2; }
  export DEVSTACK_WORKSPACE=${!ws_var}
  # a production stack (stack_<name>_PRODUCTION=1, scripts/devstack.conf) says so every time it is loaded
  local prod_var="stack_${id}_PRODUCTION"
  DEVSTACK_PRODUCTION=""
  [ "${!prod_var:-}" != 1 ] || DEVSTACK_PRODUCTION=1
  export DEVSTACK_PRODUCTION
  if [ "$DEVSTACK_PRODUCTION" = 1 ]; then
    echo "env: stack '$DEVSTACK' is PRODUCTION. Only its docs vault (the live osBase CMS documentation) is of interest, never a testing ground; its plugin comes from the Obsidian registry or a BRAT draft, never from source. See scripts/devstack.conf." >&2
  fi

  # target name -> name of the variable that holds it for this stack
  declare -A src=()
  for k in URL:SUPABASE_URL KEY:SUPABASE_ANON_KEY EMAIL:SUPABASE_EMAIL PASSWORD:SUPABASE_PASSWORD CODER_TOKEN:CODER_SESSION_TOKEN; do
    local v="stack_${id}_${k%%:*}_VAR"
    src[${k#*:}]=${!v:-}
  done

  # the Coder token: environment or .env.local only (a Coder secret needs the token to be read)
  local t=${src[CODER_SESSION_TOKEN]:-CODER_SESSION_TOKEN} value
  value=${!t:-}
  [ -n "$value" ] || value=$(_env_local "$t")
  [ -z "$value" ] || export CODER_SESSION_TOKEN="$value"

  # 1. environment
  local target name pending=()
  for target in SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_EMAIL SUPABASE_PASSWORD; do
    name=${src[$target]}
    value=""
    [ -z "$name" ] || value=${!name:-}
    if [ -n "$value" ]; then export "$target=$value"; else pending+=("$target"); fi
  done
  [ ${#pending[@]} -gt 0 ] || return 0

  # 2. Coder account secrets (and the workspace's own Supabase for an empty URL_VAR / KEY_VAR)
  if _coder_ok; then
    local names=() line
    for target in "${pending[@]}"; do
      name=${src[$target]}
      if [ -n "$name" ]; then names+=("$name"); fi
    done
    names+=(NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY)
    declare -A remote=()
    while IFS= read -r line; do
      [ -n "$line" ] || continue
      remote[${line%%=*}]=$(printf %s "${line#*=}" | base64 -d 2> /dev/null || true)
    done < <(_ws_values "${names[@]}")
    local still=()
    for target in "${pending[@]}"; do
      name=${src[$target]}
      value=""
      [ -z "$name" ] || value=${remote[$name]:-}
      if [ -z "$value" ] && [ -z "$name" ]; then
        case $target in
          SUPABASE_URL) value=${remote[NEXT_PUBLIC_SUPABASE_URL]:-} ;;
          SUPABASE_ANON_KEY) value=${remote[NEXT_PUBLIC_SUPABASE_ANON_KEY]:-} ;;
        esac
      fi
      if [ -n "$value" ]; then export "$target=$value"; else still+=("$target"); fi
    done
    pending=("${still[@]}")
  fi

  # 3. .env.local (under the stack's name for it, else under the target name)
  for target in "${pending[@]}"; do
    name=${src[$target]:-$target}
    value=$(_env_local "$name")
    [ -n "$value" ] || value=$(_env_local "$target")
    [ -z "$value" ] || export "$target=$value"
  done
  return 0
}

missing_creds() {
  local n out=()
  for n in SUPABASE_URL SUPABASE_ANON_KEY SUPABASE_EMAIL SUPABASE_PASSWORD CODER_SESSION_TOKEN; do
    [ -n "${!n:-}" ] || out+=("$n")
  done
  echo "${out[*]}"
}

# the service role key of the stack, cached for this shell only
_service_key() {
  if [ -z "${_SERVICE_KEY:-}" ]; then
    _SERVICE_KEY=$(ws_run <<< 'printf %s "${SUPABASE_SERVICE_ROLE_KEY:-}"' 2> /dev/null || true)
    [ -n "$_SERVICE_KEY" ] || { echo "env: no service role key in workspace $DEVSTACK_WORKSPACE" >&2; return 1; }
  fi
}

# the setup SQL this checkout ships: the highest supabase/versions/cms.vN.sql (one full file per schema
# version; the latest sets up a new database and updates every released version)
latest_sql() {
  local f best="" n max=-1
  for f in supabase/versions/cms.v*.sql; do
    [ -e "$f" ] || continue
    n=${f##*/cms.v}; n=${n%.sql}
    case $n in '' | *[!0-9]*) continue ;; esac
    if [ "$n" -gt "$max" ]; then max=$n best=$f; fi
  done
  [ -n "$best" ] || { echo "env: no supabase/versions/cms.vN.sql" >&2; return 1; }
  echo "$best"
}

admin_sql() {
  _service_key || return 1
  # the body goes through stdin: the setup SQL is larger than a command line may be
  node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>process.stdout.write(JSON.stringify({query:s})))' |
    curl -fsS -m 300 -X POST "$SUPABASE_URL/pg/query" \
      -H "apikey: $_SERVICE_KEY" -H "Authorization: Bearer $_SERVICE_KEY" -H 'Content-Type: application/json' \
      --data-binary @-
}

auth_admin() {
  _service_key || return 1
  curl -sS -m 30 -o /dev/stdout -w '\n%{http_code}' -X "$1" "$SUPABASE_URL/auth/v1/admin/$2" \
    -H "apikey: $_SERVICE_KEY" -H "Authorization: Bearer $_SERVICE_KEY" -H 'Content-Type: application/json' \
    --data-binary @-
}
