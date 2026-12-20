---
title: Update or remove the database setup
description: Run the setup SQL again after a plugin update, give the site a readable key, rebuild a site, or remove the CMS from your database.
draft: false
audience: "[[expert]]"
order: 16
prev: "[[Read your content from a website]]"
next: "[[Turn on debug logging and send a report]]"
date: 2026-12-19
---
One setup script installs the CMS in your database. This guide covers what you do with it after the first install: update it, change the site key, rebuild a site and remove it. Your synced notes and attachments are never touched.

All SQL here runs in the SQL Editor of your Supabase project, as the database owner.

## After a plugin update

When a new plugin version changes the database part, run the setup SQL again:

1. Run **SupaBase CMS: Copy database setup SQL**, or click **Copy setup SQL** under Database in Settings → SupaBase CMS.
2. Paste it into the SQL Editor and run it. If Supabase warns about destructive operations, confirm: the script only drops and rebuilds its own parts.

You don't run the registration SQL again. The script keeps two tables: `cms.sites` (which vaults are sites, with their synced settings) and `cms.route_history` (every address a public note has had, for redirects). It drops and rebuilds everything else, then rebuilds every registered site from the synced files.

To see which version is installed:

```sql
select value from cms.meta where key = 'schema_version';
```

If the script stops with "public.vault_files does not exist", run SupaBase Jump's own database setup first.

## Change the settings

Settings changes need no SQL: the database reads the synced settings file. If `cms_issues` reports `no-settings`, see [[Problem codes]].

## Give the site a readable key

The site key is the `site` column that websites filter on. The first registration uses the vault ID in slug form. To set your own, register the vault again with the key as the second value. The vault ID is shown in Settings → SupaBase CMS under Sync plugin.

```sql
select cms.register_site('<vault id>', 'crumb-co');
```

Registering a vault a second time only updates it; without a second value, the existing key stays. If you change the key, update every website that reads the site ([[Read your content from a website]]).

The call rebuilds the site and returns its number of entries.

## Rebuild a site

The CMS processes each note as SupaBase Jump writes it, so you normally never rebuild by hand. If the views look out of date, rebuild one site from its synced files and settings:

```sql
select cms.reprocess('<vault id>');
```

It returns the number of entries, media notes not counted. The address history is kept, so redirects keep working.

## Remove the CMS

1. Run **Copy database removal SQL**, or click **Copy removal SQL** under Database in the settings.
2. Paste it into the SQL Editor and run it.

It removes the two triggers on `public.vault_files`, the storage read policy `"CMS: media of published content"`, the `cms_*` views and the whole `cms` schema, including the list of sites and the address history. Running it twice does no harm.

What stays:

- SupaBase Jump's tables, its own storage policy, and all your synced notes, attachments and settings.
- Your vault in Obsidian. Remove the plugin there as usual if you no longer want it.

Afterwards, websites that read the views stop working, and every attachment in the bucket is private again. To install the CMS again, follow [[Set up SupaBase CMS]]: setup SQL, then registration SQL. Redirects from before the removal are gone, because the address history was deleted.
