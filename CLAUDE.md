# osBase CMS website app: instructions for coding agents

This branch, `webapp` of knifflig/osbase-cms, is the website app of osBase CMS on its own: an orphan branch with its own root, version line (`package.json`, `CHANGELOG.md`) and releases. The plugin and the setup SQL live on `main`; read its `CLAUDE.md` for the CMS as a whole (the Architecture docs, the stacks, the docs vault). This file holds the rules that concern the app. `README.md` says how the app works, how to develop it and how it is released.

## Rules

- **Never commit or push without the owner's explicit OK.** Work on a feature branch, never on `webapp` itself; a push or merge into `webapp` publishes a prerelease.
- **No secrets in the repository or in output.** Credentials come from `.env`/`public/config.json` (gitignored) or the environment; scripts never print them. Only the publishable key reaches the app.
- **Nothing outside this root.** No `../../` paths into the plugin's repository: what the app needs from there is copied here, with a comment saying from where and at which commit (`scripts/scan/scan-like-obsidian.mjs`, `scripts/website-zip.mjs`, `scripts/release-notes.sh`, `src/cms/fixtures/cms-menus-sign-in.json`). `npm ci` works on this root alone.
- **Use what exists before writing code**: the pinned libraries in `package.json` first; own code only for what none covers, with a header comment saying what was checked.
- **Every fix gets a test that fails without it** (Vitest next to the code, Playwright in `e2e/`, a script test in `scripts/tests/`).
- **The app reads the CMS only through its public read API** (`cms_*` views, `cms_shell`, `cms_resolve`, `cms_sitemap`, `cms_feed`; `src/cms/contract.ts`), the API the plugin's setup SQL serves. The schema belongs to the plugin: a wish for the CMS goes to the owner, never into a workaround here. Requests go through `src/lib/http.ts`, elements are made in `src/lib/dom.ts` (`eslint.config.js`).
- **Privacy by default:** no cookies, storage or third-party requests unless a reader signs in (`npm run check:bundle` checks the build).
- **The scanner stays at 0/0**: `npm run lint:obsidian` fails on any finding not listed with its reason in `scanner-exceptions.json`. Avoid what Obsidian's community scanner warns about in the CSS (README → Build and test).

## The contract with the plugin

Keep exactly to it; the plugin's side (on `main`) relies on every point.

- **Releases.** A push to `webapp` makes the prerelease `webapp-<v>-pre.<n>` (`.github/workflows/prerelease.yml`): `<v>` is `package.json`'s version, `n` the highest existing for `<v>` plus 1, from 1 (`scripts/prerelease-tag.sh`). When the release `webapp-<v>` exists, it only says so in a notice and makes nothing; any other problem fails the run. The plugin's manual workflow `promote.yml` (target `webapp`) turns a prerelease into the release `webapp-<v>` with byte-identical assets.
- **Assets**, on both: `website-<v>.zip` and `website-<v>.zip.sha256` (sha256sum's format). The zip is `scripts/website-zip.mjs`'s (deterministic: sorted entries, fixed mtime, level 9; the plugin keeps the same packing): `dist/` without `.vite/` and source maps, plus `status/status.css`, the status pages' stylesheet `dist-status/status.css`, which the plugin's pin script extracts and bundles.
- **Config.** `config.json` or the preview's fragment (`src/cms/contract.ts` `appConfig`, read by `src/boot/launch.ts`) may carry `pluginVersion`: the footer's "Built with osBase CMS in Obsidian" shows it, else the app's own version (`package.json`, `__APP_VERSION__`).
- **Which plugin uses which app**: a released plugin only a released web app, a plugin prerelease also prereleases, a development build of the plugin this branch's local checkout (`./webapp/dist` of the plugin's checkout). The plugin pins one release by version and zip hash.

## Checks before you say it works

```bash
npm ci && npm run lint && npm run lint:obsidian && npm test && npm run build && npm run size && npm run check:bundle
```

```bash
npm run zip && npm run test:scripts && npx playwright install chromium && npm run test:published:fixture
```

`npm run test:e2e` needs a CMS site (README → Build and test). The workflows: `actionlint` over `.github/workflows/`.
