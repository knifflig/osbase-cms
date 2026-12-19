---
name: write-docs
description: How this project (the obsidian-supabase-cms plugin) writes and updates its user documentation - a multipage book for beginners to experts, written by a doc-writer agent and checked by two reviewer agents, using Diátaxis, an audience ladder, the humanizer pass and a gate that checks, syncs and copies the result to docs/user-guide. Use this skill whenever someone asks to write, extend, restructure, review or update the plugin's user docs or user guide, add a tutorial, how-to, reference or explanation page, "document this feature for users", fix the docs after a change to the plugin, or touch anything under vault/content/posts/obsidian-supabase-cms or docs/user-guide, even if they do not say "skill" or "Diátaxis". Load obase-cms with it for every CMS fact and for where and how pages are saved. Not for the developer docs (docs/*.md, README.md).
---

# Write the user documentation

This skill is about **how** the docs are written: the reader levels, the Diátaxis types, the agents and
their loop, the language pass and the gate. It says nothing about what the CMS does or how a page is
stored. For that, load the **`obase-cms`** skill:

- **Where pages go and how they are saved**: `obase-cms` → `references/user-guide.md` (the book's folder
  in the vault, structure, frontmatter, images, menu entry, a complete example, the check-sync-copy
  steps).
- **Every fact about the CMS** (folders, settings, properties, commands, publishing, issue codes, the
  database views): `obase-cms` and its references, which are checked against the code. Where the code
  disagrees with them, the code wins and the writer reports the mismatch, so `obase-cms` gets fixed.

Read this file completely, then the references when a step says so:

- `references/audience-ladder.md`: the three audience levels, the ladder of examples, a typical page
  plan and the outline template. Read before an outline or when deciding where a new page goes.
- `references/page-checklist.md`: the checklist every page passes before it is handed back. Writers and
  reviewers use it.

## Principles

**One audience at a time, revealed step by step.** The book serves non-technical users, intermediate
learners and experts. Every page has one `audience` level. Beginners get the least text, the fewest
steps and no code; each later page reveals more features through a larger, more complete example, up to
a full site read from a website. Later pages link back instead of repeating. Details:
`references/audience-ladder.md`.

**Diátaxis, one type per page.** Use the vendored skill `.claude/skills/writing-documentation/` and its
reference file for the type: tutorials, how-to guides, reference, explanation. Never mix types on a page;
move the other material to its own page and link it. Tutorials and the first how-tos are beginner,
reference is intermediate to expert, explanation is expert-leaning but plain.

**Natural language.** Every page goes through the vendored `.claude/skills/humanizer/` skill before
review and again in the final pass. Second person, plain, short sentences, international English, no
marketing words. The page opens with one or two sentences saying what the reader gets.

**Facts from the source, never from memory.** Command names, settings, properties, folders, view and
column names and issue codes come from `obase-cms` (and through it from the code). A page that names
something the code does not have is wrong, however plausible it sounds. Examples shown to the reader
are themselves valid CMS notes for the folder they name.

**The pages are CMS notes.** They are saved and structured exactly as `obase-cms` →
`references/user-guide.md` says; the book is only done when the CMS itself accepts it (the gate).

## The agents

The orchestrator (the main session) runs the process with three agents defined in `.claude/agents/`:

| Agent | Job |
|---|---|
| `doc-writer` | Writes or revises the pages it is given; applies reviewer findings. |
| `doc-reviewer-audience` | Audience fit, voice and natural language (humanizer patterns). |
| `doc-reviewer-lean` | Understandability, leanness, one Diátaxis type, correctness against `obase-cms` and the code. |

Agent files are loaded only at session start. If a type is not available by name, start a
general-purpose subagent and tell it: "Read `.claude/agents/<name>.md` first and follow it as your
instructions." Give each run the exact page list (path, title, type, audience, order, what it covers);
the agents know nothing else.

Reviewers never edit. They reply per page with concrete edits, or "clear".

## The process

### 1. Outline

The orchestrator (or one writer run) maps every page in a table: path, title, Diátaxis type, audience,
order, what it covers, which features it reveals. Use the template in `references/audience-ladder.md`.
Check the ladder: each step up adds features and a bigger example; nothing beginner-level needs a later
page. Check every feature in the outline against `obase-cms`, so no page is planned for something the
CMS does not do. The orchestrator approves the outline before anything is written.

### 2. Scaffold

Create the start page, the section pages (folder notes) and a stub for every page with complete frontmatter as
`obase-cms` → `references/user-guide.md` describes, and a one-line body. Then every link resolves from
the start and the writer runs only fill bodies.

### 3. Write and review, one section at a time

For each section (Tutorials, How-to guides, Reference, Explanation):

1. One `doc-writer` run writes the section's pages and applies the humanizer.
2. Both reviewers run **in parallel** on those pages.
3. The writer applies the findings.
4. Repeat steps 2–3 at most once more (two review rounds). Done when both reviewers reply "clear". If they
   still disagree after two rounds, the orchestrator decides and records why.

Sections can run in parallel when their pages do not link forward into unfinished pages' content.

### 4. Screenshots

Writers do not invent images. They list each screenshot they need: file name, what it shows, alt text,
and the page that embeds it. The orchestrator captures them from the development Obsidian (`node
scripts/dev-vault.mjs status` to check it runs; screenshots through the DevTools port 9333) into the
book's images folder (see `obase-cms` → `references/user-guide.md`). A beginner step that means a click
gets a screenshot.

### 5. Final pass

One writer run over the whole book: links, `order`, the `prev`/`next` chain, consistent terms, the menu
entry, the humanizer again. Then one review round by both reviewers over the whole book, findings applied.

### 6. Gate

The work is done only when all of these hold, run as `obase-cms` → `references/user-guide.md` section
"After writing" describes:

1. **Check all content** in the development vault lists no problem in the book folder.
2. After a sync, `cms_issues` in the development database has no rows for the book folder, and
   `cms_entries` lists every page with the expected `path`, `parent`, `position`, `prev` and `next`;
   `cms_menus` lists the book's menu item.
3. `node scripts/sync-docs.mjs` has copied the book to `docs/user-guide`, and `node scripts/sync-docs.mjs
   --check` reports that the copies match.

Report the gate's results, not just "done". If a step cannot run (Obsidian or the database not
reachable), say which and why; never report the gate as passed without it.

## Updating the docs later

When a feature changes or is added:

1. Read what changed in `obase-cms` (or in the code, if the skill is behind: then fix `obase-cms`
   first or report it).
2. Find the affected pages by type, reference first (properties, commands, settings, views, issue
   codes), then the how-tos and tutorials that use the feature, then explanation. `obase-cms` →
   `references/docs/` shows the current pages.
3. Add a how-to only if the change creates a real new task; otherwise extend existing pages. Place any
   new page on the audience ladder and fix `order` and the `prev`/`next` chain around it.
4. Run the same loop on just those pages: writer, both reviewers in parallel, at most two rounds.
5. Run the gate, including `node scripts/sync-docs.mjs`.
