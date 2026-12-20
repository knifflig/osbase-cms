---
title: Quality requirements
description: "The quality goals of SupaBase CMS as checks: scenarios, test levels, coverage thresholds, fixtures and the commands to run before you say it works."
draft: false
order: 10
---
This page turns the quality goals from [[Introduction and goals]] into checks you can run.

## Quality scenarios

| Goal | Scenario | Checked by |
|---|---|---|
| Correctness of what is public | A reader with the anon key asks for a draft, a scheduled note, an expired note or a members-only note, or for an image only such a note uses. The database returns nothing. | pgTAP `020_entries`, `030_media`, `040_structure` |
| Reliable sync | A note with broken properties, links or dates syncs. The write succeeds, and the problems are rows in `cms.issues`. | pgTAP `020_entries`; `cms.process_file` and `cms.rebuild` never raise |
| Reliable sync | Two syncs of the same site run at once. Neither deadlocks, because `cms.process_file` takes the site's lock at the first write of a transaction. | `scripts/db-test.sh` ("one writer per site") |
| One model on both sides | The same settings and paths give the same normalised settings, locations and value checks in TypeScript and SQL. | `tests/unit/core/config.test.ts` and pgTAP `010_rules`, both on `supabase/fixtures/settings.json` and `supabase/fixtures/logging-cases.json` |
| Easy to install and remove | `cms.sql` runs twice in a row on SupaBase Jump's schema. The removal then leaves nothing of ours. | `scripts/db-test.sh` |
| Stable website API | A view column, function or `cms_resolve` answer changes without a new version. A test fails. | pgTAP `050_contract`, `tests/unit/api-types.test.ts` |
| Maintainability | `src/core` imports `obsidian`, or code uses `console` or leaves a promise floating. Lint fails. | `npm run lint` |
| Maintainability | Coverage drops below the thresholds. `npm test` fails. | `vitest.config.ts` |
| Maintainability | The plugin loads in real Obsidian, on the oldest supported and the latest release. | `npm run test:e2e` |
| One model on both sides | Version 3 settings (menu `main`, item order numbers, `multiple`, `icon`, area-wide attachments folders) become the same version 4 settings in TypeScript and SQL. | `tests/unit/core/config.test.ts`, pgTAP `010_rules` |
| Correctness of what is public | A menu item or sub-item whose note is a draft, members-only or missing is not in the anon reader's `cms_menus`, and a sub-item never shows without its item. | pgTAP `040_structure` |
| Maintainability | Autodiscover never removes or relabels an entry without asking, and a CMS note's new attachment lands in its area's folder while other notes keep Obsidian's. | `tests/unit/core/menus.test.ts`, `tests/integration/menus-attachments.test.ts` |
| Maintainability | A note or folder that a menu item, home page, favicon, logo or cover points to is renamed in Obsidian. The settings follow it; a `[[link]]` and a path that only starts alike stay. | `tests/unit/core/paths.test.ts`, `tests/integration/menus-attachments.test.ts` |

## Test commands

| Command | What it checks |
|---|---|
| `npm run lint` | ESLint with the Obsidian rules and the layer rules (no `obsidian` in `src/core`, no `console`, no floating promises), then the types of the tests (`tests/tsconfig.json`, `tests/e2e/tsconfig.json`). |
| `npm run build` | Types and the bundle. |
| `npm test` | vitest with coverage. Fails below 95 % of lines, functions and statements or 90 % of branches (`vitest.config.ts`). |
| `npm run test:e2e` | The plugin in real Obsidian. Not part of `npm test`, because it downloads Obsidian. |
| `npm run test:db` | `cms.sql` and `cms.down.sql` in a throwaway Supabase Postgres. |
| `scripts/tests/test-setup.sh` | `setup.sh` offline, with stand-ins for npm and node. |
| `scripts/tests/test-sync-docs.sh` | `sync-docs.mjs` in a throwaway copy of the layout. |
| `scripts/tests/test-linux.sh` | `setup.sh` as root in a fresh Ubuntu 24.04 container without a display: Obsidian starts, both plugins load, the secret storage and the CLI work. |

CI (`.github/workflows/checks.yml`) runs all of them except `npm run test:e2e` (see [[Deployment view]]).

## Before you say it works

Run these and read the output:

```bash
npm run lint && npm run build && npm test
```

```bash
npm run test:e2e
```

```bash
npm run test:db
```

