#!/usr/bin/env bash
# Removes exactly one development session (scripts/session.sh), before its sandbox or worktree goes:
#   1. its SupaBase Jump vault on the server, with Jump's own wipe (attachments, version history, rows of
#      vault id crumb-<id>); Obsidian is started for it when it does not run
#   2. its CMS site (cms.unregister_site)
#   3. its web app in the stack's workspace and that port (scripts/lib/webapp.sh webapp_remove)
#   4. Obsidian, the vault folder, the session's state and its DevTools port on this machine
# Other sessions on the same machine or stack are never touched. Idempotent: a second run, or a run
# without a session, does nothing. When the server part fails the local session is kept (exit 1), so
# a later run can finish the job.
# Run: scripts/cleanup.sh [--dir PATH] [--keep-local]
#   .claude/settings.json runs it when a Claude Code session ends.
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
say() { echo "cleanup: $*"; }

dir="" keep_local=0
while [ $# -gt 0 ]; do
  case $1 in
    --dir) dir=${2:?}; shift 2 ;;
    --keep-local) keep_local=1; shift ;;
    *) say "unknown option $1"; exit 2 ;;
  esac
done
if [ -n "$dir" ] && [ "$(cd "$dir" 2> /dev/null && pwd || true)" != "$here" ]; then
  [ -x "$dir/scripts/cleanup.sh" ] || { say "$dir has no session"; exit 0; }
  opts=()
  [ "$keep_local" = 0 ] || opts+=(--keep-local)
  exec "$dir/scripts/cleanup.sh" "${opts[@]}"
fi
cd "$here"
state=.setup-state
session_file=$state/session.json
[ -f "$session_file" ] || { say "no session in this checkout: nothing to do"; exit 0; }

json_get() { node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(String(j[process.argv[2]]??""))' "$session_file" "$1"; }
id=$(json_get id)
stack=$(json_get stack)
vault_id=$(json_get vaultId)
devtools_port=$(json_get devtoolsPort)
registered=$(json_get registered)
syncing=$(json_get syncing)
site_url=$(json_get siteUrl)

# shellcheck source=scripts/lib/env.sh
. scripts/lib/env.sh
# shellcheck source=scripts/lib/webapp.sh
. scripts/lib/webapp.sh
load_stack "$stack" || exit 1

export DEV_VAULT_DIR=$here/mockups DEV_STATE_DIR=$here/$state/vault JUMP_VAULT_ID=$vault_id
[ -z "$devtools_port" ] || export DEV_PORT=$devtools_port
vault() { node scripts/dev-vault.mjs "$@"; }

failed=0
missing=$(missing_creds)
if [ -z "$syncing$registered$site_url" ]; then
  : # nothing of this session reached the stack
elif [ -n "$missing" ]; then
  say "stack $stack: $missing not set: cannot purge vault $vault_id on the server"
  failed=1
else
  # 1. the vault on the server
  if [ -n "$syncing" ] && [ -d "$DEV_VAULT_DIR" ]; then
    if vault running || vault start; then
      if msg=$(vault wipe 2>&1); then say "$msg"; else say "vault $vault_id: $msg"; failed=1; fi
    else
      say "Obsidian did not start: vault $vault_id stays on the server"
      failed=1
    fi
  fi
  # 2. the CMS site
  if [ -n "$registered" ]; then
    if admin_sql <<< "select cms.unregister_site('$vault_id') as removed" > /dev/null; then
      say "CMS site $vault_id removed"
    else
      say "could not remove CMS site $vault_id"
      failed=1
    fi
  fi
  # 3. the web app: whenever the session reached the stack (a first deploy that failed may have left a
  # server, a folder and a port; webapp_remove is idempotent); a production stack never gets one
  if [ -n "$registered$site_url" ] && [ "${DEVSTACK_PRODUCTION:-}" != 1 ]; then
    if webapp_remove "$id" > /dev/null 2>&1; then
      say "web app of session $id removed"
    else
      say "could not remove the web app of session $id"
      failed=1
    fi
  fi
fi

if [ "$failed" = 1 ]; then
  say "session $id kept on this machine, run scripts/cleanup.sh again"
  vault stop || true
  exit 1
fi

# 4. this machine
vault stop || true
if [ "$keep_local" = 0 ]; then
  rm -rf "$DEV_VAULT_DIR" "$DEV_STATE_DIR"
fi
registry="$(git rev-parse --git-common-dir)/osbase-sessions"
if [ -n "$devtools_port" ] && [ -f "$registry/devtools-ports" ]; then
  grep -v "^$devtools_port $id " "$registry/devtools-ports" > "$registry/devtools-ports.tmp" || true
  mv "$registry/devtools-ports.tmp" "$registry/devtools-ports"
fi
rm -f "$session_file"
say "session $id removed"
