# Development

## Setup

```bash
scripts/setup.sh
```

The same script runs on a developer's machine and in Claude Code cloud sessions (`.claude/settings.json` starts it with every session). It is repeatable and asks nothing. It:

1. loads `.env` if there is one,
2. checks Node.js (20.9 or newer; CI uses the version in `.nvmrc`) and runs `npm ci` when `package-lock.json` changed,
3. provides the Coder CLI for the dev stack: the `coder` on `PATH` if it matches the server (2.40), else the pinned release from GitHub, checksum-verified, into `.setup-state/bin`,
4. writes `.env.local` (mode 600): the dev stack's Supabase URL and key, read from the workspace over `coder ssh` when they are not set yet, and a `FLAGS_SECRET`,
5. checks the Supabase connection,
6. with `SETUP_E2E=1`, installs Playwright's Chromium and the Chrome that `agent-browser` drives,
7. in a Claude Code session, puts `node_modules/.bin` on the agent's `PATH` (so `agent-browser`, `next` and `playwright` run directly).

Without this project's Coder dev stack, put the Supabase URL, key and `CMS_SITE` into `.env.local` yourself ([Content from the CMS](#content-from-the-cms)), or build from the test content with `CMS_SOURCE=fixture`.

### Coder login (this project's dev stack)

`scripts/coder` is the Coder CLI with a configuration of its own in `.setup-state/coder` (file storage, no keyring): it never touches your global Coder login.

- Local machine: `scripts/coder login` once (browser), then `scripts/devstack.sh env` or `scripts/setup.sh`.
- Claude Code cloud environment: set `CODER_SESSION_TOKEN` (a token from https://coder.zehe-gbr.de, Account > Tokens) as an environment variable, and allow these hosts in the network settings: `coder.zehe-gbr.de`, `*.coder.zehe-gbr.de` (the Supabase API and the site's port URL), `github.com` and `objects.githubusercontent.com` (Coder CLI download), `registry.npmjs.org`.

## Dev stack

The dev stack is the Coder workspace `osbase-cms-dev` (template `dev-stack`; `DEVSTACK_WORKSPACE` picks another): a Supabase that SupaBase Jump syncs the test vault into. Its API is public at `https://api--main--osbase-cms-dev--<owner>.coder.zehe-gbr.de`. Its loader runs SupaBase Jump's repository, so the site is brought there by `scripts/devstack.sh`, onto port 3000, without a push:

| Command                                                |                                                                                                    |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `scripts/devstack.sh env`                              | Write the workspace's Supabase URL and key, and the CMS site, into `.env.local`.                   |
| `scripts/devstack.sh functions`                        | Install `supabase/functions/*` in the workspace's edge runtime and check that `cms-media` answers. |
| `scripts/devstack.sh deploy`                           | Build the static site here, copy `out/` into the workspace, serve it on port 3000.                 |
| `scripts/devstack.sh deploy --server`                  | Copy the working tree, `npm ci`, build and `next start` there (with `CMS_SITE`).                   |
| `scripts/devstack.sh url` / `status` / `logs` / `stop` | The site's address (owner only, needs a Coder login in the browser), state, log, stop.             |
| `scripts/devstack.sh remove`                           | With `DEVSTACK_SESSION`: stop and delete the session's site, free its port.                        |

With `DEVSTACK_SESSION=<id>` every command works on that development session's own site (`~/sessions/<id>/` in the workspace, a port of its own from `SITE_PORTS`, default 3100-3199, kept in `~/sessions/ports`), so the sites of several branches run side by side. The parent repository's `scripts/session.sh` sets it. It deploys again only when `docs/` changed or the site is not running (`--redeploy` forces it).

`deploy` runs `functions` first, because the workspace's loader refills `~/.functions` (the edge runtime's folder) on restart and sync. The runtime needs a `main` router and the workspace has none, so `functions` installs `scripts/devstack/functions-main.ts` as one. It checks JWTs for every function except `cms-media`, which gets no secrets.

Coding agents: the ZeheGBR MCP connector's `supabase_*` tools point at `osbase-cms-dev`; check `supabase_get_project_url` first.

## Commands

