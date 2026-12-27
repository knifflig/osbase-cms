---
name: release
description: How osBase CMS is released, in the owner's order - prerelease of the web app and of the plugin, Obsidian's checker, the BRAT test, Promote of the web app and then of the plugin, and the release in the Obsidian registry. Use whenever you release, prerelease, promote or tag anything, raise a version (version bump, versions.json, the CHANGELOG section for a release), pin the web app, test a release through BRAT, talk about Obsidian's checker or the Obsidian community registry, release the web app (branch webapp), or freeze or apply a schema version (supabase/versions) for a release, even if the request only says "ship it".
---

# Release osBase CMS

## The owner's sequence (2026-12-24)

Every version goes this way, in this order. "You" is Claude, "the owner" is the repository's owner.

1. **You prerelease the web app**: push or merge to the branch `webapp` → `webapp-<v>-pre.<n>`.
2. **You prerelease the plugin**: merge to `main` → `<v>-pre.<n>`.
3. **The owner runs Obsidian's checker** in the Obsidian registry on that plugin prerelease.
4. **You test it through BRAT**: `scripts/release-check.sh`, then the real prerelease in a throwaway vault.

When all is fine:

5. **You release the web app**: Actions → Promote, target `webapp`.
6. **You release the plugin**: Actions → Promote, target `plugin`.
7. **The owner releases it** in the Obsidian registry.

> **Hard rule: never, ever promote the plugin (step 6) while its prerelease has not run through
> Obsidian's checker and the owner has not confirmed that it passed.** A checker run on an older
> prerelease does not count: it must be the prerelease you promote.

