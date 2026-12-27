#!/usr/bin/env bash
# One development session: a branch in a checkout (a worktree), with its own Crumb & Co vault, its own
# SupaBase Jump vault id, its own CMS site and its own web app in the stack's Coder workspace. Several
# sessions run side by side on one machine and on one stack. scripts/setup.sh ends with `session.sh up`;
# scripts/cleanup.sh removes exactly one session again. Idempotent: a second run reuses the session's
# id, vault, ports and site and only brings them up to date.
#
#   scripts/session.sh [up] [options]   set up or refresh the session of this checkout
#   scripts/session.sh info             the session's settings as JSON (no secrets)
#   scripts/session.sh vault-id         the session's SupaBase Jump vault id, which names its CMS site (creates the id if there is none)
# Options:
#   --stack NAME     the stack (scripts/devstack.conf; default DEVSTACK). Fixed for the session's life.
#   --dir PATH       work on the checkout at PATH; with --branch, created as a worktree when missing
#   --branch NAME    the branch of a new worktree (made from HEAD when it does not exist)
#   --id ID          the session id (default: <branch slug>-<4 hex>, kept in .setup-state/session.json)
#   --reseed         seed the vault again from MOCKUPS_REF (while it syncs: through Obsidian, so removed
#                    files are deleted on every device; else the folder is replaced)
#   --no-site        no web app in the workspace
#   --redeploy       deploy the web app again even when it runs and its build is unchanged; a rerun
#                    otherwise keeps a running web app whose build (webapp/dist and its config) is unchanged
#   --apply-sql --yes  apply this checkout's latest supabase/versions/cms.vN.sql to the stack (affects every session on it;
#                    registered sites are kept)
#
# Steps of `up`: dependencies and build (the plugin and the web app in ./webapp, a worktree of the branch webapp), the vault seeded from the pinned commit MOCKUPS_REF of the
# orphan branch mockups, Obsidian with SupaBase Jump, BRAT and this plugin (from source) on a DevTools
# port of its own, the upload to vault id crumb-<id>, cms.register_site(vault id), the web app on its own port:
# the session's Crumb & Co site in the website app (webapp/dist) in the stack's Coder workspace
# (scripts/lib/webapp.sh; none on a production stack).
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)

say() { echo "session: $*"; }
die() { say "$*"; exit 1; }

cmd=up
case ${1:-} in up | info | vault-id) cmd=$1; shift ;; esac
stack="" dir="" branch="" id="" reseed=0 site=1 redeploy=0 apply_sql=0 yes=0
while [ $# -gt 0 ]; do
  case $1 in
    --stack) stack=${2:?}; shift 2 ;;
    --dir) dir=${2:?}; shift 2 ;;
    --branch) branch=${2:?}; shift 2 ;;
    --id) id=${2:?}; shift 2 ;;
    --reseed) reseed=1; shift ;;
    --no-site) site=0; shift ;;
    --redeploy) redeploy=1; shift ;;
    --apply-sql) apply_sql=1; shift ;;
    --yes) yes=1; shift ;;
    *) die "unknown option $1 (see the head of scripts/session.sh)" ;;
  esac
done

# another checkout: create it as a worktree if needed, then run that checkout's own script there
if [ -n "$dir" ] && [ "$(cd "$dir" 2> /dev/null && pwd || true)" != "$here" ]; then
  if [ ! -e "$dir/scripts/session.sh" ]; then
    [ -n "$branch" ] || die "$dir is no checkout: give --branch to create it as a worktree"
    if git -C "$here" rev-parse -q --verify "refs/heads/$branch" > /dev/null; then
      git -C "$here" worktree add -q "$dir" "$branch"
    else
      git -C "$here" worktree add -q -b "$branch" "$dir"
    fi
  fi
  [ -x "$dir/scripts/session.sh" ] || die "$dir has no scripts/session.sh: its branch predates per-session setups"
  opts=()
  [ -z "$stack" ] || opts+=(--stack "$stack")
  [ -z "$id" ] || opts+=(--id "$id")
  [ "$reseed" = 0 ] || opts+=(--reseed)
  [ "$site" = 1 ] || opts+=(--no-site)
  [ "$redeploy" = 0 ] || opts+=(--redeploy)
  [ "$apply_sql" = 0 ] || opts+=(--apply-sql)
  [ "$yes" = 0 ] || opts+=(--yes)
  exec "$dir/scripts/session.sh" "$cmd" "${opts[@]}"
fi
cd "$here"
state=.setup-state
mkdir -p "$state"
session_file=$state/session.json

# shellcheck source=scripts/lib/env.sh
. scripts/lib/env.sh
# shellcheck source=scripts/lib/deps.sh
. scripts/lib/deps.sh
# shellcheck source=scripts/lib/webapp.sh
. scripts/lib/webapp.sh
load_conf

