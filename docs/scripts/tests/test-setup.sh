#!/usr/bin/env bash
# Tests scripts/setup.sh and `scripts/devstack.sh env` offline: a copy of the scripts in a temporary
# folder, with stand-ins for npm and coder (the coder stand-in runs "remote" commands locally, with a
# fake workspace environment). Run: bash scripts/tests/test-setup.sh
# check() evaluates its single-quoted conditions later, and they read variables set here:
# shellcheck disable=SC2016,SC2034
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
failed=0
check() { if eval "$2"; then echo "ok - $1"; else echo "not ok - $1"; failed=1; fi; }

mkdir -p "$work/repo/scripts" "$work/bin"
cp "$root/scripts/setup.sh" "$root/scripts/coder" "$root/scripts/devstack.sh" "$work/repo/scripts/"
cp "$root/package.json" "$root/package-lock.json" "$work/repo/"
log="$work/calls.log"

cat > "$work/bin/npm" << EOF
#!/usr/bin/env bash
echo "npm \$*" >> "$log"
case "\$*" in
  ci*) mkdir -p node_modules ;;
  *check:connection*) echo "Supabase reachable at stub.test, key accepted (Auth v0)" ;;
esac
EOF
cat > "$work/bin/coder" << EOF
#!/usr/bin/env bash
echo "coder \$*" >> "$log"
case "\$1" in
  version) echo "Coder v2.40.1+stub" ;;
  whoami) [ -f "$work/signed-in" ] ;;
  ssh)
    [ "\$CODER_CONFIG_DIR" = "$work/repo/.setup-state/coder" ] || { echo "wrong config dir" >&2; exit 9; }
    NEXT_PUBLIC_SUPABASE_URL=https://api.stub.test NEXT_PUBLIC_SUPABASE_ANON_KEY=secret-key-123 bash -s ;;
esac
EOF
# the CMS of the stub workspace has one site
cat > "$work/bin/curl" << EOF
#!/usr/bin/env bash
echo "curl \$*" >> "$log"
case "\$*" in
  *api.stub.test/rest/v1/cms_site*) echo '[{"site":"stub"},{"site":"stub"}]' ;;
  *) exit 7 ;;
esac
EOF
chmod +x "$work/bin/npm" "$work/bin/coder" "$work/bin/curl"
export PATH="$work/bin:$PATH"
unset NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY FLAGS_SECRET CODER_SESSION_TOKEN CMS_SITE
cd "$work/repo"

out=$(bash scripts/setup.sh 2>&1)
check "first run installs the dependencies" 'grep -q "^npm ci" "$log"'
check "it uses the matching coder on PATH" '[ "$(cat .setup-state/coder-bin)" = "$work/bin/coder" ]'
check ".env.local is private" '[ "$(stat -c %a .env.local 2> /dev/null || stat -f %Lp .env.local)" = 600 ]' # GNU first: GNU stat accepts -f too
check "it creates a FLAGS_SECRET" 'grep -qE "^FLAGS_SECRET=.{43}$" .env.local'
check "without a Coder login it says how to sign in" 'grep -q "scripts/coder login" <<< "$out"'
check "and reports the connection" 'grep -q "ready" <<< "$out"'
secret=$(grep '^FLAGS_SECRET=' .env.local)

: > "$log"
touch "$work/signed-in"
out=$(bash scripts/setup.sh 2>&1)
check "a second run does not reinstall" '! grep -q "^npm ci" "$log"'
check "it keeps the FLAGS_SECRET" 'grep -qx "$secret" .env.local'
check "signed in, it reads the workspace's URL" 'grep -qx "NEXT_PUBLIC_SUPABASE_URL=https://api.stub.test" .env.local'
check "and the CMS site the key sees" 'grep -qx "CMS_SITE=stub" .env.local'
check "and its key under the publishable name" 'grep -qx "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=secret-key-123" .env.local'
check "the key is never printed" '! grep -q "secret-key-123" <<< "$out"'
check "the workspace is osbase-cms-dev by default" 'grep -q "^coder ssh osbase-cms-dev" "$log"'

: > "$log"
bash scripts/setup.sh > /dev/null 2>&1
check "with the values in place it does not ask the workspace again" '! grep -q "^coder ssh" "$log"'

CLAUDE_ENV_FILE="$work/claude-env" bash scripts/setup.sh > /dev/null 2>&1
check "in Claude Code it puts node_modules/.bin on the agent's PATH" 'grep -q "node_modules/.bin:\$PATH" "$work/claude-env"'

if [ "$failed" != 0 ]; then echo "setup tests FAILED"; exit 1; fi
echo "setup tests passed"
