<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# obase-cms-starter: instructions for coding agents

**This copy is the osBase CMS website**: `docs/` of osbase-cms, a git subtree of the template that this site changes freely (template updates arrive with `git subtree pull`). `PRODUCT.md` and `DESIGN.md` describe its brand; the parent repository's `CLAUDE.md` applies too.

A Next.js template that renders the content of an Obsidian vault from Supabase. The content side (plugin and every migration) is the sister repository obsidian-supabase-cms. Read `docs/architecture.md` first; `docs/development.md` has the environment, the dev stack and the tests.

## Rules

- **Never commit or push.** The owner does that. Work directly on `main`. (`.claude/settings.json` asks before any `git commit` or `git push`.)
- **Latest versions** of all libraries; an exception only when the latest does not work, written down in `docs/development.md`.
- **No migrations, no schema here.** Supabase's schema belongs to obsidian-supabase-cms. Read the CMS only through `lib/cms/`, and only its public read API (`cms_*` views, `cms_resolve`), as documented in obsidian-supabase-cms `docs/schema.md`, "Database surface". Languages, menus, the site's URL and legal pages come from the CMS, never from environment variables. Wishes for the CMS go to the owner's change-request list (outside this repository; ask the owner), not into workarounds.
- **Edge functions** live in `supabase/functions/<name>/`: Deno, logic in a `handler.ts` with Vitest tests, `index.ts` only wires `Deno.serve`. They are not schema or migrations. They use the anon key (or the caller's token), never a service key, and, with `scripts/cms-snapshot.mts` and `scripts/devstack.sh` (which reads `cms_site` to find the dev stack's site), are the only readers of the CMS outside `lib/cms/`. Site owners install them (`docs/deploy.md`); no `supabase functions deploy` from here.
- Both site modes must keep working: `SITE_MODE=static` (static export) and `SITE_MODE=server`. Route handlers that need a request end in `.server.ts`; route handlers a static export needs as files (`robots.txt`, `sitemap.xml`) end in `.static.ts`, with a `.server.ts` twin; components that read flags, the request or uncached data sit inside `<Suspense>`.
- Use what exists before writing code (Next.js, Supabase, Flags SDK); own code only for what none covers.
- **No secrets in the repository or in output.** Credentials come from `.env` / `.env.local` (gitignored) or the environment; scripts never print them. Only the publishable key reaches the app.
- **Every visible string goes through `messages/`** (next-intl): add each key to `en.json` (other languages may leave it out); no text in components, also not as default props. Inside `app/[locale]`, link with `Link` from `@/i18n/navigation`.
- **Privacy by default:** no cookies, storage or third-party requests unless a site configures them (`e2e/privacy.spec.ts`).
- Keep the common Next.js layout: no `src/`; `app/`, `components/`, `lib/` at the root; unit tests next to the code, Playwright in `e2e/`.

## Checks before you say it works

```bash
scripts/checks.sh
```

A UI change is done only after the `verify-ui` skill (or the `ui-verifier` agent) has seen it rendered at 375, 768 and 1280 px. Before reporting any change done, run the `rules-reviewer` agent on it.

## Agent setup

Skills are in `.claude/skills/`, agents in `.claude/agents/`, hooks in `.claude/settings.json`. Where they disagree, this file wins, then the Next.js docs in `node_modules/next/dist/docs/`, then the own skills, then the third-party skills.

| Task                                                                   | Use                                                                                                                                                                                                |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Any page, route, data fetch, `next.config.ts` change                   | `site-modes` skill; API questions: `next-docs-researcher` agent                                                                                                                                    |
| Check a change in the running dev server                               | `next-dev-loop` skill (`agent-browser` + `/_next/mcp`)                                                                                                                                             |
| Check a UI change before calling it done                               | `verify-ui` skill / `ui-verifier` agent                                                                                                                                                            |
| Visual design: new UI, layout, type, colour, motion, critique, polish  | `impeccable` skill (owns design; reads `PRODUCT.md`, `DESIGN.md`) and its `impeccable-*` agents                                                                                                    |
| React component code and performance                                   | `vercel-react-best-practices`, `vercel-composition-patterns`                                                                                                                                       |
| Slow pages, big bundles, static shell (server mode)                    | `next-performance`, `next-bundle-optimizer`, `next-cache-components-optimizer`, `next-partial-prefetching-optimizer`                                                                               |
| Reading Supabase from the app (supabase-js, keys, RLS effects, errors) | `supabase` skill; its migration, CLI-admin and schema parts belong to obsidian-supabase-cms and do not apply here                                                                                  |
| UI components                                                          | `shadcn` skill and MCP, with the local CLI (`npx --no-install shadcn`, never `@latest`); `add --dry-run` first; never `apply` (except `--only theme,font`) or `init --force` over `components/ui/` |
| Languages, URLs, hreflang                                              | `site-modes` skill ("Languages"), `docs/development.md`                                                                                                                                            |
| Feature flags                                                          | `add-feature-flag` skill                                                                                                                                                                           |
| Developer docs (README, `docs/`, this file)                            | `write-docs` skill, `doc-writer` + `doc-reviewer-lean` + `doc-reviewer-audience` agents                                                                                                            |
| Review a finished change against these rules                           | `rules-reviewer` agent (bugs: `/code-review`)                                                                                                                                                      |

- `.claude/hooks/guard.mjs` denies migrations, schema files, `psql`, SQL-running MCP tools, Supabase CLI commands that change a project (`functions deploy`, `link`, `secrets`, `seed`, `branches`) and the `deploy_edge_function` tool, and reading `.env` files or the Coder login. Do not work around it; ask the owner.
- Impeccable's hooks scan edited UI files and do a deep pass when you stop; act on their findings.
- Add or update third-party skills only with `scripts/skills.sh` (pinned in `skills-lock.json`), read what you add, and list it in `docs/development.md`.

## Dev stack

- `scripts/setup.sh` prepares everything; `scripts/devstack.sh deploy [--server]` runs the site in the Coder workspace `osbase-cms-dev` (`DEVSTACK_WORKSPACE`) on port 3000, after installing the edge functions there (to install only the functions: `scripts/devstack.sh functions`). With `DEVSTACK_SESSION=<id>` (set by the parent repository's `scripts/session.sh`) each development session gets its own site on its own port.
- The ZeheGBR MCP connector's `supabase_*` tools point at `osbase-cms-dev`; check `supabase_get_project_url` first. The dev stack is for development only.
