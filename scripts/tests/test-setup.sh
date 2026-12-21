#!/usr/bin/env bash
# Tests scripts/setup.sh offline: npm, curl (the stack's admin API), the Coder CLI, the website's setup
# and scripts/session.sh are stand-ins that record how they were called.
# Run: scripts/tests/test-setup.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

repo=$tmp/repo
mkdir -p "$repo/scripts/lib" "$repo/docs/scripts" "$repo/supabase/fixtures" "$repo/supabase/versions" "$tmp/bin"
cp "$root/scripts/setup.sh" "$repo/scripts/"
cp "$root/scripts/lib/env.sh" "$root/scripts/lib/deps.sh" "$repo/scripts/lib/"
echo '{}' > "$repo/package-lock.json"
echo '-- jump' > "$repo/supabase/fixtures/jump-setup.sql"
echo '-- old v1' > "$repo/supabase/versions/cms.v1.sql"
echo '-- cms' > "$repo/supabase/versions/cms.v10.sql"
echo '-- old v9' > "$repo/supabase/versions/cms.v9.sql"
cat > "$repo/scripts/devstack.conf" << 'EOF'
DEVSTACK=dev
stack_dev_WORKSPACE=ws-dev
stack_dev_URL_VAR=T_URL
stack_dev_KEY_VAR=T_KEY
stack_dev_EMAIL_VAR=T_EMAIL
stack_dev_PASSWORD_VAR=T_PASSWORD
stack_dev_CODER_TOKEN_VAR=T_CODER
stack_two_WORKSPACE=ws-two
stack_two_URL_VAR=T_URL
stack_two_KEY_VAR=T_KEY
stack_two_EMAIL_VAR=T_EMAIL
stack_two_PASSWORD_VAR=T_PASSWORD
stack_two_CODER_TOKEN_VAR=T_CODER
EOF
calls=$tmp/calls

cat > "$tmp/bin/npm" << EOF
#!/usr/bin/env bash
echo "npm \$*" >> "$calls"
[ "\$1" != ci ] || mkdir -p node_modules
EOF
# the stack's database: empty until the setup SQL ran (marker files), the user exists after the first run
cat > "$tmp/bin/curl" << EOF
#!/usr/bin/env bash
data=""; prev=""
for a in "\$@"; do [ "\$prev" = --data-binary ] && data=\$a; prev=\$a; done
[ "\$data" != @- ] || data=\$(cat)
echo "curl \$data" >> "$calls"
case \$data in
  *"to_regclass('public.vault_files')"*) [ -f "$tmp/jump" ] && echo '[{"ok":true}]' || echo '[{"ok":false}]' ;;
  *"to_regclass('cms.sites')"*) [ -f "$tmp/cms" ] && echo '[{"ok":true}]' || echo '[{"ok":false}]' ;;
  *"-- jump"*) touch "$tmp/jump"; echo '[]' ;;
  *"-- cms"*) touch "$tmp/cms"; echo '[]' ;;
  *email_confirm*) if [ -f "$tmp/user" ]; then printf '{}\n422'; else touch "$tmp/user"; printf '{}\n200'; fi ;;
esac
EOF
cat > "$repo/docs/scripts/coder" << EOF
#!/usr/bin/env bash
case \$1 in
  whoami) [ -n "\${CODER_SESSION_TOKEN:-}" ] ;;
  ssh) cat > /dev/null; printf 'service-s3cret' ;;
esac
EOF
cat > "$repo/docs/scripts/setup.sh" << EOF
#!/usr/bin/env bash
echo "docs-setup url=\${NEXT_PUBLIC_SUPABASE_URL:-} site=\${CMS_SITE:-}" >> "$calls"
EOF
cat > "$repo/scripts/session.sh" << EOF
#!/usr/bin/env bash
echo "session \$*" >> "$calls"
[ "\${1:-}" != site-key ] || echo crumb-feature-1a2b
EOF
# Obsidian's libraries are not this test's business: pretend Xvfb is there
printf '#!/bin/sh\n' > "$tmp/bin/Xvfb"
chmod +x "$tmp/bin/"* "$repo/docs/scripts/"* "$repo/scripts/session.sh"

run() { (cd "$repo" && env -i PATH="$tmp/bin:$PATH" HOME="$tmp" "$@" bash scripts/setup.sh "${args[@]}" 2>&1); }
fail() { echo "FAIL: $1"; echo "--- output"; echo "$out"; echo "--- calls"; cat "$calls"; exit 1; }
args=()
creds=(T_URL=https://db.example T_KEY=anon-k T_EMAIL=me@example T_PASSWORD=pw-s3cret)

: > "$calls"
out=$(run "${creds[@]}")
grep -q "npm ci" "$calls" || fail "first run installs dependencies"
grep -q "npm run build" "$calls" || fail "first run builds"
grep -q "docs-setup url=https://db.example site=crumb-feature-1a2b" "$calls" || fail "the website's setup gets the stack and the session's site"
grep -q "^curl" "$calls" && fail "without a Coder token nothing reaches the stack"
grep -q "^session up$" "$calls" || fail "it ends with session.sh up"
echo "$out" | grep -q "CODER_SESSION_TOKEN not set" || fail "it names the missing token"

: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok)
grep -q "npm ci" "$calls" && fail "second run must not reinstall"
grep -qF 'curl {"query":"-- jump' "$calls" || fail "an empty stack gets SupaBase Jump's tables"
grep -qF 'curl {"query":"-- cms' "$calls" || fail "and the CMS"
grep -q 'curl {"query":"-- old' "$calls" && fail "it applies the highest version (v10), not an older one"
grep -q "email_confirm" "$calls" || fail "and the Supabase user"
echo "$out" | grep -q "created the Supabase user" || fail "it says that it created the user"
echo "$out" | grep -qE "s3cret|anon-k" && fail "no secret is printed"

: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok)
grep -qE 'curl \{"query":"-- (jump|cms)' "$calls" && fail "a set-up stack is not set up again"
echo "$out" | grep -q "created the Supabase user" && fail "an existing user is not created again"

: > "$calls"
args=(--stack two --no-site)
out=$(run "${creds[@]}")
grep -q "^session up --stack two --no-site$" "$calls" || fail "options reach session.sh"
grep -q "^session site-key --stack two --no-site$" "$calls" || fail "the site key comes from the chosen stack's session"
args=()

echo '{"changed": true}' > "$repo/package-lock.json"
: > "$calls"
out=$(run "${creds[@]}")
grep -q "npm ci" "$calls" || fail "a changed lockfile reinstalls"

: > "$calls"
out=$(run SETUP_SKIP_VAULT=1)
grep -qE "^(session|docs-setup|curl)" "$calls" && fail "SETUP_SKIP_VAULT=1 must not touch the vault or the stack"

echo "setup script tests passed"
