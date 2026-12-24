# shellcheck shell=bash
# Shared by scripts/setup.sh and scripts/session.sh: the dependencies and the build of one checkout
# (a worktree has its own node_modules and its own build). Idempotent: npm ci only when
# package-lock.json changed; the plugin is built every time (a few seconds), so the vault always gets
# this checkout's source.
#   ensure_deps          npm ci (when needed) and the development build of the plugin (`npm run build:dev`:
#                        the website from webapp/dist, the commit in the settings; esbuild.config.mjs)
#   ensure_webapp        the checkout's ./webapp (gitignored): the web app's source, the orphan branch webapp.
#                        WEBAPP_DIR set: a link to that checkout of the web app (e.g. a worktree of a local
#                        branch); else a detached worktree of origin's branch WEBAPP_BRANCH (default webapp,
#                        fetched), or of the local branch of that name while origin has none. An existing
#                        ./webapp is kept as it is (it may hold changes); remove it to take a new one.
#   ensure_app           ensure_webapp, then npm ci (when needed) and `npm run build` of the web app (webapp/ → webapp/dist)
#   ensure_coder         the Coder CLI for the stacks (scripts/coder runs it): the one on PATH if it matches
#                        CODER_VERSION (the server's), else a pinned, checksum-verified download into
#                        .setup-state/bin; the choice is kept in .setup-state/coder-bin
# All expect the checkout's root as the working directory and a `say` function.

ensure_deps() {
  local state=.setup-state lock
  mkdir -p "$state"
  lock=$(cksum < package-lock.json)
  if [ ! -d node_modules ] || [ "$(cat "$state/npm.lock" 2> /dev/null)" != "$lock" ]; then
    say "installing dependencies"
    npm ci --no-audit --no-fund > "$state/npm.log" 2>&1 || { tail -20 "$state/npm.log"; return 1; }
    echo "$lock" > "$state/npm.lock"
  fi
  npm run build:dev > "$state/build.log" 2>&1 || { tail -20 "$state/build.log"; return 1; }
}

ensure_webapp() {
  local branch=${WEBAPP_BRANCH:-webapp} ref
  if [ -n "${WEBAPP_DIR:-}" ]; then
    [ -f "$WEBAPP_DIR/package.json" ] || { say "WEBAPP_DIR=$WEBAPP_DIR is no checkout of the web app (no package.json)"; return 1; }
    if [ -e webapp ] && [ ! -L webapp ]; then
      say "./webapp exists and is no link: WEBAPP_DIR is not used (remove ./webapp to use it)"
      return 0
    fi
    ln -sfn "$(cd "$WEBAPP_DIR" && pwd)" webapp
    return 0
  fi
  [ ! -e webapp ] || return 0
  if git fetch -q origin "$branch" 2> /dev/null; then
    ref=FETCH_HEAD
  elif git rev-parse -q --verify "refs/heads/$branch^{commit}" > /dev/null; then
    ref=refs/heads/$branch
  else
    say "no branch $branch on origin or in this clone: set WEBAPP_DIR to a checkout of the web app"
    return 1
  fi
  say "checking out the web app ($branch) in ./webapp"
  git worktree add -q --detach webapp "$ref" || { say "could not check out $branch in ./webapp"; return 1; }
}

ensure_app() {
  local state=.setup-state lock
  ensure_webapp || return 1
  [ -f webapp/package.json ] || { say "./webapp has no package.json"; return 1; }
  mkdir -p "$state"
  lock=$(cksum < webapp/package-lock.json)
  if [ ! -d webapp/node_modules ] || [ "$(cat "$state/app-npm.lock" 2> /dev/null)" != "$lock" ]; then
    say "installing the web app's dependencies"
    (cd webapp && npm ci --no-audit --no-fund) > "$state/app-npm.log" 2>&1 || { tail -20 "$state/app-npm.log"; return 1; }
    echo "$lock" > "$state/app-npm.lock"
  fi
  (cd webapp && npm run build) > "$state/app-build.log" 2>&1 || { tail -20 "$state/app-build.log"; return 1; }
}

