---
name: site-modes
description: The rules for this repository's two site modes, static export (SITE_MODE=static, the default) and server (SITE_MODE=server, next start with Cache Components and Partial Prefetching). Use this skill before adding or changing any page, layout, route handler, data fetch, flag read or next.config.ts setting in obase-cms-starter, when a build fails in one mode only, when a prerender error mentions an "unstable value", next/headers, cookies, connection() or a missing Suspense boundary, or when someone asks whether something works "in static" or "in server mode".
---

# Two site modes, one code base

`next.config.ts` reads `SITE_MODE`:

| | `static` (default) | `server` |
|---|---|---|
| Output | `output: 'export'` → `out/`, any static host | `next start` |
| Cache Components, Partial Prefetching | off (Next.js does not support them with static export) | on |
| Request APIs (`headers()`, `cookies()`, `connection()`) | none: there is no request | inside `<Suspense>` |
| Route handlers that need a request | do not exist | files ending in `.server.ts` |
| Route handlers written as files (robots.txt, sitemap.xml, feeds) | `route.static.ts` with `dynamic = "force-static"` | `route.server.ts` without it |
| Flags | decided once at build time | decided per request |

Every change must build and pass e2e in **both** modes. Read the version-matched Next.js docs in
`node_modules/next/dist/docs/` (index: `llms.txt`) before using an API; ask the `next-docs-researcher`
agent when unsure.

## Rules

1. **Pages and layouts** are plain `.tsx` and must render without a request. A component that reads
   request data, a flag, or uncached data is async and sits inside `<Suspense>` in its parent
   (see `app/layout.tsx`, `app/page.tsx`). `<Suspense>` is valid in both modes.
2. **Request-only routes** (APIs, webhooks, the Flags Explorer endpoint) end in `.server.ts`
   (`app/api/health/route.server.ts`). `next.config.ts` adds that page extension only in server mode,
   so a static export never sees them. Never put request APIs in a plain `.ts`/`.tsx` route.
3. **Flags**: read them only with `getFlag()` from `lib/flags/get.ts` (see the `add-feature-flag`
   skill). Never call `await myFlag()` directly: it reads `next/headers` and breaks the static export.
4. **No clock or randomness before request data** under Cache Components: `new Date()`,
   `Date.now()`, `Math.random()`, `crypto.randomUUID()` in a server render must come after the first
   uncached fetch or `await connection()`. `lib/supabase/health.ts` reads the clock after its fetch for
   this reason; the regression build in `scripts/checks.sh` (server mode, Supabase configured but
   unreachable) catches it.
5. **The CMS** is read with the publishable key only, through `lib/cms/` (its contract: obsidian-supabase-cms
   `docs/schema.md`, "Database surface"). Never write migrations here. In server mode its reads are
   `"use cache"` functions (`lib/cms/cache.server.ts`); anything that reads the clock while rendering
   (the markdown pipeline does) must sit behind such a cache.
6. **Config**: a new `next.config.ts` option goes in the branch it belongs to (`server ?` …); check in the
   docs that it works with `output: 'export'` before turning it on for static.
7. **Environment**: new variables go into `env.ts` (validated) and `.env.example` (names only).
8. **A route handler both modes need as a file** (robots, sitemap, feeds): put the work in `lib/` and add
   `route.static.ts` (with `export const dynamic = "force-static"`) and `route.server.ts` (without, plain or
   with a `"use cache"` helper) in the route folder. A metadata file convention (`app/robots.ts`) does not
   work: it needs the option in static mode and must not have it in server mode.

## Languages

Every page lives under `app/[locale]` (`/en/…`, `/de/…`); `app/(root)` holds `/` (redirect to the default
language) and `/status/`. Two root layouts: moving between them is a full page load.

- The language is the `[locale]` root param (`next/root-params`), read by `i18n/request.ts`. Never read
  it from headers or cookies: there is no proxy, no detection, no locale cookie, in either mode.
- Every page under `app/[locale]` calls `requireLocale()` (`lib/i18n/locale.ts`) first; the layout must not
  call `notFound()` (the 404 would have no `<html lang>`).
- Strings: `getTranslations()` in server components, from `messages/*.json`; client components get them
  as props. Links: `Link`/`getPathname` from `@/i18n/navigation`; for a plain `<a>`, meta refresh or the
  sitemap use `localePath()` (`lib/i18n/paths.ts`), which keeps the trailing slash.
- `trailingSlash: true` in both modes: `/en/` is `out/en/index.html`.
- `generateMetadata` of a page sets `alternates` (`lib/i18n/alternates.ts`) for hreflang.
- Run the RTL build too when touching layout: `CMS_SOURCE=fixture CMS_FIXTURE=e2e/fixtures/cms/rtl.json npm run build`.
- Every CMS address is `app/[locale]/[[...slug]]`; the language switcher is the parallel route `@languages`. CMS reads go through `lib/cms/queries.ts` (cached in server mode); never call Supabase from a page.

## Server-mode skills

`next-cache-components-optimizer` and `next-partial-prefetching-optimizer` apply to **server mode
only**. Run them with `SITE_MODE=server`. Their `instant()` tests need `@next/playwright`; add it as a
devDependency only when you actually adopt such a test.

## Check

```bash
scripts/checks.sh      # lint, types, unit, both builds + e2e, the regression build, guards
```

For a quick loop on one mode: `SITE_MODE=server npm run build && SITE_MODE=server npm run test:e2e`.
