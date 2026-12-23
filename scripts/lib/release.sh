# shellcheck shell=bash
# The release files as .github/workflows/release.yml makes them, for scripts/release-check.sh:
#   release_files VERSION DIR   the website zip and its .sha256 (scripts/website-zip.mjs), then main.js
#                               built with the zip's hash (WEBSITE_SHA256), copied with manifest.json and
#                               styles.css (when there is one) into DIR. Sets RELEASE_HASH. Afterwards,
#                               also when a step fails or the script is interrupted, main.js is this
#                               checkout's development build again (restore_dev_build, set as the EXIT
#                               trap while the release build is in the checkout).
# Expects the checkout's root as the working directory and a `say` function.

restore_dev_build() {
  npm run build > .setup-state/build.log 2>&1 || say "the development build failed (see .setup-state/build.log)"
}

release_files() {
  local version=$1 dir=$2 failed=0
  mkdir -p .setup-state "$dir"
  RELEASE_HASH=$(node scripts/website-zip.mjs --version "$version" --out "$dir") || { say "the website zip could not be made"; return 1; }
  trap restore_dev_build EXIT
  if ! WEBSITE_SHA256=$RELEASE_HASH npm run build > .setup-state/build.log 2>&1; then
    say "the release build failed"; failed=1
  elif ! grep -q "$RELEASE_HASH" main.js; then
    say "main.js does not carry the website's hash"; failed=1
  else
    cp main.js manifest.json "$dir/" || failed=1
    [ ! -f styles.css ] || cp styles.css "$dir/" || failed=1
  fi
  restore_dev_build
  trap - EXIT
  return "$failed"
}