|                                                 |                                                                                                                                                    |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                   | Development server (static mode semantics; `SITE_MODE=server npm run dev` for server mode).                                                        |
| `npm run build`                                 | Static site into `out/`. `SITE_MODE=server npm run build && npm start` for server mode.                                                            |
| `npm run check:connection`                      | Is Supabase reachable, is the key accepted.                                                                                                        |
| `npm run lint`, `npm run typecheck`, `npm test` | ESLint, TypeScript, Vitest (unit tests next to the code, `*.test.ts`; they run with `CMS_SOURCE=fixture`, so they need no CMS settings).           |
| `npm run format`, `npm run format:check`        | Prettier (with Tailwind class sorting) writes or checks the formatting.                                                                            |
| `npm run lint:design`                           | Impeccable's design detector on `app/` and `components/` (source rules; the `verify-ui` skill also scans the rendered pages).                      |
| `npm run test:e2e`                              | Playwright against the built site (`SITE_MODE` decides static or server).                                                                          |
| `scripts/checks.sh`                             | Everything CI runs. The builds and tests read the [test content](#content-from-the-cms) in `e2e/fixtures/cms/`.                                    |
| `bash scripts/tests/test-setup.sh`              | `setup.sh` and `devstack.sh env` offline, with stand-ins for npm and coder.                                                                        |
| `bash scripts/tests/test-guard.sh`              | The agent guard: which tool calls it denies and which it lets through.                                                                             |
| `scripts/skills.sh list` / `check` / `licenses` | The agent skills, their sources and pinned commits; `check` validates them; `licenses` fetches the source licenses into `.claude/skill-licenses/`. |

## Content from the CMS

The site reads its content through the CMS's public read API: the `cms_*` views and the `cms_resolve` function of [obsidian-supabase-cms](https://github.com/knifflig/obsidian-supabase-cms) (its `docs/schema.md`, "Database surface", explains entries, content bases and collections). It uses the publishable key and reads only through `lib/cms/`.

Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `CMS_SITE` in `.env.local` (on this project's dev stack, `scripts/devstack.sh env` does it). `npm run check:connection` shows whether the key is accepted.

| Variable                    | Meaning                                                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CMS_SITE`                  | The site key in the CMS (`cms_site.site`).                                                                                                                                                                    |
| `CMS_SOURCE`                | `supabase` (default) reads the CMS. `fixture` builds from a JSON file with a site's public content instead. Then the Supabase variables are optional. For the tests and offline builds, never for production. |
| `CMS_FIXTURE`               | The JSON file for `fixture`. Default: `e2e/fixtures/cms/demo.json`, the test content.                                                                                                                         |
| `SITE_TIME_ZONE`            | Time zone of dates on the pages (default `UTC`).                                                                                                                                                              |
| `NEXT_PUBLIC_CMS_MEDIA_URL` | The `cms-media` edge function's address, if it is not `<NEXT_PUBLIC_SUPABASE_URL>/functions/v1/cms-media` ([Images](deploy.md#images)). Read at build time.                                                   |

- The site is written for version 2 of the CMS's read API (`CMS_API_MAJOR` in `lib/cms/types.ts`). Every build asks the CMS for its version (`cms_api_version()`) and fails on another major version; a fixture build checks the file's `api_version` the same way.
- Static mode shows new content after the next build. Server mode shows it after a few minutes without a build (`cacheLife("minutes")` in `lib/cms/cache.server.ts`).
- The CMS has two menus (`cms_menus`), `header` and `footer` (`HEADER_MENU`, `FOOTER_MENU` in `lib/cms/menu.ts`); the CMS allows one level of sub-items. The header shows `header` with its sub-items. The footer shows `footer` in one row, each sub-item after its item, then the site's profile links (`cms_site.links`) as icon links; a GitHub link is left out while the template's star button (flag `template-link`) shows the GitHub mark. In the CMS, add the imprint (legal notice) and the privacy policy to the `footer` menu. A menu item that leads to a page in another language (`cms_menus.target_lang`) gets `hreflang`.
- The header shows the site's logo (`cms_site.logo`, a `cms_media` key; see [Images](#images)) before the site title; both link to the language's home. If `cms_site.logo_wordmark` is true and the logo is an image, the image already shows the site name, so the title is left out. The image's alt text then names the link: `logo_alt`, else `logo_name` (the name the logo shows), else the title. When that logo is the osBase CMS brand kit's `wordmark.svg`, the dark theme shows the kit's dark wordmark instead (`components/site/brand/wordmark-dark.svg`), because the CMS has one logo for both themes.
- The home page opens with `HomeHero` (`components/site/home-hero.tsx`): the page's title and description, then arrow links to the children of the first `header` menu item that has children (on this site, the Start lessons), and the brand's artwork. Without such an item it shows no links.
- The footer starts with the site's claim (`Shell.claim` in `messages/`), which links the home page, and shows the plugin's latest release, the highest `x.y.z` git tag of the repository it is built in (`lib/site/release-version.ts`; nothing without git or tags).
- The favicon comes from `cms_site.favicon` (`lib/site/favicon.ts`), checked in this order:
  1. A value that starts with `http:`, `https:` or `data:` is used as it is.
  2. A value containing `/` is a path in the CMS's media (a `cms_media` key), loaded from the media function.
  3. A word of lowercase letters, digits and hyphens (`globe-check`) is always a Lucide icon name, never text. It becomes an SVG of that icon, dark on a light tab bar and light on a dark one. An unknown name falls back.
  4. Anything else is an emoji, drawn as an SVG.

  When there is no favicon, or it cannot be shown (an unknown icon name, a missing file), the site serves `public/favicon.ico`.

- Listing titles and descriptions come from the CMS settings; where the CMS has only the bare base name, the site capitalises it. A collection entry's "Linked from" list comes from `cms_relations`.
- Entry bodies are Obsidian markdown, rendered on the server (`lib/markdown/`). Supported: wikilinks and embeds (resolved with the `cms_links` view), callouts, highlights, footnotes, tables, and code blocks highlighted with Shiki. Math is not rendered yet; it shows as code. Images from other hosts are shown as links, so a reader's browser contacts no third party.
- The test content is this repository's own: `e2e/fixtures/cms/demo.json`, and `e2e/fixtures/cms/rtl.json` (a right-to-left language). `demo.json` has a media-file favicon in one language; `rtl.json` has a wordmark logo and a Lucide favicon in one language (see the logo and favicon above). Edit both by hand when a test needs new content or the read API changes. When `CMS_API_MAJOR` changes, set `api_version` in both.
- To build without network access, first save the site's content to a file with `npx tsx scripts/cms-snapshot.mts <site-key> [<file>]` (with `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` set). The default file is `.setup-state/<site-key>.json`. Then build with `CMS_SOURCE=fixture CMS_FIXTURE=<file>` (a path relative to the repository root, or absolute). For images that have no size in the CMS, the script asks the `cms-media` function; if it does not answer, those images are saved without a size. Set `NEXT_PUBLIC_CMS_MEDIA_URL` for the build too (or `NEXT_PUBLIC_SUPABASE_URL`, for the function's default address), or the pages show alt text instead of images.

## Languages

Every language has a URL prefix: `/en/`, `/de/`. `/` redirects to the default language. The languages and the default one come from the CMS (`cms_site`), read once by `next.config.ts` at build time: after changing them in the CMS, build again, in both modes. The CMS must give every language its own prefix (`languagePrefix: all`); with `languagePrefix: others`, the build fails, because addresses without a prefix are not built yet.

Each language's home page comes from the CMS (`cms_site.home_path`): the language's own home, else the main language's. A language without its own home redirects there temporarily (302; 307 in server mode, a meta refresh without a canonical link in static mode). The header's site title links the language's home; the language switcher links the current page for its own language and, for each other language, the page's translation, else that language's home. A language whose home is borrowed and that has no translation of the page is left out; with nothing to offer, the switcher is hidden. Only when the CMS names no home at all (`home_path` is null) does the site generate one, with the site's title, the newest posts and the lists of that language.

- UI strings are in `messages/<language>.json`, one file per language, with [ICU syntax](https://next-intl.dev/docs/usage/messages) for plurals and arguments. Add every new key to `en.json`; other files may leave keys out, and the site then shows the English text. To support a new language's UI text, create `messages/<language>.json` and add it to `catalogs` in `i18n/request.ts`.
- Server components translate with `getTranslations()` from `next-intl/server`. A client component gets its strings as props, so the browser loads no message files.
- Call `requireLocale()` (`lib/i18n/locale.ts`) at the top of every page under `app/[locale]`: it answers 404 for an unknown language.
- Link to CMS pages with their CMS address through `toUrl()` (`lib/cms/paths.ts`), which adds the trailing slash.
- The site sets `dir="rtl"` for right-to-left languages. Use Tailwind's logical utilities, such as `ms-` (margin at the start), `pe-` (padding at the end) and `start-` (position at the start), and the `rtl:` variant for the rest.

## Feature flags

Flags use the [Flags SDK](https://flags-sdk.dev). Declare a flag in `flags.ts` (coding agents: the `add-feature-flag` skill). Read it with `await getFlag(templateLink)` from `lib/flags/get.ts`, in a Server Component inside `<Suspense>`.

Each flag is decided from an environment variable: `template-link` reads `FLAG_TEMPLATE_LINK`. Put them in `.env.local` or the environment. Boolean flags take `true`/`false` (also `1`/`0`, `on`/`off`, `yes`/`no`); `site-banner` takes one of its three words; any other value gives the default.

| Flag            | Default | Shows                                                                                                                                                                                                     |
| --------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `template-link` | on      | A "Star" button in the footer with the template's star count. Always links https://github.com/knifflig/obase-cms-starter, also on sites built from the template. Hide it with `FLAG_TEMPLATE_LINK=false`. |
| `dev`           | off     | Developer aids. Today one footer icon that links `/status/`, the Supabase connection report.                                                                                                              |
| `site-banner`   | off     | A banner above every page: `off`, `info` or `warning`.                                                                                                                                                    |

- `SITE_MODE=static`: decided once, at build time. `SITE_MODE=server`: decided per request, and [Vercel's Flags Explorer](https://vercel.com/docs/feature-flags/flags-explorer) can override them; its discovery endpoint `/.well-known/vercel/flags` needs `FLAGS_SECRET`.
- To use a provider such as LaunchDarkly, replace the `decide` functions in `flags.ts` with the provider's adapter (`@flags-sdk/*`).
- The star count is read on the server from GitHub's REST API (no token, 3 s timeout); the visitor's browser sends no request to GitHub. Static mode reads it once per build, server mode caches it for about a day. When GitHub does not answer, the button shows no number. So a static build depends on GitHub for that one number: builds a moment apart can differ in it, and an offline build waits up to 3 s before it leaves the number out. `FLAG_TEMPLATE_LINK=false` makes no request.

## Coding agents

Most work here is done by coding agents (Claude Code). Their setup is part of the repository, so a local session and a cloud session get the same: `AGENTS.md` (rules; `CLAUDE.md` imports it), skills in `.claude/skills/`, agents in `.claude/agents/`, hooks and permissions in `.claude/settings.json`. `AGENTS.md` says which skill or agent to use for what.

### Skills

| Skill                                                                                                                                 | Source                                                                                                                                            | For                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `site-modes`, `add-feature-flag`, `verify-ui`, `write-docs`                                                                           | this repository                                                                                                                                   | The two site modes, flags, the visual check, developer docs.                                                                  |
| `impeccable`                                                                                                                          | [pbakaus/impeccable](https://github.com/pbakaus/impeccable), Apache-2.0                                                                           | Design: `/impeccable init`, `document`, `shape`, `critique`, `audit`, `polish`, … with 5 `impeccable-*` agents and its hooks. |
| `next-dev-loop`, `next-performance`, `next-bundle-optimizer`, `next-cache-components-optimizer`, `next-partial-prefetching-optimizer` | [vercel/next.js](https://github.com/vercel/next.js/tree/canary/skills), MIT                                                                       | Verify in the running dev server; performance; the optimizers apply to server mode.                                           |
| `shadcn`                                                                                                                              | [shadcn-ui/ui](https://github.com/shadcn-ui/ui), MIT                                                                                              | UI components (with the shadcn MCP server in `.mcp.json`).                                                                    |
| `vercel-react-best-practices`, `vercel-composition-patterns`                                                                          | [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills), MIT (declared in each skill)                                             | React and Next.js code.                                                                                                       |
| `supabase`                                                                                                                            | [supabase/agent-skills](https://github.com/supabase/agent-skills), MIT                                                                            | Using Supabase from the app. Its migration and schema parts belong to obsidian-supabase-cms.                                  |
| `writing-documentation`, `humanizer`                                                                                                  | [joshuadavidthomas/agent-skills](https://github.com/joshuadavidthomas/agent-skills), [blader/humanizer](https://github.com/blader/humanizer), MIT | Diátaxis and plain language for `write-docs`.                                                                                 |

Third-party skills are copies, committed, pinned by commit and hash in `skills-lock.json` (installed with the [`skills` CLI](https://github.com/vercel-labs/skills)); the licenses of their source repositories are in `.claude/skill-licenses/`. `humanizer` and `impeccable` are vendored by hand, each with `SOURCE.md` and `LICENSE`.

```bash
scripts/skills.sh list                        # what is installed, from where
scripts/skills.sh add <owner/repo> <skill>    # add one (then read it before committing)
scripts/skills.sh update [skill]              # newer commit; review git diff .claude/skills skills-lock.json
```

Impeccable updates differently: see `.claude/skills/impeccable/SOURCE.md`.

Checked and not used: `web-design-guidelines` (overlaps Impeccable's `audit`), `supabase-postgres-best-practices` (designing the database, which happens in obsidian-supabase-cms), the Next.js adoption skills (Cache Components and Partial Prefetching are already on in server mode), `next-devtools-mcp` (its MCP SDK has open high-severity advisories; `next-dev-loop` talks to `/_next/mcp` directly), the Supabase MCP server (the dev stack's Supabase is self-hosted), Ponytail and Paperthin (always-on or auto-triggering rules that pull against Impeccable and this file's own rules).

### Agents

| Agent                                                      | Does                                                                                 |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `ui-verifier`                                              | The `verify-ui` check on a change; never edits.                                      |
| `rules-reviewer`                                           | Reviews a change against `AGENTS.md`; never edits.                                   |
| `next-docs-researcher`                                     | Answers API questions from the docs in `node_modules`, with citations.               |
| `doc-writer`, `doc-reviewer-lean`, `doc-reviewer-audience` | Write and review the developer docs (`write-docs` skill).                            |
| `impeccable-*` (5)                                         | Impeccable's own: asset production, DESIGN.md, finish and motion review, live edits. |

### Hooks and permissions

- `scripts/setup.sh` at session start (see Setup).
- `.claude/hooks/guard.mjs` before every tool call: denies Supabase migrations, schema and `.sql` files, `psql`, SQL-running MCP tools, Supabase CLI commands that change a project (`functions deploy`, `link`, `secrets`, `seed`, `branches`) and the `deploy_edge_function` tool, and reading `.env` files or the Coder login. It reads command text and tool paths, so it is a guard rail, not a sandbox: a `.sql` file written by a shell command, for example, gets through. Tests: `scripts/tests/test-guard.sh`.
- Impeccable: a check after each edit of a UI file and a deeper pass when the agent stops. Its engine is downloaded once from Impeccable's GitHub releases, checksum-verified, into `~/.impeccable/`.
- `DO_NOT_TRACK`, `NEXT_TELEMETRY_DISABLED` and `IMPECCABLE_NO_UPDATE_CHECK` are set for every session.
- Routine checks run without asking. Always asking: `git commit`, `git push`, any `shadcn@latest` (the skill pre-approves it, unpinned), and `shadcn apply` or `init`, which overwrite `components/ui/`.

### Design context

Impeccable reads `PRODUCT.md` (users, purpose, constraints; written by `/impeccable init`, which asks the owner) and, once it exists, `DESIGN.md` (the visual system; `/impeccable document` or a new design). Commit them, and the shared files in `.impeccable/` once Impeccable creates them (`.gitignore` lists the ones that stay local).

## UI components

shadcn/ui on Base UI, an unstyled component library (`components.json`, style `base-nova`, RTL). The components are copies in `components/ui/`, owned by this repository. Use the pinned local CLI, never `shadcn@latest`:

```bash
npx --no-install shadcn add <component> --dry-run    # see what would change
npx --no-install shadcn add <component>
npx --no-install shadcn add <component> --diff <file> # compare a copy with upstream
```

`--diff` implies a dry run; `add <component> --dry-run --diff <file>` does the same.

- Do not run `npx shadcn apply` (except with `--only theme,font`) or `init --force`: both reinstall the components and overwrite the local changes. Those are: every visible label is a required prop filled from `messages/` (for example `closeLabel`), and `table` works without JavaScript.
- Coding agents have the `shadcn` skill and the shadcn MCP server (`.mcp.json`, the local CLI). The skill itself suggests `npx shadcn@latest`; in this repository use the local CLI as above.
- Restyle a site through the tokens first: [Restyling a site](#restyling-a-site).

### Patterns from ReUI

[ReUI](https://reui.io) offers ready-made patterns for shadcn/ui. `components.json` registers its registry as `@reui` (`{style}` in its URL becomes the style there, `base-nova`), so the CLI installs them as `@reui/<name>`.

1. See what the pattern brings:

   ```bash
   npx --no-install shadcn add @reui/<name> --dry-run
   ```

   It lists `components/examples/<name>.tsx` as created, and may list a `components/ui/` file as overwritten.

2. If it lists an overwrite, compare that file first:

   ```bash
   npx --no-install shadcn add @reui/<name> --dry-run --diff components/ui/<file>
   ```

   When only spacing, quotes or semicolons differ, it says "Formatting-only changes".

3. Run the add without `--dry-run`. If it replaced a `components/ui/` file whose diff was more than formatting, restore your version with `git restore components/ui/<file>` (it restores the staged or last committed version, so commit your own changes to that file first).
4. Move the pattern out of `components/examples/` into `components/`, or `components/site/` for the site's own parts. The site does not use `components/examples/`; the folder exists only after an add. Replace the demo's text and links with real ones (strings come from `messages/`: [Languages](#languages)), and name the pattern in a header comment.

Find the ones in use with `grep -rn @reui components`.

## Restyling a site

Tokens are the CSS custom properties in `:root` of `app/globals.css`. Colours, typefaces, the type scale, page widths and radii come from them, so a restyle starts there. Fixed values in the code are the spacing and weights inside `.prose` and `.callout`, the column spans in components and a few sizes in `components/ui/`.

For a first look of your own:

1. Set `--signal`, the accent.
2. Set `--ground` and `--ink`, the background and the text.
3. Change the typeface in `--font-body` ([Swap a typeface](#swap-a-typeface)).
4. [Check the result](#check-the-result).

In components, use the tokens (through Tailwind utilities or `var(--…)`); never hard-code a colour, a font or a text size.

| Token                                                                                                | What it sets                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--ground`                                                                                           | Page background.                                                                                                                                      |
| `--ink`                                                                                              | Text; by default also links and primary buttons.                                                                                                      |
| `--ink-muted`                                                                                        | Secondary text (dates, captions, footnotes).                                                                                                          |
| `--signal`                                                                                           | The accent: current item, focus outline, link hover. `--focus` and `--link-hover` default to it.                                                      |
| `--rule`                                                                                             | Hairline rules and borders.                                                                                                                           |
| `--raised`                                                                                           | The one raised surface: code, callouts, image wells, hover.                                                                                           |
| `--highlight`                                                                                        | `==highlighted==` text.                                                                                                                               |
| `--destructive`                                                                                      | Errors.                                                                                                                                               |
| `--focus`, `--link`, `--link-hover`                                                                  | Site roles: the keyboard focus outline (on every keyboard-focusable element, `components/ui` included), links in markdown bodies, their hover colour. |
| `--background`, `--primary`, `--muted`, `--border`, `--ring`, `--popover` and the other shadcn names | Mapped onto the colours above; set one directly to give that role its own colour (for example `--primary` for buttons).                               |
| `--font-body`, `--font-display`, `--font-code`                                                       | Typefaces for text (DM Sans), headings (Lora) and code.                                                                                               |
| `--step--1` to `--step-5`, `--measure`                                                               | Fluid text sizes (they grow between 360 and 1440 px viewport width); the width of the reading column.                                                 |
| `--width-page`, `--gutter`, `--grid-gap`, `--space-section`, `--header-height`                       | Maximum page width, side margins, gap between grid columns, space between sections, header height.                                                    |
| `--radius`, `--hairline`, `--shadow-float`, `--ease-out`, `--duration-fast`, `--duration-base`       | Corner radius (`rounded-sm` to `rounded-4xl` are multiples of it), rule thickness, the shadow of menus, sheets and dialogs, transition timing.        |

- Colours are `light-dark(<light>, <dark>)` pairs: set both. By default the page follows the system setting: [next-themes](https://github.com/pacocoursey/next-themes) (`components/theme-provider.tsx`) sets `data-theme` on `<html>` to the system's side, and the theme toggle switches it. Without JavaScript the attribute is missing and the system decides. Tailwind's `dark:` variant follows the same attribute.
- `@theme inline` in `globals.css` turns the tokens into Tailwind utilities: `text-sm` to `text-3xl` are `--step--1` to `--step-4`, `text-display` is `--step-5`, and the colour utilities include `signal`, `rule` and `raised` besides the shadcn names (`bg-muted`, `text-muted-foreground`). To resize text everywhere, change the `--step-*` values, not the mapping.
- `.prose` in `globals.css` styles markdown bodies: it points `@tailwindcss/typography`'s `--tw-prose-*` colours at the tokens and sets heading, link, code and table styles. `.callout` there styles Obsidian callouts; `<mark>` (`==highlight==`) uses `--highlight`.
- Code blocks use two Shiki themes, `github-light-high-contrast` and `github-dark-high-contrast`. `lib/markdown/hast.ts` names them twice, in `createHighlighter` and in the `rehypeShikiFromHighlighter` options; to use another pair, change both. The CSS needs no change.

### Swap a typeface

The typefaces are self-hosted `@fontsource-variable` packages, imported at the top of `globals.css`.

1. Install the new one at its latest version, pinned exactly (this repository's rule, [Library versions](#library-versions)):

   ```bash
   npm install --save-exact @fontsource-variable/<face>
   ```

2. In `globals.css`, replace the `@import` line of the typeface you swap (`dm-sans` for text, `lora` for headings, `jetbrains-mono` for code).
3. Copy the `font-family` value from `node_modules/@fontsource-variable/<face>/index.css` into `--font-body`, `--font-display` or `--font-code`, keeping the fallbacks after it.
4. Run `npm uninstall @fontsource-variable/<old-face>`.

Do not load typefaces from a font CDN: `e2e/privacy.spec.ts` allows requests only to the site and the media function.

### Change the composition

`page-grid` and `page-width` are utilities in `globals.css`. `page-grid` is a 12-column grid inside `--width-page`, with `--gutter` at the sides; each child spans all 12 columns until it sets `col-span-*` or `col-start-*`. `page-width` gives the same width without the grid. The spans are set in the components, mostly with `lg:` (also `xl:` in `entry-view.tsx`). These files set the spans and widths:

- `components/cms/entry-view.tsx`: the templates for a post, a page, a book page (one page of a multipage post) and a collection entry. See [Content from the CMS](#content-from-the-cms).
- `components/site/page-header.tsx`: the title block, from column 3. `components/site/home-hero.tsx`: the home page's opening, from column 1.
- `components/site-header.tsx` and `components/site/desktop-nav.tsx`: the header bar on `page-width`, with the menu.
- `components/site-footer.tsx`: the footer, a single row on `page-width` that wraps on small screens.
- `components/cms/listing-view.tsx` and `components/cms/language-home.tsx`: overviews and language homes on `page-width`, with the card grid of `components/site/post-grid.tsx` (1 to 3 columns).

`components/site/` holds the site's own parts; `components/ui/` the shadcn copies (read [UI components](#ui-components) before changing them).

If you use coding agents, have them update `DESIGN.md` (see [Design context](#design-context)) with `/impeccable document`; otherwise edit it by hand.

### Check the result

Run `scripts/checks.sh` ([Commands](#commands)). Its accessibility test, `e2e/a11y.spec.ts`, runs axe against WCAG A and AA, colour contrast included, on every page at 375 and 1280 px in light and dark, and with the menus open. For a faster loop, build from the test content and run only that test, as `scripts/checks.sh` does (Playwright's Chromium: `SETUP_E2E=1 scripts/setup.sh`):

```bash
export CMS_SOURCE=fixture NEXT_PUBLIC_CMS_MEDIA_URL=https://media.invalid/functions/v1/cms-media
npm run build && npx playwright test e2e/a11y.spec.ts
```

If you change `--ink-muted` or `--focus`, check it with a contrast checker against `--ground` in light and dark (7:1 and 3:1); the tests do not enforce these. Then open the site at 375, 768 and 1280 px (agents: the `verify-ui` skill).

## Privacy

The default site sets no cookies and loads nothing from third parties, so it needs no consent banner. The browser loads CMS images from your Supabase host (the `cms-media` function), which sees the visitor's IP address; `isOwnHost` (`lib/cms/media-url.ts`) blocks every other host. The site writes to `localStorage` only when a visitor uses the theme toggle, to remember the choice. `e2e/privacy.spec.ts` checks this on every page and allows requests only to the site and the media function.

Visitor analytics is off until it is configured at build time:

| Variable                            |                                                                                    |
| ----------------------------------- | ---------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_ANALYTICS_PROVIDER`    | `none` (default), `plausible` or `umami`                                           |
| `NEXT_PUBLIC_ANALYTICS_SITE_ID`     | Plausible: the site's domain. Umami: the website id.                               |
| `NEXT_PUBLIC_ANALYTICS_ENDPOINT`    | Plausible: the event endpoint. Umami: the host URL.                                |
| `NEXT_PUBLIC_ANALYTICS_SCRIPT_URL`  | Umami's tracker script.                                                            |
| `NEXT_PUBLIC_ANALYTICS_CONSENT`     | `required` (default) or `not-required`                                             |
| `NEXT_PUBLIC_ANALYTICS_RESPECT_GPC` | `true` (default): the browser's Global Privacy Control signal counts as a refusal. |

- With consent required, a consent dialog (vanilla-cookieconsent) appears; nothing is loaded before the visitor accepts, and the accept and reject buttons look the same. The dialog stores the visitor's choice in its own cookie. The footer gets a "Privacy settings" button to change the choice.
- Whether cookieless analytics needs consent is legally unsettled. The template asks by default; set `not-required` only after your own assessment. This is not legal advice.
- Plausible's tracker is bundled from npm, so no third-party script is loaded. Umami's script is loaded from `NEXT_PUBLIC_ANALYTICS_SCRIPT_URL`, usually your own Umami host.

## Images

`MediaImage` (`components/media-image.tsx`) shows an image with `next/image`: intrinsic size, `srcset`, a blurred preview decoded from a ThumbHash (a short string stored with the image), and `<figure>` with caption and credit. Pass `lead` for the first image on a page; SVG, GIF and images from other addresses are served as they are. Its fields are the `Media` type in that file.

CMS images load from the `cms-media` function (`supabase/functions/cms-media/`, logic and tests in `handler.ts`; installing it: [Images](deploy.md#images)).

- `next/image` uses the custom loader `lib/media/cms-loader.ts` in both site modes: each `srcset` width is the function's URL with `?w=<width>`. The Next.js built-in optimizer is not used.
- Media URLs carry the CMS's `cms_media.version` as `?v=`; with it, the function lets browsers cache the file for a year.
- Intrinsic size: the CMS's `width` and `height` when it has them. Otherwise the site reads the first 64 KB of the file (a Range request) and measures it with `image-size` (`lib/media/dimensions.ts`), once per process.
- At build time, `next.config.ts` asks the function for one published image (`lib/cms/media-probe.ts`). What happens when it does not answer: [Images](deploy.md#images).
- Fixture builds in `scripts/checks.sh` and CI set `NEXT_PUBLIC_CMS_MEDIA_URL=https://media.invalid/functions/v1/cms-media`. `.invalid` is a reserved domain that never resolves, so Playwright answers that address itself, with `e2e/fixtures/media/sample.png`.

## Library versions

The newest release of every library, pinned exactly in `package-lock.json`. One exception: TypeScript stays on 6.0 until typescript-eslint and `eslint-config-next` support 7.x (their peer range is `<6.1`).

ESLint 10 is what `create-next-app` 16.5 installs; two plugins inside `eslint-config-next` (`eslint-plugin-react`, `eslint-plugin-jsx-a11y`) still declare ESLint 9 as their peer, so `npm ci` prints peer warnings. Linting works; the warnings go away with their next releases.

`npm` 11 runs install scripts only for packages listed in `allowScripts` (`package.json`): `esbuild` (needed by `tsx`) is allowed; `fsevents`, `agent-browser`, `@swc/core` and `@parcel/watcher` are denied: they ship prebuilt binaries (`agent-browser` links its binary on first run; next-intl's message extraction, which this template does not use, needs the last two).

`npm audit` reports a moderate advisory in `postcss-selector-parser`, pulled in by `@tailwindcss/typography` 0.5.20 (its latest release); it runs only at build time, on the project's own CSS.

`AGENTS.md` has a block that `next dev` writes and rewrites (`nextjs-agent-rules`); leave it in place.
