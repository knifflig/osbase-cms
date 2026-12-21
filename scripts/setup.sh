#!/usr/bin/env bash
# Sets up a machine for development: a Claude Code cloud sandbox (.claude/settings.json runs it at
# every session start), a developer's machine or a Coder workspace. Repeatable, quiet, never asks:
#   1. dependencies and the plugin build of this checkout (scripts/lib/deps.sh)
#   2. on Linux: the libraries Obsidian needs and a virtual display (apt)
#   3. the stack (scripts/devstack.conf, --stack NAME or DEVSTACK) and its credentials
#      (scripts/lib/env.sh: environment, then Coder account secrets, then .env.local)
#   4. the website's dependencies and the pinned Coder CLI (docs/scripts/setup.sh)
#   5. the stack's database, once: SupaBase Jump's setup SQL and the latest supabase/versions/cms.vN.sql when they are
#      missing, and the Supabase user SUPABASE_EMAIL
#   6. this checkout's session: scripts/session.sh (its own vault, CMS site and web app)
# Run: scripts/setup.sh [--stack NAME] [session.sh options]
#      SETUP_SKIP_VAULT=1 scripts/setup.sh   dependencies and build only
#
# Dependencies and the build must work (exit 1 otherwise). Everything about the stack only warns: a
# session without a display or without credentials is still usable for everything but the vault.
# No secret is ever printed; .env.local is gitignored.
set -euo pipefail
cd "$(dirname "$0")/.."

say() { echo "setup: $*"; }
state=.setup-state
mkdir -p "$state"
# shellcheck source=scripts/lib/deps.sh
. scripts/lib/deps.sh
# shellcheck source=scripts/lib/env.sh
. scripts/lib/env.sh

stack=""
args=("$@")
while [ $# -gt 0 ]; do
  case $1 in
    --stack) stack=${2:?--stack needs a name}; shift 2 ;;
    *) shift ;;
  esac
done

ensure_deps || exit 1

if [ "${SETUP_SKIP_VAULT:-}" = 1 ]; then
  say "ready (vault skipped)"
  exit 0
fi

# Obsidian is an Electron app: on Linux it needs these libraries and, without a screen, Xvfb
if [ "$(uname -s)" = Linux ] && ! command -v Xvfb > /dev/null; then
  if command -v apt-get > /dev/null; then
    say "installing Obsidian's system libraries"
    sudo=""
    [ "$(id -u)" = 0 ] || sudo="sudo -n"
    alsa=libasound2t64
    apt-cache show "$alsa" > /dev/null 2>&1 || alsa=libasound2
    {
      $sudo apt-get update -q &&
        DEBIAN_FRONTEND=noninteractive $sudo apt-get install -y -q --no-install-recommends \
          xvfb libgtk-3-0 libnotify4 libnss3 libxss1 "$alsa" libgbm1 libsecret-1-0 libdrm2 xdg-utils ca-certificates
    } > "$state/apt.log" 2>&1 || say "could not install them (see $state/apt.log): Obsidian will not start"
  else
    say "no apt-get here: install Xvfb and Obsidian's libraries yourself, or the vault stays off"
  fi
fi

# the stack's database: SupaBase Jump's tables and the CMS, each only when missing (both scripts are
# safe to run again; a branch with another setup SQL uses its own stack or `session.sh --apply-sql`),
# and the Supabase user SupaBase Jump signs in with (422: it exists already)
bootstrap_stack() {
  local user
  has() { admin_sql <<< "select to_regclass('$1') is not null as ok" | grep -q '"ok":true'; }
  if ! has public.vault_files; then
    say "stack $DEVSTACK: setting up SupaBase Jump's tables"
    admin_sql < supabase/fixtures/jump-setup.sql > /dev/null || { say "SupaBase Jump's setup SQL failed"; return 0; }
  fi
  if ! has cms.sites; then
    local setup
    setup=$(latest_sql) || return 0
    say "stack $DEVSTACK: setting up the CMS ($setup)"
    admin_sql < "$setup" > /dev/null || { say "$setup failed"; return 0; }
  fi
  user=$(node -e 'process.stdout.write(JSON.stringify({ email: process.env.SUPABASE_EMAIL, password: process.env.SUPABASE_PASSWORD, email_confirm: true }))' |
    auth_admin POST users | tail -1 || true)
  case $user in
    200 | 201) say "stack $DEVSTACK: created the Supabase user SUPABASE_EMAIL" ;;
    422) ;;
    *) say "stack $DEVSTACK: could not check the Supabase user (HTTP ${user:-none})" ;;
  esac
}

# the Coder CLI comes with the website's setup; it reads the stack's URL and key from the environment
load_stack "$stack" || exit 1
export NEXT_PUBLIC_SUPABASE_URL=${SUPABASE_URL:-} NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${SUPABASE_ANON_KEY:-}
CMS_SITE=$(scripts/session.sh site-key "${args[@]}" 2> /dev/null || true)
export CMS_SITE
ensure_docs || say "the website's setup failed (see $state/docs-setup.log)"
load_stack "$stack" || exit 1 # again, now that the Coder CLI is there

missing=$(missing_creds)
if [ -n "$missing" ]; then
  say "stack $DEVSTACK: $missing not set (see .env.example): the vault will not sync"
elif ! _coder_ok; then
  say "stack $DEVSTACK: Coder does not accept CODER_SESSION_TOKEN (or the Coder CLI is missing): the vault will not sync"
else
  bootstrap_stack
fi

exec scripts/session.sh up "${args[@]}"