json_get() { node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(String(j[process.argv[2]]??""))' "$session_file" "$1" 2> /dev/null || true; }

# --- the session's id and stack (kept for the session's life)
[ -n "$branch" ] || branch=$(git branch --show-current 2> /dev/null || true)
[ -n "$branch" ] || branch=detached
known_id=$(json_get id)
known_stack=$(json_get stack)
if [ -n "$known_id" ]; then
  [ -z "$id" ] || [ "$id" = "$known_id" ] || die "this checkout is session $known_id: run scripts/cleanup.sh before using --id $id"
  id=$known_id
fi
if [ -z "$id" ]; then
  slug=$(printf %s "$branch" | tr '[:upper:]' '[:lower:]' | sed -E 's#^claude/##; s/[^a-z0-9]+/-/g; s/^-+|-+$//g' | cut -c1-20 | sed -E 's/-+$//')
  id="${slug:-session}-$(od -An -N2 -tx1 /dev/urandom | tr -d ' \n')"
fi
[[ "$id" =~ ^[a-z0-9][a-z0-9-]{0,40}$ ]] || die "bad session id '$id' (lowercase letters, digits and -)"
stack=${stack:-${known_stack:-$DEVSTACK}}
[ -z "$known_stack" ] || [ "$stack" = "$known_stack" ] || die "this session runs on stack $known_stack: run scripts/cleanup.sh before switching to $stack"
vault_id="crumb-$id"

save() { # key=value pairs into session.json (no secrets)
  node -e '
    const fs = require("fs"), f = process.argv[1];
    const j = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : {};
    for (const kv of process.argv.slice(2)) { const i = kv.indexOf("="); const v = kv.slice(i + 1); j[kv.slice(0, i)] = /^\d+$/.test(v) ? Number(v) : v; }
    fs.writeFileSync(f, JSON.stringify(j, null, 2) + "\n");' "$session_file" "$@"
}
[ -n "$known_id" ] || save id="$id" stack="$stack" branch="$branch" vaultId="$vault_id" created="$(date -u +%FT%TZ)"

case $cmd in
  vault-id) echo "$vault_id"; exit 0 ;;
  info) cat "$session_file"; exit 0 ;;
esac

# --- the DevTools port: free on this machine and not taken by another session of this repository
registry="$(git rev-parse --git-common-dir)/osbase-sessions"
mkdir -p "$registry"
port_free() { ! (exec 3<> "/dev/tcp/127.0.0.1/$1") 2> /dev/null; }
devtools_port=$(json_get devtoolsPort)
if [ -z "$devtools_port" ]; then
  range=${DEVTOOLS_PORTS:-9400-9499}
  for p in $(seq "${range%-*}" "${range#*-}"); do
    grep -qs "^$p " "$registry/devtools-ports" && continue
    port_free "$p" || continue
    devtools_port=$p && break
  done
  [ -n "$devtools_port" ] || die "no free DevTools port in $range"
  echo "$devtools_port $id $here" >> "$registry/devtools-ports"
  save devtoolsPort="$devtools_port"
fi

# the Coder CLI first (a new worktree has none yet): load_stack reads Coder account secrets through it
ensure_coder || true
load_stack "$stack" || exit 1
missing=$(missing_creds)
# the vault syncs only when the session can also register its site (Coder gives the admin access)
if [ -z "$missing" ] && ! _coder_ok; then missing="CODER_SESSION_TOKEN (not accepted by Coder)"; fi
[ -z "$missing" ] || export DEV_NO_SYNC=1

ensure_deps || exit 1
# the web app's build (webapp/dist; ./webapp is a worktree of the branch webapp, or WEBAPP_DIR, scripts/lib/deps.sh):
# a development build of the plugin serves it on "Show on website";
# `vault prepare` below also copies it into the plugin's website-dev/ for phones (dev-vault.mjs website-dev)
ensure_app || say "the website app's build failed (see $state/app-build.log); Open website needs webapp/dist"

# --- the vault: seeded from the pinned commit of the orphan branch mockups
vault_dir=$here/mockups
export DEV_VAULT_DIR=$vault_dir DEV_STATE_DIR=$here/$state/vault DEV_PORT=$devtools_port JUMP_VAULT_ID=$vault_id
export BRAT_VERSION=${BRAT_VERSION:-2.2.0}
# one download cache for all worktrees: the main checkout's
DEV_CACHE_DIR="$(dirname "$(cd "$(git rev-parse --git-common-dir)" && pwd)")/.obsidian-cache"
export DEV_CACHE_DIR
vault() { node scripts/dev-vault.mjs "$@"; }

# ref = the pinned seed, fetched if this clone lacks it
seed_ref() {
  ref=${MOCKUPS_REF:?MOCKUPS_REF is not set (scripts/devstack.conf)}
  git cat-file -e "$ref^{commit}" 2> /dev/null || git fetch -q origin mockups 2> /dev/null || true
  git cat-file -e "$ref^{commit}" 2> /dev/null || git fetch -q origin "$ref" 2> /dev/null || true
  git cat-file -e "$ref^{commit}" 2> /dev/null || die "the seed $ref is not in this repository (git fetch origin mockups)"
}

