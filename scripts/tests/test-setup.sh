#!/usr/bin/env bash
# Tests scripts/setup.sh offline: npm, curl (the stack's admin API and the Coder CLI's release download),
# the Coder CLI and scripts/session.sh are stand-ins that record how they were called.
# Run: scripts/tests/test-setup.sh
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

repo=$tmp/repo
mkdir -p "$repo/scripts/lib" "$repo/supabase/fixtures" "$repo/supabase/versions" "$tmp/bin"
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
# the Coder CLI's release: an archive with a stand-in binary of the pinned version, and its checksums
coder_version=$(grep -oE '^CODER_VERSION=.*:-[0-9.]+' "$root/scripts/lib/deps.sh" | grep -oE '[0-9.]+$')
[ -n "$coder_version" ] || { echo "FAIL: no CODER_VERSION in scripts/lib/deps.sh"; exit 1; }
mkdir -p "$tmp/release"
printf '#!/bin/sh\necho "Coder v%s+abc"\n' "$coder_version" > "$tmp/release/coder"
chmod +x "$tmp/release/coder"
tar -czf "$tmp/coder-release.tar.gz" -C "$tmp/release" ./coder
# the stack's database: empty until the setup SQL ran (marker files), the user exists after the first run;
# `curl -o FILE URL` is the Coder CLI's download ($tmp/bad-sum: a wrong checksum)
cat > "$tmp/bin/curl" << EOF
#!/usr/bin/env bash
out=""; prev=""
for a in "\$@"; do [ "\$prev" = -o ] && out=\$a; prev=\$a; done
if [ -n "\$out" ] && [ "\$out" != /dev/stdout ]; then
  url=\${*: -1}
  echo "download \${url##*/}" >> "$calls"
  case \$url in
    *checksums.txt) sum=\$(sha256sum "$tmp/served" | cut -d' ' -f1)
      [ ! -f "$tmp/bad-sum" ] || sum=0000
      echo "\$sum  \$(cat "$tmp/asset")" > "\$out" ;;
    *) echo "\${url##*/}" > "$tmp/asset"
      if [ -f "$tmp/bad-archive" ]; then echo "not an archive" > "\$out"; else cp "$tmp/coder-release.tar.gz" "\$out"; fi
      cp "\$out" "$tmp/served" ;;
  esac
  exit 0
fi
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
cat > "$repo/scripts/coder" << EOF
#!/usr/bin/env bash
case \$1 in
  whoami) [ -n "\${CODER_SESSION_TOKEN:-}" ] ;;
  ssh) cat > /dev/null; printf 'service-s3cret' ;;
esac
EOF
# a Coder CLI on PATH that does not match the server: setup downloads the pinned one
printf '#!/bin/sh\necho "Coder v1.0.0+old"\n' > "$tmp/bin/coder"
cat > "$repo/scripts/session.sh" << EOF
#!/usr/bin/env bash
echo "session \$*" >> "$calls"
[ "\${1:-}" != site-key ] || echo crumb-feature-1a2b
EOF
# Obsidian's libraries are not this test's business: pretend Xvfb is there
printf '#!/bin/sh\n' > "$tmp/bin/Xvfb"
chmod +x "$tmp/bin/"* "$repo/scripts/coder" "$repo/scripts/session.sh"