- Releases and tags are made **only by the workflows**. Never `git tag`, never `gh release create`.
- **Ask the owner before each Promote run**, and before every push or merge that makes a prerelease
  (CLAUDE.md: never push, tag or run a release workflow without the owner's OK).
- Steps 3 and 7, and merges the owner keeps for themselves, are the owner's: say what is ready and wait.

## Tags and what a push does

| Push to | Workflow | Makes |
|---|---|---|
| `webapp` | `origin/webapp:.github/workflows/prerelease.yml` | `webapp-<package.json version>-pre.<n>`: `website-<v>.zip` and `.sha256` |
| `main` | [`release.yml`](../../../../../.github/workflows/release.yml) | `<latest dated CHANGELOG.md version>-pre.<n>` (`manifest.json` must have it): `main.js`, `styles.css`, `manifest.json` stamped with the tag |

- `n` is the highest existing `pre.<n>` of that version plus 1 ([`scripts/prerelease-tag.sh`](../../../../../scripts/prerelease-tag.sh), and its twin on `webapp`).
- The version is the first heading `## [x.y.z] - YYYY-MM-DD` of `CHANGELOG.md` ([`scripts/release-version.sh`](../../../../../scripts/release-version.sh)); a version listed as unreleased is never taken. A version is released by its merge, so its PR dates its section before the merge.
- When the version is **released already**, the push only writes a notice and skips everything; it is no
  failure. Any other problem fails the run. Tags start no workflow.
- [`checks.yml`](../../../../../.github/workflows/checks.yml) runs on `main` and by hand (a feature branch: Actions → Checks → Run workflow).
  [`pages.yml`](../../../../../.github/workflows/pages.yml) (Website, its own version in its head) publishes the docs site by hand from a released web app (input `version`, 1.0.1 or later) to GitHub Pages, from the CMS the repository variables `OSBASE_SUPABASE_URL`, `OSBASE_SUPABASE_KEY` and `OSBASE_CMS_VAULT_ID` (the docs vault's id, which names its site) name; it is no release. Run it after Promote target `webapp` when the docs should show the new web app. Raise the workflow's version with every change to it.

## Raise a version

- **Plugin**: `npm version patch` (or `minor`/`major`; `version-bump.mjs` writes `manifest.json` and
  `versions.json`), then a section `## [x.y.z] - YYYY-MM-DD` in `CHANGELOG.md`. A prerelease needs the
  section ([`scripts/release-notes.sh`](../../../../../scripts/release-notes.sh)); Promote needs it dated.
- **Web app** (in `./webapp`, its branch): `npm version --no-git-tag-version <x.y.z>` in `package.json`
  and `## [x.y.z] - <date>` in its own `CHANGELOG.md` (`git show origin/webapp:README.md`, "Release").

## The pin

- `npm run webapp:pin <v>` ([`scripts/webapp-pin.mjs`](../../../../../scripts/webapp-pin.mjs)) writes
  `pkg/webapp/webapp.json` (version, sha256) and `pkg/webapp/status.css`; never edit them by hand.
  `--zip FILE` pins a local zip.
- **Pin the web app prerelease** (`<v>-pre.<n>`) before step 2. The plugin pins the web app build by its
  hash; [`webappSource`](../../../../../src/core/website/webapp.ts) picks the release: a plugin
  prerelease downloads from `webapp-<pin>`, a released plugin from `webapp-<x.y.z of the pin>`.
- So **no repin after promoting the web app** and no new plugin prerelease: the promoted web app has the
  same files byte for byte, and the same `main.js` serves both.
- [`scripts/webapp-check.sh`](../../../../../scripts/webapp-check.sh) checks the pin against the release it
  downloads from (in `release.yml`, Promote and `release-check.sh`).

## What Promote checks

[`promote.yml`](../../../../../.github/workflows/promote.yml), inputs `target` and `tag`:

- **target `webapp`**, tag `webapp-<v>-pre.<n>`: a published prerelease, `webapp-<v>` not released yet,
  the zip matches its `.sha256`. Makes `webapp-<v>` on the same commit with the same files, never latest.
- **target `plugin`**, tag `<v>-pre.<n>`: a published prerelease, `<v>` not released; `manifest.json` is
  `<v>` and `versions.json` has it; `CHANGELOG.md` has a **dated** `## [<v>] - YYYY-MM-DD`; the pinned
  build is on the **web app release** `webapp-<x.y.z>` (else "promote the web app first"); `npm ci &&
  npm run build` at that commit gives `main.js` **byte for byte**. Makes `<v>`, marked latest, with
  `main.js`, `manifest.json` as committed and `styles.css`.

## The BRAT test (step 4)

1. `bash scripts/release-check.sh` ([the script](../../../../../scripts/release-check.sh)) simulates the
   prerelease locally: release files, pin, changelog, `npm run lint:obsidian` with no warning, then BRAT
   installs it in a throwaway vault and the website zip is checked. `--release` simulates the release
   (fails until the web app is promoted); `WEBAPP_ZIP=<file>` before a web app release exists.
2. Then install the **real** prerelease from GitHub through BRAT in a throwaway vault (never the docs
   vault on production) and check that it loads with the prerelease's version and opens its website.

## Schema version

- A released `supabase/versions/cms.vN.sql` is frozen: its line is in `supabase/versions/SHA256SUMS`
  (`sha256sum` format), checked by `npm test`. Add the line when the plugin version that ships it is
  released; the next schema version starts as a full copy (CLAUDE.md, Rules).
- Applying the latest to a stack: `scripts/session.sh --apply-sql --yes` (every session on that stack).
  **Never on the production stack `obsidian` without the owner's explicit word.**

## Verify a release

```bash
gh api repos/knifflig/osbase-cms/releases/tags/<tag> --jq '{tag_name, prerelease, draft, target_commitish, assets: [.assets[].name]}'
curl -fsSL -o main.js https://github.com/knifflig/osbase-cms/releases/download/<tag>/main.js
sha256sum main.js
git checkout <commit> && npm ci && npm run build && cmp main.js <downloaded main.js>
```

For the web app: download `website-<v>.zip` and `website-<v>.zip.sha256` the same way, `sha256sum -c`,
and compare the hash with `pkg/webapp/webapp.json`.

## How this session starts workflows

- Start Promote (and Checks, Website) with the GitHub Actions MCP tool `actions_run_trigger`
  (method `run_workflow`, workflow file, ref `main`, inputs), after the owner's OK; follow the run with
  `actions_get` / `get_job_logs`.
- The git proxy refuses tag pushes, and `gh`'s GraphQL is not available: use REST (`gh api`) and the
  download URLs. Prereleases come from branch pushes and merges only.
