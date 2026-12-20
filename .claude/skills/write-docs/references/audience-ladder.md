# Audience ladder and page plan

The docs serve four readers at once. They do that by writing each page for one reader and by revealing
features in a fixed order, so a non-technical reader can stop after the first tutorials with a working
site, an expert finds the full picture further on without wading through basics, and a developer finds
how the plugin and the SQL are built in Architecture.

The levels are writing guidance. Pages carry no `audience` property; the outline records each page's
intended reader, and the reviewers check the page against it.

Feature names below are pointers; what each feature does and how it is written is in `osbase-cms`.

## The levels

| Level | Reader | Page rules |
|---|---|---|
| beginner | Uses Obsidian, has never touched a database or code. | One goal per page. About five steps at most. No SQL, no code the reader must understand (a block to copy and paste is fine, with one sentence saying what it does). A screenshot wherever a click is meant. Every new term shown or said in a few plain words the first time. No choices the reader cannot judge: pick one path for them. Shortest page that still works. |
| intermediate | Has published a post, is comfortable with properties and folders. | Several features per page, one realistic task. May show frontmatter in full, the settings tab in detail, and a short SQL snippet with its purpose. Links back to beginner pages instead of re-explaining them. |
| expert | Builds the website, runs Supabase, reads SQL and JavaScript. | Complete, holistic examples. Database views, queries, storage, redirects, issues, the design and its trade-offs. Assumes the earlier pages; links to reference for detail. |
| developer | Changes the plugin or the SQL: a contributor or a coding agent. | Architecture only. The system as built: layers, modules, data model, flows, tests, environment, rules and decisions, with file paths and code where they help. Assumes the user sections; links to Reference for names and values instead of repeating them. |

A term is explained once, at the lowest level where it appears; later pages link to that page or to
the reference. Architecture's Glossary collects the developer terms.

## The ladder of examples

Each rung reveals more features through a larger example. A user page sits on one rung and uses only
features from its rung and the rungs below.

1. **One note** (beginner): a post in the posts folder with title, description, date, draft off. Sync,
   see it published.
2. **A few notes** (beginner): pages and a home page in the pages folder, the website's title and the
   header menu (its items set in the settings), an image with alt text.
3. **Structured content** (intermediate): collections and their entries (authors, categories), link
   properties, tags, nested pages (folder notes or `up`), cover images, media notes, **Check all
   content**, the dashboard.
4. **Your own structure** (intermediate): a new content base, a new collection with its own properties,
   a link property that points to it (e.g. an audience), the optional feature Multipage content for a
   book or a series.
5. **Publishing over time** (intermediate): scheduled notes (`date` in the future), `expires`, drafts,
   renames and `aliases` becoming redirects, `updated`.
6. **Several languages** (intermediate–expert): languages in the settings, `lang`, `translationOf`,
   addresses with a language prefix, menus in every language.
7. **A complete site read by a website** (expert): everything above in one example site, read with the
   anon key from the `cms_*` views; images through Storage; `cms_issues` for the owner.
8. **How it is built** (developer): Architecture, the arc42 chapters in their order.

Use one consistent example site across all user pages (Crumb & Co, a baking blog by Mia Baker: same
author, categories and post names), so each rung extends the previous one instead of starting over. It
exists only in code blocks and screenshots, never as notes in the vault.

## Typical page plan

A starting point, not a fixed list; the outline decides. Pages in each section or part in reading
order. Start is `pages/Start/`; the other four are parts of Docs, in `pages/Docs/<Part>/`.

| Section / part | Pages | Reader |
|---|---|---|
| Start (tutorials) | Set up osBase CMS (plugin, SupaBase Jump with settings sync, database in a few copy-paste steps); Publish your first post; Add pages and a menu | beginner |
| How-to (how-to guides) | Add an image; Unpublish or delete a note; Check your notes for problems; Schedule a post; Add authors and categories; Add your own content base or collection; Link notes to your own collection; Write a multipage book; Translate your site; Rename a note without breaking links; Read your content from a website; Update or remove the database setup | beginner → expert, in that order |
| Reference | Folders and settings; Properties; Commands; Database views; Problem codes | intermediate–expert |
| Explanation | How notes become a website; Addresses, links and redirects; What is public and when; Images and privacy; Why only registered folders and properties count | expert-leaning, plain |
| Architecture | Introduction and goals; Constraints; Context and scope; Solution strategy; Building block view; Runtime view; Deployment view; Crosscutting concepts; Architecture decisions; Quality requirements; Risks and technical debt; Glossary | developer |

## Outline template

The outline is a table the orchestrator approves before writing starts:

| Path | Title | Type | Reader | Order | Covers | Reveals |
|---|---|---|---|---|---|---|
| `pages/Start/Publish your first post.md` | Publish your first post | tutorial | beginner | 2 | Create a post, publish it, see it in Supabase | **New note in…**, `title`, `description`, `date`, `draft`, sync |
| `pages/Docs/Architecture/Runtime view.md` | Runtime view | arc42 6 | developer | 6 | A note from save to `cms_entries` | `cms.process_file`, `cms.rebuild` |

Check before approving: every rung is covered; no beginner page depends on a later page; each feature is
revealed once and linked afterwards; every feature exists in `osbase-cms`; every arc42 chapter has its
page; titles are unique note names of at most 60 characters.
