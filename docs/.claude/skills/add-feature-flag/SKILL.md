---
name: add-feature-flag
description: How to add, change or remove a feature flag in obase-cms-starter with the Flags SDK (flags/next) and its environment-variable adapter, so it works in both site modes and in the Flags Explorer. Use this skill whenever someone asks for a feature flag, a toggle, a switch, an A/B variant, "hide this behind a flag", "make X configurable per deployment", or touches flags.ts or lib/flags/.
---

# Add a feature flag

Flags are declared in `flags.ts` and decided from `FLAG_<KEY>` environment variables by
`lib/flags/env-adapter.ts` (key `site-banner` → `FLAG_SITE_BANNER`). Follow the two existing flags.

1. **Declare** it in `flags.ts` with `flag<T>({ key, description, defaultValue, options, decide })`:
   - boolean: `decide: () => envBoolean("my-key") ?? <default>` with options Hidden/Shown style labels;
   - variants: export `const myVariants = [...] as const`, then
     `decide: () => envVariant("my-key", myVariants) ?? "<default>"`.
   `defaultValue` and the `?? fallback` are the same value. Every flag is exported: the Flags Explorer
   discovery endpoint lists all exports of `flags.ts`.
2. **Read** it only with `await getFlag(myFlag)` from `lib/flags/get.ts`, in an async Server Component
   that its parent wraps in `<Suspense>` (see `components/nav.tsx`, `components/banner.tsx`). Never
   `await myFlag()`: that breaks the static export (see the `site-modes` skill).
3. **Document** the variable in `.env.example` (commented, with its default) and, when it matters to
   users of the template, in `docs/development.md` under "Feature flags".
4. **Test** in `lib/flags/flags.test.ts`: default and env override in static mode (`vi.stubEnv`), and
   one server-mode case like the existing ones. If the flag changes visible UI, add an e2e assertion
   in `e2e/` that holds for the default.
5. **Check** both modes with the flag on and off:
   ```bash
   npm test
   FLAG_MY_KEY=… npm run build && FLAG_MY_KEY=… npm run test:e2e
   scripts/checks.sh
   ```

Removing a flag: delete the declaration, every `getFlag` call, the test cases and the `.env.example`
line together, keeping the behaviour of the value that won.

To move to a flag provider later, replace only the `decide` functions with the provider's adapter
(`@flags-sdk/*`); the call sites stay.
