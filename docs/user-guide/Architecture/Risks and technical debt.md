---
title: Risks and technical debt
description: "Known risks of SupaBase CMS, how each is contained, the open questions and the parts that are not built yet."
draft: false
order: 11
---
This page lists what could break SupaBase CMS, what keeps the damage small, and what is still missing. Check it before you plan a larger change.

## Risks

| Risk | Effect if it happens | How it is contained |
|---|---|---|
| SupaBase Jump has no public API and may change its settings fields. | The plugin no longer finds the vault id, URL, "Sync settings" option, account, device name or last sync. | One adapter (`src/adapters/jump.ts`) reads these six fields with guards (checked against Jump 1.2.5) and degrades to "not configured". It never reads keys, tokens or the password; the account's email is shown on the Sync plugin page and never logged. |
| SupaBase Jump changes `public.vault_files` or its setup SQL. | The triggers or `cms.process_file` read the wrong columns. | The database tests run against SupaBase Jump's real setup SQL (`supabase/fixtures/jump-setup.sql`, verbatim). Refresh that file when SupaBase Jump changes its schema. |
| SupaBase Jump has no stable file id. | A rename could lose the address history. | A rename is matched by content hash, and the history moves to the new note. A rename that also changes the content is not matched. |
| SupaBase Jump's frontmatter parser keeps only flat values. | Nested properties arrive broken. | Properties are flat by design. |
| The database cannot read the settings (option off, file not synced, invalid JSON). | Nothing is processed. | `cms_issues` shows `no-settings`; the plugin warns when SupaBase Jump does not sync the settings, and the Sync plugin page says so. |
| Obsidian internals change (plugin list, plugin reload, property type manager, Folder notes' settings). | The Features page, property types, the Folder notes check or the Autosetup scripts stop working. | Read only in `src/adapters/internals.ts`, each guarded; a missing internal becomes `InternalApiError` or `PluginSetupError` with a message for the user. The e2e tests run on the oldest supported and the latest Obsidian. |
| Obsidian changes or removes `Vault.getAvailablePathForAttachments`, the unofficial method that `src/adapters/attachments.ts` wraps with monkey-around. | New attachments land where Obsidian's own setting puts them, or a changed signature routes them wrongly. | Checked in Obsidian 1.15. Without the method nothing is wrapped and a warning is logged. monkey-around removes the wrapper on unload and chains with other plugins' wrappers. `tests/integration/menus-attachments.test.ts` covers routing and the missing method. Check the signature with every new Obsidian release. |
| A complementary plugin renames its settings keys. | An Autosetup script writes keys the plugin ignores, or keys with another meaning. | Each script names the version it was checked against: Front Matter Title's keys against 4.5.0 (`PluginHelper.createDefaultSettings`), Folder notes' against 1.8.29. The script merges only its keys (`deepMerge`) and leaves the rest. Recheck them when the pinned versions in `scripts/dev-vault.mjs` change. |
| Another plugin configures LogTape first. | The plugin's own sinks do not run. | The plugin configures LogTape only while nobody else has, and the settings say so. |
| An error in a trigger. | The sync of a note would be rejected. | `cms.process_file` and `cms.rebuild` never raise; problems become rows in `cms.issues`, unexpected ones the issue `error`. |
| Drafts or members-only notes leak through a view or the bucket. | Private content becomes public. | Row level security on every table, `security_invoker` views, one storage policy that checks readability at download time, and pgTAP tests for each reader. |
| A breaking API change ships unnoticed. | Websites built against the API break. | The contract test `050_contract.sql` and the TypeScript types fail on any unannounced change. |
| Secrets in the development vault. | SupaBase Jump's password sits in the development machine's secret storage, which is not encrypted on Linux without a keyring. | Use a development project only. Scripts never print credentials. |
| Polling the complementary plugins' state. | A small cost every second while the plugin runs. | Obsidian has no event for it. The poll only redraws the tab when a state changed. |
| Bases CMS changes its view type or card options. | `CMS.base` shows wrong or empty cards. | Options checked against Bases CMS 0.5.15. Every view also holds the core table columns, so turning Bases CMS off and running **Repair dashboard** gives working tables. |

## Open questions

- The time zone of date-only values (`date: 2026-12-19`, and times without a zone). Today they are read in the database's time zone, which is UTC on Supabase.
- A website is not told when content changes. How it should learn of changes (rebuild hooks, revalidation) will be decided together with the website starter's publishing step.

## Not built yet

- Content blocks (banners, cards, callouts) as fenced code blocks, and a renderer for Obsidian markdown.
- The content layer and sign-in of the website starter (obase-cms-starter, Next.js). They are built in that repository and read `cms_paths` and `cms_resolve`.
- Members, roles and teams beyond "vault owner, signed-in readers and the public". They will change the bodies of `cms.can_edit` and `cms.is_member`.
- Revisions. SupaBase Jump keeps its own version history.
- Media resizing in the CMS itself, for example through Edge Functions. Today it is the website's job.

## Technical debt

- Two error types are defined in `src/core/errors.ts` but not used yet: `NotFoundError` (`note-not-found`) and `JumpUnavailableError` (`jump-missing`). Use them or remove them.