```bash
bash scripts/tests/test-setup.sh && bash scripts/tests/test-sync-docs.sh
```

## Test levels

### vitest

vitest has two projects (`vitest.config.ts`):

- **unit** (`tests/unit/**`) mirrors `src/core`, `src/log` and the pure parts of `src/ui`: settings and normalising (`tests/unit/core/config.test.ts`, with the logging cases shared with SQL in `supabase/fixtures/logging-cases.json`), rules and schema, templates, Autodiscover's compare and merge (`tests/unit/core/menus.test.ts`), the settings paths after a rename and the attachments folders (`tests/unit/core/paths.test.ts`), the log sinks and records, the settings key paths, and the API types against the contract test (`tests/unit/api-types.test.ts`).
- **integration** (`tests/integration/**`) runs features, adapters, the settings tab and the plugin's lifecycle against `tests/mocks/obsidian.ts`. Among them, `menus-attachments.test.ts` covers Autodiscover and its question (Cancel changes nothing), the settings following a rename, the dashboard's repair warning, attachment routing (also in a multipage post and in an Obsidian without the method) and the Folder notes and Bases CMS Autosetup scripts; `plugins.test.ts` checks that every Autosetup script belongs to a complementary plugin, and the Sync plugin states and their badge. `tests/mocks/obsidian.ts` is an in-memory stand-in for the Obsidian API (vault, metadata cache, file manager, workspace, modals, notices, `Setting`, `DataAdapter`), which vitest puts in place of `obsidian`. `tests/setup.ts` provides the window globals (clipboard, image decoder) and resets them per test.

vitest loads `supabase/*.sql` as text, as esbuild does for the bundle.

The fixtures are in `tests/fixtures.ts` (`test.extend`):

| Fixture | Gives |
|---|---|
| `app` | A fresh vault. |
| `stored` | The `data.json` before load. |
| `plugin` | The plugin, loaded as Obsidian does and unloaded after the test. |
| `run(id)` | Runs a command as the palette does. |
| `fileLog()` | The log file's records. |
| `lastModal(cls)` | The last modal of a class. |

Write tests like this:

```ts
test('…', async ({ plugin, run }) => {
	// …
});
```

### e2e

`tests/e2e` with `wdio.conf.mts`: wdio-obsidian-service runs the specs in a sandboxed Obsidian with this plugin's build and a copy of `tests/e2e/vault`. They cover the first run, a command through its modals, an error alert, the Log tab and its status bar counter, the settings window, the Sync plugin page without SupaBase Jump, where new attachments go, Autodiscover and its question, Multipage content needing Folder notes, debug mode and the log file, retention, and the debug report.

Versions: 1.13.4 (the oldest public release at or above `minAppVersion`; 1.13.2 was a beta) and the latest. `E2E_VERSIONS=latest npm run test:e2e` runs one. Obsidian is cached in `.obsidian-cache/`.

### Database

`scripts/db-test.sh` runs, in a throwaway Supabase Postgres container:

1. a stand-in for the storage schema (`supabase/fixtures/storage-stub.sql`) and SupaBase Jump's real setup SQL (`supabase/fixtures/jump-setup.sql`);
2. `cms.sql`, twice in a row;
3. the pgTAP tests in `supabase/tests`, with the settings from `supabase/fixtures/settings.json`;
4. the per-site lock ("one writer per site");
5. the removal, which must leave nothing, then the removal again.

| pgTAP file | Covers |
|---|---|
| `010_rules.sql` | Rules and settings, including the per-base and per-collection attachments folders in `cms.locate`. |
| `020_entries.sql` | Entries, link and typed properties, issues. |
| `030_media.sql` | Media and storage access, including the site's favicon, logo and cover. |
| `040_structure.sql` | Addresses, nesting, multipage posts, home pages, menus (items, sub-items, `depth`, `parent`, languages, readers), site, redirects. |
| `050_contract.sql` | The website API's views, columns, functions and version, which `supabase/types.ts` must match (`tests/unit/api-types.test.ts`). |
| `060_logs.sql` | Log files into `cms.logs` and `cms_logs`. |

## Rules for tests

- Every fix gets a test at the lowest level that can show the bug (the rule itself is in [[Constraints]]).
- A change to a rule that exists twice changes the examples in both test files.
- A change to the website API changes `050_contract.sql`, the version in `cms.sql` and `supabase/types.ts` together.
