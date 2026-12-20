---
title: Schedule a post
description: Publish a post at a set time and hide it again after a date, with the date and expires properties.
draft: false
audience: "[[intermediate]]"
order: 4
prev: "[[Check your notes for problems]]"
next: "[[Keep a note for signed-in readers]]"
date: 2026-12-19
---
Write a post now and let it go online later, or take it offline on a set date. The same works for pages.

## Publish later

1. Set **date** to the moment the post should appear.
2. Untick **draft**.
3. Let SupaBase Jump sync.

`content/posts/Bake the loaf.md`:

```markdown
---
title: Bake the loaf
description: Shape the dough, let it rise overnight and bake it in a hot pot for a crisp crust.
date: 2027-01-08T07:00
draft: false
---
Heat the oven and the pot to 250 °C.
```

The post stays hidden until that time and then appears by itself. You don't need to keep Obsidian open or sync again. [[What is public and when]] explains how.

A date carries no time zone, and on a standard Supabase project the database reads every time as UTC. Write the time in UTC: to publish at 08:00 Berlin time in winter, write `07:00`.

A new note starts with your computer's local time as its date. If you live east of UTC, for example in Berlin, a note you publish right away goes online one or two hours later. Set **date** an hour or two earlier if it should go online at once.

## Hide later

If a post only matters until a certain date, for example a class or a sale, set **expires**. The post disappears at that time.

`content/posts/Bread class in January.md`:

```markdown
---
title: Bread class in January
description: Join our sourdough class on 30 January. Bring an apron; we bring the flour, the starter and the coffee.
date: 2026-12-19T09:00
expires: 2027-01-31T00:00
draft: false
---
Sign up by email.
```

A new note does not have **expires**. Add it with **Add property** below the properties.

## Check your dates

Write dates as `YYYY-MM-DD`, optionally with a time such as `T07:00`, and without a time zone. A value that is not a date is reported as `bad-date`. Run **SupaBase CMS: Set property types** once, so Obsidian shows the right editor for each property: a date picker for **date** and **expires** that writes this form for you ([[Use the dashboard and complementary plugins]]).

To see what is waiting to go online, open the **Scheduled** view of the [[Use the dashboard and complementary plugins|dashboard]]. All date properties, **updated** included, are listed in [[Properties]].
