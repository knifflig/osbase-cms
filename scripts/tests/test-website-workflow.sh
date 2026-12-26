#!/usr/bin/env bash
# Tests .github/workflows/pages.yml, the osBase CMS website workflow, which has its own version and may
# be copied into any repository: its head, WORKFLOW_VERSION and run-name state the same version, its
# history has an entry for it, it names no repository but the web app's source OSBASE_REPOSITORY, and it
# names the site only by the repository variable OSBASE_CMS_VAULT_ID (config.json's vaultId), never by
# the variable of workflow 1.0.0 or a key of its own.
# Run: scripts/tests/test-website-workflow.sh [FILE]
set -euo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
wf="${1:-$root/.github/workflows/pages.yml}"
fail() { echo "FAIL: $*" >&2; exit 1; }

head=$(sed -nE 's/^# osBase CMS website workflow ([0-9]+\.[0-9]+\.[0-9]+)$/\1/p' "$wf" | head -1)
[[ -n $head ]] || fail "no '# osBase CMS website workflow x.y.z' line in the head"
env=$(sed -nE 's/^ +WORKFLOW_VERSION: ([^ ]+)$/\1/p' "$wf" | head -1)
[[ $env == "$head" ]] || fail "WORKFLOW_VERSION is '$env', the head says $head"
grep -qE "^run-name: .*\(workflow ${head//./\\.}\)$" "$wf" || fail "run-name does not end in (workflow $head)"
grep -qE "^#   ${head//./\\.} - [0-9]{4}-[0-9]{2}-[0-9]{2}: " "$wf" || fail "no history entry '#   $head - YYYY-MM-DD: ...'"
! grep -q 'github\.repository' "$wf" || fail "uses github.repository: it must work in any repository"
other=$(grep -n 'knifflig' "$wf" | grep -v 'OSBASE_REPOSITORY' || true)
[[ -z $other ]] || fail "names knifflig outside OSBASE_REPOSITORY: $other"
! grep -qiE 'OSBASE_CMS_[S]ITE|site.?key' "$wf" || fail "names the variable of workflow 1.0.0 or a key of the site: the site is the vault id (OSBASE_CMS_VAULT_ID)"
for v in OSBASE_SUPABASE_URL OSBASE_SUPABASE_KEY OSBASE_CMS_VAULT_ID; do
  [[ $(grep -c "vars\.$v == ''" "$wf") == 1 && $(grep -c "vars\.$v != ''" "$wf") == 1 ]] ||
    fail "the jobs not-configured and build do not both check the repository variable $v"
done
grep -qF 'vaultId: env.CMS_VAULT_ID' "$wf" || fail "config.json does not get vaultId from OSBASE_CMS_VAULT_ID"
! grep -E '^ +jq ' "$wf" | grep -qE '[{ ,]site: ' || fail "config.json has a site field: the web app reads vaultId"
echo "ok: website workflow $head"
