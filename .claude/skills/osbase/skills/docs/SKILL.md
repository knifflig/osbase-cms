---
name: docs
description: How this project (the osbase-cms plugin) writes and updates its documentation - the pages of its own website in vault/pages, in the section Start (Diátaxis tutorials) and the section Docs with its parts How-to (how-to guides), Reference, Explanation (Diátaxis) and Architecture (an arc42 spec for developers, contributors and coding agents), written by a writer agent and checked by two reviewer agents, using an audience ladder, the humanizer pass and a gate that checks the vault and the database. Use this skill whenever someone asks to write, extend, restructure, review or update the docs, the user guide or the architecture docs, add a tutorial, how-to, reference, explanation or architecture page, "document this feature", fix the docs after a change to the plugin, the SQL, the data model, the tests, the environment or the project's rules, or touch anything under vault/pages, even if they do not say "skill", "Diátaxis" or "arc42". Load osbase:cms with it for every CMS fact and for where and how pages are saved. Not for README.md or the posts of Updates (content/posts).
---

# Write the documentation

This skill is about **how** the docs are written: the readers, the sections and parts, the agents and their
loop, the language pass and the gate. It says nothing about what the CMS does or how a page is stored.
For that, load the **`osbase:cms`** skill:

- **Where pages go and how they are saved**: `osbase:cms` → `references/user-guide.md` (the docs' folders
  in the vault, structure and addresses, frontmatter, images, the menu, a complete example, the
  check-and-sync steps).
- **Every fact about the CMS** (folders, settings, properties, commands, publishing, issue codes, the
  database views): `osbase:cms` and its references, which are checked against the code. Where the code
  disagrees with them, the code wins and the writer reports the mismatch, so `osbase:cms` gets fixed.
- **Every fact in Architecture** (layers, modules, data model, SQL, tests, environment, rules): the code
  itself (`src/`, `supabase/`, `tests/`, `scripts/`, `CLAUDE.md`, `package.json`, `vitest.config.ts`).

Read this file completely, then the references when a step says so:

- `references/audience-ladder.md`: the reader levels, the ladder of examples, a typical page plan and
  the outline template. Read before an outline or when deciding where a new page goes.
- `references/page-checklist.md`: the checklist every page passes before it is handed back. Writers and
  reviewers use it.

## What the docs are

The docs are the **pages** of osBase CMS's own website, not files in this repository. The development
vault `./vault` (gitignored, synced from the development Supabase, where the docs live; published at
https://knifflig.github.io/osbase-cms/ once the site is live) is that site's CMS: English only, Multipage content off. `vault/pages/home.md` is the docs' landing page
(`/en`). There are two sections, each a folder note with its pages beside it: **Start**
(`vault/pages/Start/Start.md`, the tutorials) and **Docs** (`vault/pages/Docs/Docs.md`), which nests
four parts, each a folder note in `vault/pages/Docs/<Part>/` with its pages beside it. A new tutorial
goes in `vault/pages/Start/`, a new docs page in the folder of its part (e.g.
`vault/pages/Docs/How-to/`).

The header menu (Settings → Pages → Menus → header) lists Start with the tutorials as sub-items
(filled with Autodiscover), Docs with the four parts as sub-items, then Updates and GitHub. A menu has
only one level of sub-items, so the pages inside the parts are not in the menu: their part's note
lists them, and a new page there needs no menu change. A new tutorial appears in the menu only after
Autodiscover on Start's item (or adding it as a sub-item by hand). Updates (the posts in
`vault/content/posts/`) and the footer pages are part of the site, not of the docs.

| Section / part | Folder | `order` | Type | Reader |
|---|---|---|---|---|
| Start | `pages/Start/` | 1 (top level) | Diátaxis tutorial | beginner |
| How-to | `pages/Docs/How-to/` | 1 (under Docs) | Diátaxis how-to guide | beginner → expert |
| Reference | `pages/Docs/Reference/` | 2 | Diátaxis reference | intermediate–expert |
| Explanation | `pages/Docs/Explanation/` | 3 | Diátaxis explanation | expert-leaning, plain |
| Architecture | `pages/Docs/Architecture/` | 4 | arc42, one page per chapter | developer (contributors, coding agents) |

`pages/Docs/Docs.md` (`order` 2 at the top level) only introduces and links the four parts.

The vault has no example content. All example usage (Crumb & Co, a baking blog by Mia Baker) exists
only inside the pages, as code blocks and screenshots.

## Principles

**One reader per page, revealed step by step.** Start, How-to, Reference and Explanation serve non-technical users,
intermediate learners and experts; Architecture serves developers. Each page has one intended reader,
recorded in the outline (pages have no `audience` property). Beginners get the least text, the fewest
steps and no code; each later page reveals more features through a larger, more complete example, up to
a full site read from a website. Later pages link back instead of repeating. Details:
`references/audience-ladder.md`.

**Diátaxis, one type per page** in Start, How-to, Reference and Explanation. Use the vendored skill
`.claude/skills/osbase/skills/diataxis/` and its reference file for the type: tutorials, how-to guides,
reference, explanation. Never mix types on a page; move the other material to its own page and link it.

**arc42 for Architecture.** One page per arc42 chapter, in arc42's order: Introduction and goals,
Constraints, Context and scope, Solution strategy, Building block view, Runtime view, Deployment view,
Crosscutting concepts, Architecture decisions, Quality requirements, Risks and technical debt, Glossary.
Each page does its chapter's job and nothing else. It describes the code as it is now; the code wins
over the page.