# the zehe-gbr Coder's version: the CLI must match the server (major.minor)
CODER_VERSION=${CODER_VERSION:-2.40.1}

_coder_matches() { "$1" version 2> /dev/null | head -1 | grep -q "v${CODER_VERSION%.*}\."; }

# the release archive of CODER_VERSION for this machine from GitHub, checked against the release's checksums
_install_coder() {
  local state=.setup-state os arch ext asset base tmp sum got
  os=$(uname -s | tr '[:upper:]' '[:lower:]')
  case "$(uname -m)" in
    x86_64 | amd64) arch=amd64 ;;
    arm64 | aarch64) arch=arm64 ;;
    *) say "no Coder CLI for $(uname -m)"; return 1 ;;
  esac
  ext=tar.gz
  [ "$os" = darwin ] && ext=zip
  asset="coder_${CODER_VERSION}_${os}_${arch}.$ext"
  base="https://github.com/coder/coder/releases/download/v$CODER_VERSION"
  tmp=$(mktemp -d)
  if ! curl -fsSL -o "$tmp/$asset" "$base/$asset" ||
    ! curl -fsSL -o "$tmp/checksums.txt" "$base/coder_${CODER_VERSION}_checksums.txt"; then
    rm -rf "$tmp"
    return 1
  fi
  sum=$(grep " $asset\$" "$tmp/checksums.txt" | cut -d' ' -f1)
  if command -v sha256sum > /dev/null; then got=$(sha256sum "$tmp/$asset" | cut -d' ' -f1); else got=$(shasum -a 256 "$tmp/$asset" | cut -d' ' -f1); fi
  [ -n "$sum" ] && [ "$sum" = "$got" ] || { say "checksum mismatch for $asset: not installed"; rm -rf "$tmp"; return 1; }
  # the archives hold the binary as "coder" (zip) or "./coder" (tar): unpack all, keep the binary
  mkdir -p "$tmp/x" "$state/bin"
  if [ "$ext" = zip ]; then unzip -q "$tmp/$asset" -d "$tmp/x"; else tar -xzf "$tmp/$asset" -C "$tmp/x"; fi ||
    { say "could not unpack $asset"; rm -rf "$tmp"; return 1; }
  install -m 755 "$tmp/x/coder" "$state/bin/coder" || { say "could not install the Coder CLI from $asset"; rm -rf "$tmp"; return 1; }
  rm -rf "$tmp"
  _coder_matches "$state/bin/coder" || { say "the Coder CLI in $asset is not $CODER_VERSION"; rm -f "$state/bin/coder"; return 1; }
}

ensure_coder() {
  local state=.setup-state bin main
  mkdir -p "$state"
  bin=$(cat "$state/coder-bin" 2> /dev/null || true)
  [ -n "$bin" ] && _coder_matches "$bin" && return 0
  bin=""
  # the one the main checkout uses (a new worktree has no .setup-state of its own)
  main=$(cat "$(git rev-parse --path-format=absolute --git-common-dir 2> /dev/null)/../$state/coder-bin" 2> /dev/null || true)
  if [ -n "$main" ] && _coder_matches "$main"; then
    bin=$main
  elif command -v coder > /dev/null && _coder_matches "$(command -v coder)"; then
    bin=$(command -v coder)
  elif _coder_matches "$PWD/$state/bin/coder" || { say "installing the Coder CLI $CODER_VERSION"; _install_coder; }; then
    bin="$PWD/$state/bin/coder"
  fi
  if [ -n "$bin" ]; then printf '%s' "$bin" > "$state/coder-bin"; else rm -f "$state/coder-bin"; fi
  [ -n "$bin" ] || { say "could not install the Coder CLI $CODER_VERSION: no stack in this session"; return 1; }
}