if [ "$reseed" = 1 ] && [ -d "$vault_dir" ]; then
  if [ -z "$missing" ]; then
    # A syncing vault takes the new seed through Obsidian: SupaBase Jump records each removed or moved
    # file as deleted, so the owner's other devices delete their copies. (Jump's wipe would drop those
    # records too, and a device that still holds an old file would upload it again.)
    seed_ref
    seed_dir=$(mktemp -d)
    git archive "$ref" | tar -x -C "$seed_dir"
    vault running || vault start || die "Obsidian did not start (see $DEV_STATE_DIR/obsidian.log)"
    DEV_WAIT_SECONDS=${DEV_WAIT_SECONDS:-600} vault wait-online > /dev/null || die "SupaBase Jump is not online: the seed was not applied"
    DEV_WAIT_SECONDS=${DEV_WAIT_SECONDS:-600} vault apply-seed "$seed_dir" || die "the seed could not be applied through Obsidian"
    rm -rf "$seed_dir"
    touch "$DEV_STATE_DIR/jump-restart" # the plugins' new settings load at the restart below
    say "vault reseeded from mockups@${ref:0:12}"
    save seed="$ref"
  else
    vault stop
    rm -rf "$vault_dir" "$DEV_STATE_DIR"
  fi
fi
if [ -z "$(ls -A "$vault_dir" 2> /dev/null)" ]; then
  seed_ref
  mkdir -p "$vault_dir"
  git archive "$ref" | tar -x -C "$vault_dir"
  say "vault seeded from mockups@${ref:0:12}"
  save seed="$ref"
fi

vault prepare || die "the vault could not be prepared"
if vault running && [ -f "$DEV_STATE_DIR/jump-restart" ]; then
  # SupaBase Jump got new settings (first sync of this vault id): only a restart loads them
  vault restart || die "Obsidian did not restart (see $DEV_STATE_DIR/obsidian.log)"
elif vault running; then
  vault reload-plugin > /dev/null || say "the plugin could not be reloaded in the running Obsidian"
else
  vault start || die "Obsidian did not start (see $DEV_STATE_DIR/obsidian.log)"
fi
rm -f "$DEV_STATE_DIR/jump-restart"

if [ -n "$missing" ]; then
  say "stack $stack: $missing not set: the vault runs without sync, no CMS site, no web app"
  exit 0
fi

# --- sync: a new vault id uploads the seed; then the site is registered
save syncing="$(date -u +%FT%TZ)" # from here the server may hold files of this vault id (cleanup.sh)
DEV_WAIT_SECONDS=${DEV_WAIT_SECONDS:-600} vault wait-online > /dev/null || die "SupaBase Jump did not finish its sync (node scripts/dev-vault.mjs status)"
say "vault $vault_id synced"

if [ "$apply_sql" = 1 ]; then
  [ "$yes" = 1 ] || die "--apply-sql changes the CMS of every session on stack $stack: add --yes"
  # the setup SQL updates the stack's schema in place, makes everything derived again and keeps the
  # registered sites (cms.sites), so the other sessions on the stack keep working with the new version
  setup=$(latest_sql) || die "no setup SQL in supabase/versions"
  admin_sql < "$setup" > /dev/null || die "$setup failed"
  say "stack $stack: $setup of this checkout applied"
fi
# the site is named by the vault id: no name of its own
admin_sql <<< "select cms.register_site('$vault_id') as entries" > /dev/null ||
  die "cms.register_site failed for $vault_id"
save registered="$(date -u +%FT%TZ)"
say "CMS site $vault_id registered"

# --- the web app: this session's Crumb & Co site in the website app (webapp/dist), in the stack's workspace
if [ "$site" = 0 ]; then
  :
elif [ "${DEVSTACK_PRODUCTION:-}" = 1 ]; then
  say "web app: none, stack $stack is production"
elif [ ! -f webapp/dist/index.html ]; then
  say "web app: not deployed, webapp/dist is not built (see $state/app-build.log)"
else
  tree=$(webapp_hash "$vault_id")
  if [ "$redeploy" = 0 ] && [ "$tree" = "$(json_get siteTree)" ] &&
    webapp_status "$id" 2> /dev/null | grep -q '^running'; then
    say "web app: unchanged, $(json_get siteUrl)"
  elif webapp_deploy "$id" "$vault_id" > "$state/site-deploy.log" 2>&1 && url=$(webapp_url "$id" 2>> "$state/site-deploy.log"); then
    save siteUrl="$url" siteTree="$tree"
    say "web app: $url"
  else
    say "the web app did not deploy (see $state/site-deploy.log)"
  fi
fi

say "ready: session $id on stack $stack, vault $vault_id (DevTools port $devtools_port)"
