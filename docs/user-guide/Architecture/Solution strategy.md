---
title: Solution strategy
description: The few ideas the design of SupaBase CMS rests on, and which quality goal each one serves.
draft: false
order: 4
---
This page gives the main ideas behind SupaBase CMS in one place. Each idea is explained in full in [[Architecture decisions]].

| Idea | How | Serves |
|---|---|---|
| Derive the content model in SQL | A trigger on `public.vault_files` processes every synced file. The plugin makes no network calls and holds no credentials. Notes edited on a device without this plugin are processed too. | Reliable sync, easy install |
| The settings are the configuration | The database reads the synced `data.json`; no settings live in notes. Menus are explicit lists of items there, not folders or a property. A changed settings file reprocesses the site. | One model on both sides |
| The same rules twice | `normalizeSettings`, `locate` and `valueFits` (and the slug, link and conflict copy rules) exist in `src/core` and as `cms.normalize_config`, `cms.locate` and `cms.value_fits`. Shared fixtures keep both sides equal. The plugin checks notes offline; the database never depends on the plugin. | One model on both sides |
| Only what is registered is processed | Anything else stays private, so the CMS never has to guess what a note or property means. | Correctness of what is public |
| One setup script, one removal script | Everything derived from notes is dropped and rebuilt on every run, so an update is "run it again". | Easy to install and remove |
| Private schema, public views | Tables live in the schema `cms`; websites read `public.cms_*` views that are `security_invoker`, so row level security on the tables decides. | Correctness of what is public, easy install |
| The website API is views plus SQL functions | Read with supabase-js, versioned with `cms_api_version()` and pinned by a contract test. No Edge Functions. | Stable website API, easy install |
| Access through two functions | `cms.can_edit(site)` and `cms.is_member(site)`. Every policy asks them. | Correctness of what is public, maintainability |
| Media stay in SupaBase Jump's private bucket | One read policy opens a file while content the reader may read uses it. | Correctness of what is public |
| Processing never fails | Every problem is a row in `cms.issues`. | Reliable sync |
| A functional core with adapters | `src/core` is pure TypeScript, the mirror of `cms.sql`; Obsidian's and SupaBase Jump's unofficial APIs sit in a few files in `src/adapters`. | Maintainability |
| Typed errors, one error boundary | Every user action runs through `runAction`. | Maintainability |
| Logging with LogTape | A synced log file that the database reads into `cms.logs`. | Maintainability |
| Use what exists | Obsidian Bases (and Bases CMS where enabled) for the dashboard, declarative settings for the settings tab, monkey-around for the one wrapped Obsidian method, Pretty Properties' and Front Matter Title's property names, pgTAP and Supabase's own Postgres image for the database tests. | Maintainability |
