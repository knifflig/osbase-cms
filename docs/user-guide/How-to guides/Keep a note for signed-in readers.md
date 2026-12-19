---
title: Keep a note for signed-in readers
description: "Keep a published note for signed-in readers with access: members, and decide who can sign in to read it."
date: 2026-12-19
draft: false
audience: "[[intermediate]]"
order: 5
prev: "[[Schedule a post]]"
next: "[[Add authors, categories and tags]]"
---
Some notes are only for the people you let in, such as the recipe Mia gives her bread class. If you set **access** to `members` on a published note, only readers who have signed in to your website can read it.

## Mark the note

1. Open the post or page. Below its properties, click **Add property**, name it `access` and type `members`. **access** takes only `public` (the default) and `members`. Any other value, such as `member`, is reported as `bad-value`, and the note is kept for members only until you fix it.
2. Untick **draft** as usual. A members-only note follows the same publishing rules as any other, so [[Schedule a post]] works for it too.
3. Let SupaBase Jump sync.

`content/posts/Country loaf for the bread class.md`:

```markdown
---
title: Country loaf for the bread class
description: The full recipe from the January bread class, with the timings for the levain, the bulk rise and the overnight proof.
date: 2026-12-19T09:00
draft: false
access: members
---
Mix the levain the evening before you bake.

![[country-loaf-crumb.jpg|A sliced country loaf with an open crumb]]
```

To make the note public again, delete **access** or set it to `public`. Entries of a collection, such as an author, can be members-only in the same way.

## Check the result

After the sync, open `cms_entries` in the Supabase Table Editor: the note's row has `access` `members`.

On your website, a visitor who is not signed in and opens `/en/posts/country-loaf-for-the-bread-class` is asked to sign in. For them the note is missing from lists and menus, its images can't be downloaded, and links to it show as plain text. Signed-in members read it like any public note. Supabase can also sign visitors in without an account, as anonymous guests. They are not members. [[What is public and when]] explains the difference between published, public and members only.

## What your website needs

Your website can show members-only notes only if it has these three things. If someone else builds your website, pass this list on to them.

- A sign-in page that uses Supabase Auth, the part of Supabase that manages user accounts and sign-ins.
- Pages that the server makes each time someone opens them, reading your content as that signed-in visitor. A website built ahead of time reads as a visitor who is not signed in, so it never contains members-only notes.
- A way to send visitors to the sign-in page when a note needs it.

[[Read your content from a website]] shows the code, in its section on signed-in readers.

## Decide who can sign up

Every account in your Supabase project counts as a member, except anonymous sign-ins. So your members are the accounts in the **Users** list under **Authentication** in your Supabase project, apart from anonymous ones. You control that list in Supabase, not in Obsidian:

- If anyone may read after creating an account, leave sign-ups open.
- If only people you choose may read, such as the students of a class, turn off new sign-ups in the Authentication settings of your Supabase project, and invite each reader from the **Users** list.

Every member reads every members-only note of your site. You can't yet give a note to one group only, such as one class per recipe. The [Supabase Auth documentation](https://supabase.com/docs/guides/auth) describes sign-ups and invitations.
