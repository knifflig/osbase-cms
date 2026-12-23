#!/usr/bin/env bash
# Tests scripts/lib/env.sh offline: the stack picks the variable names, and each value comes from the
# environment first, then from a Coder account secret (a stub Coder CLI that plays the workspace), then
# from .env.local. No value is ever printed by the loader.
# Run: scripts/tests/test-env.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

mkdir -p "$tmp/repo/scripts/lib"
cp "$root/scripts/lib/env.sh" "$tmp/repo/scripts/lib/"
cat > "$tmp/repo/scripts/devstack.conf" << 'EOF'
DEVSTACK=one
stack_one_WORKSPACE=ws-one
stack_one_URL_VAR=ONE_URL
stack_one_KEY_VAR=ONE_KEY
stack_one_EMAIL_VAR=ONE_EMAIL
stack_one_PASSWORD_VAR=ONE_PASSWORD
stack_one_CODER_TOKEN_VAR=ONE_CODER
stack_two_WORKSPACE=ws-two
stack_two_URL_VAR=
stack_two_KEY_VAR=
stack_two_EMAIL_VAR=TWO_EMAIL
stack_two_PASSWORD_VAR=TWO_PASSWORD
stack_two_CODER_TOKEN_VAR=TWO_CODER
stack_two_PRODUCTION=1
EOF
# the stub Coder CLI: `whoami` works with a token; `ssh WS -- bash -s -- NAMES` runs the script in a
# "workspace" whose environment is the file $tmp/ws-<WS>.env
cat > "$tmp/repo/scripts/coder" << EOF
#!/usr/bin/env bash
case "\$1" in
  whoami) [ -n "\${CODER_SESSION_TOKEN:-}" ] ;;
  ssh) ws=\$2; shift 6; env -i PATH="\$PATH" bash -c 'set -a; . "$tmp/ws-'"\$ws"'.env"; set +a; exec bash -s -- "\$@"' _ "\$@" ;;
esac
EOF
chmod +x "$tmp/repo/scripts/coder"
printf 'ONE_PASSWORD=from-secret\nTWO_EMAIL=two@secret\nNEXT_PUBLIC_SUPABASE_URL=https://two.example\nNEXT_PUBLIC_SUPABASE_ANON_KEY=two-anon\n' > "$tmp/ws-ws-one.env"
cp "$tmp/ws-ws-one.env" "$tmp/ws-ws-two.env"

# shellcheck disable=SC2016 # the single-quoted script expands in the child shell
probe() { # stack, then env assignments; prints the resolved names
  local stack=$1; shift
  (cd "$tmp/repo" && env -i PATH="$PATH" HOME="$tmp" "$@" bash -c '
    . scripts/lib/env.sh
    load_stack '"$stack"' || exit $?
    echo "ws=$DEVSTACK_WORKSPACE url=${SUPABASE_URL:-} key=${SUPABASE_ANON_KEY:-} email=${SUPABASE_EMAIL:-} pw=${SUPABASE_PASSWORD:-} missing=[$(missing_creds)]"')
}

# stack one, no token: environment, then .env.local
printf 'ONE_EMAIL=local@example\nONE_URL=https://local.example\n' > "$tmp/repo/.env.local"
out=$(probe one ONE_URL=https://env.example ONE_KEY=k1)
[ "$out" = "ws=ws-one url=https://env.example key=k1 email=local@example pw= missing=[SUPABASE_PASSWORD CODER_SESSION_TOKEN]" ] || fail "env beats .env.local: $out"

# with a token the Coder secret fills the password, before .env.local
printf 'ONE_PASSWORD=from-local\n' >> "$tmp/repo/.env.local"
out=$(probe one ONE_URL=https://env.example ONE_KEY=k1 ONE_CODER=tok)
case "$out" in *"pw=from-secret"*) ;; *) fail "Coder secret beats .env.local: $out" ;; esac
case "$out" in *"missing=[]"*) ;; *) fail "nothing missing with a token: $out" ;; esac

# the environment still beats the Coder secret
out=$(probe one ONE_URL=u ONE_KEY=k ONE_CODER=tok ONE_PASSWORD=from-env)
case "$out" in *"pw=from-env"*) ;; *) fail "environment beats Coder secret: $out" ;; esac

# a production stack says so on stderr every time it is loaded; others don't
notice() { (cd "$tmp/repo" && env -i PATH="$PATH" HOME="$tmp" bash -c '. scripts/lib/env.sh; load_stack '"$1"' 2>&1 >/dev/null' | grep -c 'is PRODUCTION' || true); }
[ "$(notice two)" = 1 ] || fail "a production stack prints its notice"
[ "$(notice one)" = 0 ] || fail "a stack that is not production prints no notice"
# and the scripts can ask (session.sh gives a production stack no web app)
# shellcheck disable=SC2016 # the single-quoted script expands in the child shell
flag() { (cd "$tmp/repo" && env -i PATH="$PATH" HOME="$tmp" bash -c '. scripts/lib/env.sh; load_stack '"$1"' 2> /dev/null; echo "[$DEVSTACK_PRODUCTION]"'); }
[ "$(flag two)" = "[1]" ] || fail "a production stack sets DEVSTACK_PRODUCTION=1"
[ "$(flag one)" = "[]" ] || fail "another stack leaves DEVSTACK_PRODUCTION empty"

# the token itself may come from .env.local
printf 'ONE_CODER=tok\n' >> "$tmp/repo/.env.local"
out=$(probe one ONE_URL=u ONE_KEY=k)
case "$out" in *"pw=from-secret"*) ;; *) fail "token from .env.local: $out" ;; esac

# stack two: other names; empty URL/KEY names fall back to the workspace's own Supabase
out=$(probe two TWO_CODER=tok TWO_PASSWORD=p2 ONE_PASSWORD=wrong)
[ "$out" = "ws=ws-two url=https://two.example key=two-anon email=two@secret pw=p2 missing=[]" ] || fail "stack two: $out"

# DEVSTACK picks the stack when no name is given
out=$(probe "" DEVSTACK=two TWO_CODER=tok)
case "$out" in "ws=ws-two "*) ;; *) fail "DEVSTACK selects: $out" ;; esac

# an unknown stack is refused
set +e
out=$(probe nope 2>&1); code=$?
set -e
[ "$code" = 2 ] || fail "unknown stack exit $code: $out"

# admin_sql sends large SQL (the setup SQL is over 128 KB, more than one command-line argument may hold)
mkdir -p "$tmp/bin"
cat > "$tmp/bin/curl" << EOF
#!/usr/bin/env bash
for a in "\$@"; do [ \${#a} -lt 100000 ] || { echo "argument too long" >&2; exit 1; }; done
wc -c > "$tmp/sql-bytes"
echo '[]'
EOF
chmod +x "$tmp/bin/curl"
head -c 200000 /dev/zero | tr '\0' x > "$tmp/big.sql"
echo SUPABASE_SERVICE_ROLE_KEY=svc >> "$tmp/ws-ws-one.env"
# shellcheck disable=SC2016 # the single-quoted script expands in the child shell
(cd "$tmp/repo" && env -i PATH="$tmp/bin:$PATH" HOME="$tmp" ONE_URL=u ONE_KEY=k ONE_CODER=tok bash -c '
  . scripts/lib/env.sh && load_stack one && admin_sql < "$1" > /dev/null' _ "$tmp/big.sql") || fail "admin_sql with a large file"
[ "$(cat "$tmp/sql-bytes")" -gt 200000 ] || fail "the whole SQL went through stdin"

echo "env tests passed"
