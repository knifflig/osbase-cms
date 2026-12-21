# shellcheck shell=bash
# Shared by scripts/setup.sh and scripts/session.sh: the dependencies and the build of one checkout
# (a worktree has its own node_modules and its own build). Idempotent: npm ci only when
# package-lock.json changed; the plugin is built every time (a few seconds), so the vault always gets
# this checkout's source.
#   ensure_deps          npm ci (when needed) and `npm run build` of the plugin
#   ensure_app           npm ci (when needed) and `npm run build` of the website app (app/ → app/dist)
#   ensure_docs          docs/scripts/setup.sh: the website's dependencies and the pinned Coder CLI
# Both expect the checkout's root as the working directory and a `say` function.

ensure_deps() {
  local state=.setup-state lock
  mkdir -p "$state"
  lock=$(cksum < package-lock.json)
  if [ ! -d node_modules ] || [ "$(cat "$state/npm.lock" 2> /dev/null)" != "$lock" ]; then
    say "installing dependencies"
    npm ci --no-audit --no-fund > "$state/npm.log" 2>&1 || { tail -20 "$state/npm.log"; return 1; }
    echo "$lock" > "$state/npm.lock"
  fi
  npm run build > "$state/build.log" 2>&1 || { tail -20 "$state/build.log"; return 1; }
}

ensure_app() {
  local state=.setup-state lock
  [ -f app/package.json ] || return 0
  mkdir -p "$state"
  lock=$(cksum < app/package-lock.json)
  if [ ! -d app/node_modules ] || [ "$(cat "$state/app-npm.lock" 2> /dev/null)" != "$lock" ]; then
    say "installing the website app's dependencies"
    (cd app && npm ci --no-audit --no-fund) > "$state/app-npm.log" 2>&1 || { tail -20 "$state/app-npm.log"; return 1; }
    echo "$lock" > "$state/app-npm.lock"
  fi
  (cd app && npm run build) > "$state/app-build.log" 2>&1 || { tail -20 "$state/app-build.log"; return 1; }
}

ensure_docs() {
  [ -f docs/scripts/setup.sh ] || return 0
  bash docs/scripts/setup.sh > .setup-state/docs-setup.log 2>&1 || { tail -5 .setup-state/docs-setup.log; return 1; }
}
