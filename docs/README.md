# obase-cms-starter

A Next.js template for websites whose content is written in Obsidian: [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) syncs the vault to Supabase, [obsidian-supabase-cms](https://github.com/knifflig/obsidian-supabase-cms) turns it into a content model, and this site reads it with the publishable key.

Status: the site shell, languages, privacy defaults and the Supabase connection. The content layer follows once the content schema settles.

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- Two modes from one code base: a static site in `out/` (default) or `next start`
- Every language under its own URL prefix (`/en/`, `/de/`), with [next-intl](https://next-intl.dev)
- UI components from [shadcn/ui](https://ui.shadcn.com) on Base UI, with a light and a dark colour scheme
- Supabase through `@supabase/supabase-js`, feature flags through the [Flags SDK](https://flags-sdk.dev)
- Private by default: no cookies and no third-party requests from the visitor's browser; Plausible or Umami analytics, behind a consent dialog, only if you configure them
- Vitest, Playwright, GitHub Actions
- Set up for coding agents: rules in `AGENTS.md`, skills and agents in `.claude/` (Next.js, React, Supabase, [Impeccable](https://impeccable.style) for design)

## Quick start

```bash
scripts/setup.sh
npm run dev
```

`scripts/setup.sh` installs the dependencies and the tools, and fills `.env.local` from the dev stack. Or set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.local` yourself (see `.env.example`).

```bash
npm run build                                    # static site in out/
SITE_MODE=server npm run build && npm start      # Node.js server
```

## Docs

- [Architecture](docs/architecture.md)
- [Development](docs/development.md): setup, dev stack, tests, feature flags, coding agents, languages, UI components, privacy, images
- [Deploy](docs/deploy.md)

## License

MIT
