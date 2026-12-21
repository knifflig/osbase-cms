#!/usr/bin/env bash
# Every check CI runs, locally: lint, design lint, types, unit tests, both site modes built and tested
# end to end, the shell scripts, the agent guard and the agent skills. The builds read this repository's
# own test content (CMS_SOURCE=fixture, e2e/fixtures/cms/demo.json and rtl.json), never a live CMS, so
# they need no network; only the footer's star count is read from GitHub, and offline it is left out.
# Run: scripts/checks.sh   (Playwright's Chromium: SETUP_E2E=1 scripts/setup.sh)
set -euo pipefail
cd "$(dirname "$0")/.."

step() { echo "== $*"; }
export DO_NOT_TRACK=1 IMPECCABLE_NO_UPDATE_CHECK=1

step "no tracked file is one .gitignore excludes (.DS_Store, .env*, build output, ...)"
tracked=$(git ls-files -ci --exclude-standard)
[ -z "$tracked" ] || { echo "tracked but ignored, remove with git rm --cached:"; echo "$tracked"; exit 1; }

export CMS_SOURCE=fixture
# images of fixture builds point at a media function nobody reaches; the e2e tests stand in for it
export NEXT_PUBLIC_CMS_MEDIA_URL=https://media.invalid/functions/v1/cms-media
step lint && npm run -s lint
step format && npm run -s format:check
step "design lint (Impeccable)" && npm run -s lint:design
step types && npm run -s typecheck
step "unit tests" && npm test --silent
for mode in static server; do
  step "build ($mode, the test content)" && SITE_MODE=$mode npm run -s build > /dev/null
  step "end-to-end ($mode)" && SITE_MODE=$mode npm run -s test:e2e
done
step "build and language tests (static, a right-to-left language without a home page)"
CMS_FIXTURE=e2e/fixtures/cms/rtl.json npm run -s build > /dev/null
CMS_FIXTURE=e2e/fixtures/cms/rtl.json npx playwright test e2e/i18n.spec.ts e2e/content.spec.ts e2e/a11y.spec.ts
step "build and privacy tests (static, analytics that needs consent)"
analytics=(NEXT_PUBLIC_ANALYTICS_PROVIDER=umami NEXT_PUBLIC_ANALYTICS_SITE_ID=e2e
  NEXT_PUBLIC_ANALYTICS_SCRIPT_URL=https://analytics.invalid/script.js)
env "${analytics[@]}" npm run -s build > /dev/null
env "${analytics[@]}" E2E_ANALYTICS=1 npx playwright test e2e/privacy.spec.ts
step "build (server, Supabase configured but unreachable)"
SITE_MODE=server NEXT_PUBLIC_SUPABASE_URL=https://supabase.invalid \
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=unused npm run -s build > /dev/null

step "shell scripts"
if command -v shellcheck > /dev/null; then
  shellcheck scripts/*.sh scripts/coder scripts/tests/*.sh
else
  echo "shellcheck not installed: skipped (CI runs it)"
fi
bash scripts/tests/test-setup.sh
bash scripts/tests/test-devstack.sh
step "agent guard" && bash scripts/tests/test-guard.sh | grep -v '^ok'
step "agent skills" && scripts/skills.sh check
echo "all checks passed"