**Natural language.** Every page goes through the vendored `.claude/skills/osbase/skills/humanizer/` skill before
review and again in the final pass. Plain, short sentences, international English, no marketing words.
User pages speak to the reader in the second person; Architecture pages may describe the system in the
third person. The page opens with one or two sentences saying what the reader gets.

**Facts from the source, never from memory.** Command names, settings, properties, folders, view and
column names and issue codes come from `osbase:cms` (and through it from the code); architecture facts
from the code. A page that names something the code does not have is wrong, however plausible it
sounds. Examples shown to the reader are themselves valid CMS notes for the folder they name.

**The pages are CMS notes.** They are saved and structured exactly as `osbase:cms` →
`references/user-guide.md` says; the docs are only done when the CMS itself accepts them (the gate).

## The skill owns Architecture

Architecture replaces the former `docs/architecture.md`, `docs/schema.md` and `docs/development.md`.
Keep it current: when a change touches any of these, update the Architecture pages through the same
writer/reviewer loop, in the same piece of work as the change.

| The change touches | Update at least |
|---|---|
| Layers, folders, modules, what imports what | Building block view, Solution strategy |
| A flow (sync, `cms.process_file`, `cms.rebuild`, a command) | Runtime view |
| The data model: tables, views, properties, settings, issue codes | Building block view, Crosscutting concepts, the matching Reference pages |
| Tests, coverage thresholds | Quality requirements |
| The development vault or database, scripts, CI, release | Deployment view |
| Logging, errors, shared rules | Crosscutting concepts |
| A rule in `CLAUDE.md`, a design decision or its trade-off | Constraints, Architecture decisions |
| A new risk, a known gap, a workaround | Risks and technical debt |
| A new term | Glossary |

## The agents

The orchestrator (the main session) runs the process with three agents defined in `.claude/skills/osbase/agents/`:

| Agent | Job |
|---|---|
| `osbase:writer` | Writes or revises the pages it is given; applies reviewer findings. |
| `osbase:audience` | Fit for the intended reader, voice and natural language (humanizer patterns). |
| `osbase:lean` | Understandability, leanness, one Diátaxis type or arc42 chapter, correctness against `osbase:cms` and the code. |

Agent files are loaded only at session start. If a type is not available by name, start a
general-purpose subagent and tell it: "Read `.claude/skills/osbase/agents/<name>.md` first and follow it as your
instructions." Give each run the exact page list (path, title, type, intended reader, order, what it
covers); the agents know nothing else.

Reviewers never edit. They reply per page with concrete edits, or "clear".

## The process

### 1. Outline

The orchestrator (or one writer run) maps every page in a table: path, title, type (Diátaxis type or
arc42 chapter), intended reader, order, what it covers, which features it reveals. Use the template in
`references/audience-ladder.md`. Check the ladder: each step up adds features and a bigger example;
nothing beginner-level needs a later page. Check every feature in the outline against `osbase:cms`, so
no page is planned for something the CMS does not do. The orchestrator approves the outline before
anything is written.

### 2. Scaffold

Create the landing page, the section and part notes and a stub for every page with complete frontmatter as
`osbase:cms` → `references/user-guide.md` describes, and a one-line body. Then every link resolves from
the start and the writer runs only fill bodies.

### 3. Write and review, one section or part at a time

For each of Start, How-to, Reference, Explanation and Architecture:

1. One `osbase:writer` run writes its pages and applies the humanizer.
2. Both reviewers run **in parallel** on those pages.
3. The writer applies the findings.
4. Repeat steps 2–3 at most once more (two review rounds). Done when both reviewers reply "clear". If they
   still disagree after two rounds, the orchestrator decides and records why.

They can run in parallel when their pages do not link forward into unfinished pages' content.

### 4. Screenshots

Writers do not invent images. They list each screenshot they need: file name, what it shows, alt text,
and the page that embeds it. The orchestrator captures them in the session's example vault Crumb & Co (`node
scripts/dev-vault.mjs status` to check it runs; screenshots through the session's DevTools port, `devtoolsPort` in
`.setup-state/session.json`), never in `./vault`, and saves them into `vault/pages/_attachments/`. A beginner step that means a click gets a screenshot. If a screenshot needs
example notes the example lacks, create them for the capture only and trash them afterwards.

### 5. Final pass

One writer run over all docs: links, `order` within each section and part, consistent terms, the humanizer
again. Then one review round by both reviewers over all docs, findings applied.

### 6. Gate

The work is done only when all of these hold, run as `osbase:cms` → `references/user-guide.md` section
"After writing" describes:

1. **Check all content** in the development vault lists no problem anywhere in the vault.
2. After a sync, in the development database: `cms_issues` has no rows at all; `cms_entries` lists every
   page with the expected `path`, `parent` and `position`; `cms_menus` for `header` lists Start, Docs,
   Updates, GitHub (depth 0), with the tutorials below Start and How-to, Reference, Explanation,
   Architecture below Docs (depth 1).

Report the gate's results, not just "done". If a step cannot run (Obsidian or the database not
reachable), say which and why; never report the gate as passed without it.

## Updating the docs later

When a feature or the code changes:

1. Read what changed in `osbase:cms` (or in the code, if the skill is behind: then fix `osbase:cms`
   first or report it).
2. Find the affected pages by type: reference first (properties, commands, settings, views, issue
   codes), then the how-tos and tutorials that use the feature, then explanation, then Architecture (the
   table above). `osbase:cms` → `references/docs/` shows the current pages.
3. Add a how-to only if the change creates a real new task; otherwise extend existing pages. Place any
   new page on the audience ladder, save it in its part's folder (or `pages/Start/` for a tutorial), and
   fix `order` in that folder around it.
4. Run the same loop on just those pages: writer, both reviewers in parallel, at most two rounds.
5. Run the gate.
