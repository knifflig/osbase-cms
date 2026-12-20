---
title: Constraints
description: The limits SupaBase Jump, Obsidian and Supabase set on SupaBase CMS, and the project rules every change must follow.
draft: false
order: 2
---
This page lists what the design cannot change: the limits of the systems SupaBase CMS builds on, and the rules of the project. A change must not break any of them.

## Technical constraints

| Constraint | Source | Consequence |
|---|---|---|
| SupaBase Jump has no public API. | SupaBase Jump | The plugin reads six of its settings fields (`vaultId`, `supabaseUrl`, `syncConfigFolder`, `email`, `deviceName`, `lastSyncTime`, checked against Jump 1.2.5) in `src/adapters/jump.ts` only, and never logs the email. The SQL touches it only through `public.vault_files`. Its tables are never altered. |
| SupaBase Jump's frontmatter parser keeps only flat values. | SupaBase Jump | Properties are flat scalars and simple lists. |
| SupaBase Jump has no stable file id. A rename is a new row plus a tombstone of the old one. | SupaBase Jump | An entry is one file. Addresses are computed for the whole site after each statement, and a rename is matched by content hash. |
| SupaBase Jump stores every object as `text/plain`. | SupaBase Jump | The database takes the MIME type and kind from the file extension (`cms.media_types`, `MEDIA_TYPES`). |
| SupaBase Jump's rows are readable only by the vault owner (the Supabase user who synced them). | SupaBase Jump | The development vault must sign in as the same Supabase user as the vault it mirrors. |
| The settings reach the database only if SupaBase Jump's "Sync settings, themes and plugins" is on. | SupaBase Jump | Without the synced `data.json` nothing is processed (`no-settings`). |
| Obsidian 1.13.2 or later (`minAppVersion` in `manifest.json`). The plugin also runs on mobile (`isDesktopOnly: false`). | Obsidian | Declarative settings (`getSettingDefinitions`) are available. The e2e tests run on 1.13.4, the oldest public release at or above it. |
| Obsidian has no event when another plugin is turned on or off. | Obsidian | The settings tab polls the complementary plugins' state (every second, `PLUGIN_POLL_MS`). |
| Obsidian has one vault-wide location for new attachments and no hook to choose it per note. | Obsidian | `src/adapters/attachments.ts` wraps the unofficial `Vault.getAvailablePathForAttachments` with monkey-around 3.0.0. |
| Obsidian has no API for one plugin to configure another. | Obsidian | Autosetup scripts change another plugin's settings through its own `loadData`/`saveData` and reload it (`configurePlugin`), with keys checked against one version of that plugin. |
| LogTape's configuration is global to the JavaScript realm, which all Obsidian plugins share. | LogTape | The plugin configures LogTape only while no other plugin has. |
| Image transformations are not on every Supabase stack. | Supabase | Resizing and caching media are the website's job. |
| The setup SQL is pasted by hand into the SQL editor, as SupaBase Jump's is. | Supabase, SupaBase Jump | One script that can run again, no chain of migrations. |

## Project rules

These rules come from `CLAUDE.md` in the repository. They bind people and coding agents alike.

| Rule | Detail |
|---|---|
| Changes reach `main` only with the maintainer's OK. | Work on a feature branch and open a pull request. Coding agents never commit or push without an explicit OK. |
| One setup SQL, one removal SQL. | `supabase/cms.sql` and `supabase/cms.down.sql`. Never stack a second migration on top. Change `cms.sql`, roll the old version back with the removal SQL, then apply the corrected one. |
| Use what exists before writing code. | The upstream component first: the official sample plugin, `obsidian-launcher`, Obsidian's own APIs and Bases, Supabase's image and pgTAP, pinned to a version. Own code only for what none covers, with a header comment that says what was checked. |
| Every fix gets a test that fails without it. | vitest unit or integration with the fixtures in `tests/fixtures.ts`, e2e in `tests/e2e`, pgTAP in `supabase/tests`, or a script test in `scripts/tests`. Coverage below the thresholds in `vitest.config.ts` fails `npm test`. |
| No secrets in the repository or in output. | Credentials come from `.env` (gitignored) or the environment. Scripts never print them. |
| Respect the layers. | `src/core` is pure: no `obsidian`, nothing from the other folders. Obsidian's vault calls and unofficial APIs only in `src/adapters`. Use cases in `src/features`, UI in `src/ui`. ESLint enforces the core rule. |
| Errors have types and one boundary. | A known source gets a type in `src/core/errors.ts`. Adapters throw them. Commands, modals and settings buttons run through `runAction` (`src/ui/action.ts`), the only place that reports errors. No bare `catch {}`, no floating promises. |
| Log through the logger. | `logger(area)` from `src/log/logger.ts` with the levels in [[Crosscutting concepts]]. Never `console`, never a secret in a message or property. |
| Keep the duplicated rules equal. | The slug, conflict copy, link and value rules, `locate`, and the settings defaults and normalising exist in TypeScript and in `supabase/cms.sql`. Change both together (see [[Crosscutting concepts]]). |
| Settings live in `data.json` only. | The database reads them from `public.vault_files`. No settings live in notes. |
| Only registered things are processed. | Registered folders, properties and collection entries. Anything else is ignored: the plugin hints `not-processed` or `not-registered`, the database reports `unknown-entry` and `bad-value`. |
| Processing never raises. | `cms.process_file` and `cms.rebuild` turn problems into rows in `cms.issues`. |
| One link resolver per side. | Links are resolved in SQL (`cms.rebuild`) and, in the plugin, only through Obsidian's `metadataCache`. No second resolver. |
| Our storage policy only. | The read policy `"CMS: media of published content"` on `storage.objects` is ours: `cms.sql` creates it, `cms.down.sql` drops it. Never touch SupaBase Jump's own storage policy. |
| Shared property names keep their meaning. | Names shared with Pretty Properties and Front Matter Title mean what those plugins mean (see [[Crosscutting concepts]]). |
| Features are listed once. | In `src/core/features.ts`, with their complementary plugins. A mandatory feature never requires a plugin. |
| Check before you say it works. | Run the checks in [[Quality requirements]]. |

## Conventions

- Plain, short, international English in code comments, messages and docs.
- Versions of tools, images, plugins and components are pinned.
