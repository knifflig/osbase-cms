---
title: Turn on debug logging and send a report
description: When Supabase CMS does not do what you expect, read its Log tab, record more in debug mode, and copy a debug report for a bug report.
date: 2026-12-20
draft: false
audience: "[[intermediate]]"
order: 17
prev: "[[Update or remove the database setup]]"
---
Use this guide when something in Supabase CMS does not work and the alert the plugin shows does not tell you enough. Look in the Log tab first. If that does not explain it, turn on debug mode, repeat what went wrong, and copy a report you can paste into a bug report.

## Look in the Log tab

1. Run **Supabase CMS: Open log** from the command palette. On desktop you can also click the counter in the status bar, such as `CMS: 2 ⚠`, which counts new warnings and errors.
2. Read the latest records in the tab in the right sidebar. A note path in a record opens the note, and **Details** shows more about the record.

![[log-tab.png|The Supabase CMS log tab with the level and area filters, the copy and trash icons, a Warning that SupaBase Jump is not enabled, and a Debug record with its Details closed]]

Often the warning says what to fix, such as `SupaBase Jump is not enabled; the database gets no notes or settings.` The tab is described in [[Commands]].

## Turn on debug mode

1. Open **Settings → Supabase CMS** and click **Logging**.
2. Turn on **Debug mode**. The fields **Log file**, **Log tab**, **Developer console** and the list **Areas** appear.

![[logging-settings.png|The Logging page of the Supabase CMS settings with Debug mode on, Log file set to Debug, Log tab set to Debug, Developer console set to Debug, and the list Areas below]]

In debug mode the Log tab also lists Info and Debug records, so you can watch what the plugin does. The debug report gets records of every level, whatever the other fields say. You can leave the fields as they are. Each field is described in [[Folders and settings]].

## Repeat the problem

Do again what went wrong: run the command, change the setting, or open the note.

## Copy the debug report

1. Run **Supabase CMS: Copy debug report** from the command palette, or click **Copy debug report** at the bottom of the Logging page. The report holds only the records since the plugin started, up to the latest 500, so copy it soon after you repeat the problem and before you restart Obsidian.
2. Paste the report into your bug report on [GitHub](https://github.com/knifflig/obsidian-supabase-cms/issues). Add what you did and what you expected to happen.

The report holds no keys, tokens or passwords. It does hold the names of your folders, content bases and collections, and its log messages can name your notes. Read it before you share it, and remove anything you want to keep private. [[Commands]] lists what each line of the report contains.

## Find records the report does not have

Records from before the plugin last started are in the log files in your vault, in `.obsidian/plugins/supabase-cms/logs/`. Obsidian's file explorer does not show the `.obsidian` folder, so open it in your system's file manager.

If SupaBase Jump's **Sync settings, themes and plugins** is on, the records are also in the view `cms_logs` of your database. To see the latest 50, newest first, run this in the SQL Editor of your Supabase project:

```sql
select ts, level, category, message from cms_logs order by ts desc limit 50;
```

[[Folders and settings]] says how long the files and rows are kept, and [[Database views]] lists the columns of `cms_logs`.

## Turn debug mode off again

When you have solved the problem or sent the report, open **Settings → Supabase CMS → Logging** and turn off **Debug mode**. In debug mode the log files grow quickly, and every one of them syncs to your database. With debug mode off, the plugin writes only warnings and errors to the log file.
