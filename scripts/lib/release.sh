# shellcheck shell=bash
# The release files as the workflows make them, for scripts/release-check.sh:
#   release_files TAG DIR   the plain release build (`npm run build`, as release.yml and promote.yml
#                           run it: it writes the pinned web app of pkg/webapp/webapp.json into main.js),
#                           copied with styles.css into DIR, and manifest.json: with its version stamped
#                           TAG for a prerelease (TAG is not manifest.json's version, release.yml), as
#                           committed for the release. Sets RELEASE_HASH (the pinned zip's SHA-256).
#                           Afterwards, also when a step fails or the script is interrupted, main.js is
#                           this checkout's development build again (restore_dev_build, set as the EXIT
#                           trap while the release build is in the checkout).
#   release_webapp DIR TAG  the pinned web app's release assets website-<v>.zip and .sha256 in DIR, from
#                           the release the plugin TAG downloads them from (webapp-pin.mjs --check:
#                           webapp-<pin> for a prerelease TAG, webapp-<x.y.z of the pin> for a release):
#                           the zip WEBAPP_ZIP (a local file, e.g. one built on the branch webapp before its
#                           release exists) or the download from that release on GitHub (RELEASE_REPO,
#                           default knifflig/osbase-cms); both must have the pinned hash. Its index.html
#                           goes to DIR/index.html. Sets WEBAPP_VERSION (the release's version, which the
#                           plugin keeps the build under), WEBAPP_TAG, WEBAPP_ZIP_NAME.
# Expects the checkout's root as the working directory and a `say` function.

restore_dev_build() {
  npm run build:dev > .setup-state/build.log 2>&1 || say "the development build failed (see .setup-state/build.log)"
}

_pin() { node -p "require('./pkg/webapp/webapp.json').$1" 2> /dev/null; }

release_files() {
  local tag=$1 dir=$2 failed=0 version
  mkdir -p .setup-state "$dir"
  version=$(node -p 'require("./manifest.json").version')
  RELEASE_HASH=$(_pin sha256) || { say "pkg/webapp/webapp.json is no pin: npm run webapp:pin <version>"; return 1; }
  trap restore_dev_build EXIT
  if ! npm run build > .setup-state/build.log 2>&1; then
    say "the release build failed (see .setup-state/build.log)"; failed=1
  elif ! grep -q "$RELEASE_HASH" main.js; then
    say "main.js does not carry the pinned web app's hash"; failed=1
  else
    cp main.js "$dir/" || failed=1
    [ ! -f styles.css ] || cp styles.css "$dir/" || failed=1
    if [ "$tag" = "$version" ]; then
      cp manifest.json "$dir/" || failed=1
    else
      node -e 'const m = require("./manifest.json"); m.version = process.argv[1]; process.stdout.write(JSON.stringify(m, null, "\t") + "\n")' "$tag" > "$dir/manifest.json" || failed=1
    fi
  fi
  restore_dev_build
  trap - EXIT
  return "$failed"
}

release_webapp() {
  local dir=$1 tag=$2 sha256 got listed pin
  mkdir -p "$dir"
  pin=$(node scripts/webapp-pin.mjs --check --plugin-version "$tag" 2> /dev/null) || { say "pkg/webapp/webapp.json is no pin the plugin $tag can use: npm run webapp:pin <version>"; return 1; }
  WEBAPP_VERSION=$(node -p 'JSON.parse(process.argv[1]).source' "$pin")
  sha256=$(node -p 'JSON.parse(process.argv[1]).sha256' "$pin")
  WEBAPP_TAG="webapp-$WEBAPP_VERSION"
  WEBAPP_ZIP_NAME="website-${WEBAPP_VERSION%-pre.*}.zip"
  if [ -n "${WEBAPP_ZIP:-}" ]; then
    cp "$WEBAPP_ZIP" "$dir/$WEBAPP_ZIP_NAME" || { say "WEBAPP_ZIP=$WEBAPP_ZIP can not be read"; return 1; }
    if [ -f "$WEBAPP_ZIP.sha256" ]; then cp "$WEBAPP_ZIP.sha256" "$dir/$WEBAPP_ZIP_NAME.sha256"; else echo "$sha256  $WEBAPP_ZIP_NAME" > "$dir/$WEBAPP_ZIP_NAME.sha256"; fi
  else
    local url="https://github.com/${RELEASE_REPO:-knifflig/osbase-cms}/releases/download/$WEBAPP_TAG/$WEBAPP_ZIP_NAME"
    if ! { curl -fsSL -o "$dir/$WEBAPP_ZIP_NAME" "$url" && curl -fsSL -o "$dir/$WEBAPP_ZIP_NAME.sha256" "$url.sha256"; }; then
      if [[ $tag == *-pre.* ]]; then
        say "could not download $url (and its .sha256): is the release $WEBAPP_TAG there? WEBAPP_ZIP=<file> takes a local zip"
      else
        say "could not download $url (and its .sha256): the release $tag downloads the pinned web app only from the web app release $WEBAPP_TAG: promote the web app first (Actions → Promote, target webapp)"
      fi
      return 1
    fi
  fi
  got=$(node -e 'process.stdout.write(require("crypto").createHash("sha256").update(require("fs").readFileSync(process.argv[1])).digest("hex"))' "$dir/$WEBAPP_ZIP_NAME")
  listed=$(awk '{ print tolower($1); exit }' "$dir/$WEBAPP_ZIP_NAME.sha256")
  [ "$got" = "$sha256" ] || { say "$WEBAPP_ZIP_NAME has SHA-256 $got, pkg/webapp/webapp.json pins $sha256"; return 1; }
  [ "$listed" = "$sha256" ] || { say "$WEBAPP_ZIP_NAME.sha256 says $listed, pkg/webapp/webapp.json pins $sha256"; return 1; }
  node --input-type=module -e '
    import fs from "node:fs";
    import { unzipSync } from "fflate";
    const [zip, out] = process.argv.slice(1);
    const f = unzipSync(new Uint8Array(fs.readFileSync(zip)), { filter: (e) => e.name === "index.html" })["index.html"];
    if (f === undefined) process.exit(1);
    fs.writeFileSync(out, f);' "$dir/$WEBAPP_ZIP_NAME" "$dir/index.html" || { say "$WEBAPP_ZIP_NAME has no index.html"; return 1; }
}
