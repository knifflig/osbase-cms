# Changelog

All notable changes to the osBase CMS website app will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

The web app has its own version line. Each release is `webapp-<version>` on GitHub, with `website-<version>.zip` and its `.sha256`; the osBase CMS plugin pins one of them.

## [1.0.1] - 2026-12-25

### Added

- The publisher in the release zip: `node export/publish.js <out>` publishes a site from the unpacked `website-<version>.zip` with plain Node 22 and no `node_modules`. It reads the CMS from a `config.json` beside `index.html`, or from the `PUBLISH_*` variables. `scripts/publish.mjs` now runs this built file.
- `--images alt`, the machine version of a published site: no image is copied, each image in a page's snapshot is its alt text (with its caption), and no page names a social image. `--images copy` stays the default.
- The CMS read API 3.0 (osBase CMS 1.2.0), beside 2.x. The app first asks `cms_api_version()` which names the API gives the vault id: `site` and `p_site` for 2.x, `vault_id` and `p_vault_id` for 3.x.

### Changed

- A site is named by its vault id (SupaBase Jump's settings): `config.json` and the preview's configuration carry `vaultId` in place of `site`, and the publisher reads `PUBLISH_CMS_VAULT_ID` in place of `PUBLISH_CMS_SITE` and writes `vaultId` into the `config.json` it publishes. A config with `site` alone is no longer read: rename the field and give it the vault id. The end-to-end tests read `E2E_CMS_VAULT_ID`.

## [1.0.0] - 2026-12-24

The website app as shipped with osBase CMS 1.1.0, now released on its own, from the branch `webapp`.

### Added

- A ready-made website: a static app with no content of its own that reads everything from your CMS in the browser (website API 2.2, and what 2.4 and 2.5 add where the CMS sends it) and runs on any static host, under any base path, and in the plugin's preview in Obsidian. Open pages update themselves after a sync.
- Signed-in members see members-only pages; editors see their drafts, with a **Draft**, **Scheduled** or **Expired** badge after the title.
- Categories under each base, covers beside the title, HTML in notes through an allowlist, the favicon, the logo for dark mode, the menus' orientation and their Sign in item.
- Pages come in without jumping, and the pages a reader is likely to open next are read ahead.
- A publisher (`scripts/publish.mjs`) that writes a whole site, with a snapshot of every page, its media, `sitemap.xml` and feeds, for a static host such as GitHub Pages.
- The plugin's status pages' stylesheet, in the zip as `status/status.css`.
- The footer line "Built with osBase CMS in Obsidian" with a version and a "★ Star on GitHub" link. The version is the plugin's when the config names it (`pluginVersion`), else the web app's own.

### Changed

- The release asset `website-<version>.zip` carries the web app's version, not the plugin's, and is released as `webapp-<version>` (prereleases `webapp-<version>-pre.<n>`), apart from the plugin's releases.