run() { (cd "$repo" && env -i PATH="$tmp/bin:$PATH" HOME="$tmp" "$@" bash scripts/setup.sh "${args[@]}" 2>&1); }
fail() { echo "FAIL: $1"; echo "--- output"; echo "$out"; echo "--- calls"; cat "$calls"; exit 1; }
args=()
creds=(T_URL=https://db.example T_KEY=anon-k T_EMAIL=me@example T_PASSWORD=pw-s3cret)

: > "$calls"
out=$(run "${creds[@]}")
grep -q "npm ci" "$calls" || fail "first run installs dependencies"
grep -q "npm run build:dev" "$calls" || fail "first run makes the development build (the website from pkg/website/dist)"
grep -q "download coder_${coder_version}_linux_" "$calls" || fail "a Coder CLI on PATH of another version is not used: the pinned one is downloaded"
grep -q "download coder_${coder_version}_checksums.txt" "$calls" || fail "with the release's checksums"
[ "$(cat "$repo/.setup-state/coder-bin")" = "$repo/.setup-state/bin/coder" ] || fail "the downloaded Coder CLI is the one scripts/coder runs"
"$repo/.setup-state/bin/coder" version | grep -q "v$coder_version" || fail "the downloaded binary is installed"
grep -q "^curl" "$calls" && fail "without a Coder token nothing reaches the stack"
grep -q "^session up$" "$calls" || fail "it ends with session.sh up"
echo "$out" | grep -q "CODER_SESSION_TOKEN not set" || fail "it names the missing token"

: > "$calls"
out=$(run "${creds[@]}" T_CODER=tok)
grep -q "npm ci" "$calls" && fail "second run must not reinstall"
grep -q "^download" "$calls" && fail "a second run keeps the Coder CLI it installed"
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
args=()

echo '{"changed": true}' > "$repo/package-lock.json"
: > "$calls"
out=$(run "${creds[@]}")
grep -q "npm ci" "$calls" || fail "a changed lockfile reinstalls"

: > "$calls"
out=$(run SETUP_SKIP_VAULT=1)
grep -qE "^(session|download|curl)" "$calls" && fail "SETUP_SKIP_VAULT=1 must not touch the vault or the stack"

# a download that does not unpack (its checksum matches) is not installed and not recorded
rm -rf "$repo/.setup-state/bin" "$repo/.setup-state/coder-bin"
touch "$tmp/bad-archive"
: > "$calls"
out=$(run "${creds[@]}")
echo "$out" | grep -q "could not unpack" || fail "a broken archive is reported"
[ ! -e "$repo/.setup-state/bin/coder" ] && [ ! -s "$repo/.setup-state/coder-bin" ] || fail "a broken archive installs and records no Coder CLI"
grep -q "^session up$" "$calls" || fail "setup goes on without the Coder CLI"
rm "$tmp/bad-archive"

# a download whose checksum does not match is not installed
rm -rf "$repo/.setup-state/bin" "$repo/.setup-state/coder-bin"
touch "$tmp/bad-sum"
: > "$calls"
out=$(run "${creds[@]}")
echo "$out" | grep -q "checksum mismatch" || fail "a wrong checksum is reported"
[ ! -e "$repo/.setup-state/bin/coder" ] || fail "a download with a wrong checksum is not installed"
grep -q "^session up$" "$calls" || fail "setup goes on without the Coder CLI"
rm "$tmp/bad-sum"

# a Coder CLI on PATH that matches the server is used as it is
printf '#!/bin/sh\necho "Coder v%s+path"\n' "$coder_version" > "$tmp/bin/coder"
rm -f "$repo/.setup-state/coder-bin"
: > "$calls"
out=$(run "${creds[@]}")
[ "$(cat "$repo/.setup-state/coder-bin")" = "$tmp/bin/coder" ] || fail "a matching Coder CLI on PATH is used"
grep -q "^download" "$calls" && fail "and nothing is downloaded"

# scripts/coder: a new worktree (no .setup-state yet) uses the main checkout's Coder CLI, and so does
# ensure_coder there (no download); a token in quotes in .env or .env.local is unquoted
main=$tmp/main wt=$tmp/wt
mkdir -p "$main/scripts/lib" "$main/.setup-state" "$tmp/plain"
cp "$root/scripts/coder" "$main/scripts/" && cp "$root/scripts/lib/deps.sh" "$main/scripts/lib/"
cat > "$tmp/fake-coder" << EOF
#!/bin/sh
case \$1 in
  version) echo "Coder v$coder_version+fake" ;;
  *) echo "args=\$* token=\$([ "\$CODER_SESSION_TOKEN" = tok-q ] && echo ok || echo bad)" ;;
esac
EOF
printf '#!/bin/sh\necho download >> "%s"\nexit 1\n' "$calls" > "$tmp/plain/curl"
chmod +x "$tmp/fake-coder" "$tmp/plain/curl"
printf '%s' "$tmp/fake-coder" > "$main/.setup-state/coder-bin"
printf '.setup-state\n' > "$main/.gitignore"
git -C "$main" init -q -b main
git -C "$main" add -A && git -C "$main" -c user.email=t@t -c user.name=t commit -q -m base
git -C "$main" worktree add -q -b wt "$wt"
plain=$tmp/plain:/usr/bin:/bin # no Coder CLI on it
out=$(cd "$wt" && env -i PATH="$plain" HOME="$tmp" scripts/coder whoami 2>&1) || fail "scripts/coder in a new worktree"
[ "$out" = "args=whoami token=bad" ] || fail "scripts/coder in a new worktree runs the main checkout's Coder CLI"
: > "$calls"
out=$(cd "$wt" && env -i PATH="$plain" HOME="$tmp" bash -c 'say() { echo "$*"; }; . scripts/lib/deps.sh; ensure_coder' 2>&1) ||
  fail "ensure_coder in a new worktree"
[ "$(cat "$wt/.setup-state/coder-bin")" = "$tmp/fake-coder" ] && [ ! -s "$calls" ] || fail "ensure_coder in a new worktree takes the main checkout's Coder CLI, without a download"
echo 'CODER_SESSION_TOKEN="tok-q"' > "$main/.env"
out=$(cd "$main" && env -i PATH="$plain" HOME="$tmp" scripts/coder whoami 2>&1)
[ "$out" = "args=whoami token=ok" ] || fail "a token in double quotes in .env is unquoted"
rm "$main/.env" && echo "CODER_SESSION_TOKEN='tok-q'" > "$main/.env.local"
out=$(cd "$main" && env -i PATH="$plain" HOME="$tmp" scripts/coder whoami 2>&1)
[ "$out" = "args=whoami token=ok" ] || fail "a token in single quotes in .env.local is unquoted"

echo "setup script tests passed"
