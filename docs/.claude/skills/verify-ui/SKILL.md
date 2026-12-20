---
name: verify-ui
description: The visual check every UI change in obase-cms-starter must pass before it is called done - build the affected site mode, open the changed routes in a real browser at 375, 768 and 1280 pixels wide in light and dark, read the accessibility tree, take screenshots, run Impeccable's design detector and the Playwright tests, and report. Use this skill after any change to app/, components/, globals.css or anything users see, when asked to "check how it looks", "verify the page", "screenshot", "test on mobile", or before saying a frontend task works. The ui-verifier agent follows it.
---

# Verify a UI change

Compiling and passing unit tests is not enough: a UI change is done only when it was seen rendered,
at every width, in the mode it ships in. Report what you saw, with screenshots, not "looks fine".

While iterating, use the `next-dev-loop` skill against `npm run dev` (fast feedback, `/_next/mcp`
errors). This skill is the final check on the **built** site.

## 1. Build and serve the mode(s) the change touches

Static is the default; check server mode too when the change touches flags, request data,
`.server.ts` routes or `next.config.ts` (see `site-modes`). Use port 4174 (Playwright uses 4173 for
its own server), never 3000 while `next dev` runs. Keep the PID to stop it later.

```bash
npm run build && { npx serve out -l 4174 --no-clipboard > /dev/null 2>&1 & echo $! > test-results/verify.pid; }
# server mode:
SITE_MODE=server npm run build && { SITE_MODE=server npx next start -p 4174 > /dev/null 2>&1 & echo $! > test-results/verify.pid; }
```

(`mkdir -p test-results` first if it does not exist.)

## 2. Look at every changed route

Routes: the language homes (`/en/`, `/de/`) plus each route whose files changed (`git diff --name-only`
→ `app/**/page.tsx`; a change in `components/` or a layout affects every route: check `/en/`, `/de/`,
`/status/` and a 404 such as `/no-such-page/`) and one CMS page of each kind (a page, a post, a page of a
multipage post, a listing, an author). Build from the demo snapshot (`CMS_SOURCE=fixture`) or the live
CMS; for layout changes also check an RTL build (`CMS_FIXTURE=e2e/fixtures/cms/rtl.json`, route `/ar/`).

Use `agent-browser` with one session per checkout. In Claude Code sessions `node_modules/.bin` is on
PATH (`scripts/setup.sh`); elsewhere use `npx agent-browser`. Read `agent-browser skills get core` once.
If it reports that no browser is installed, run `agent-browser install` once (about 190 MB; on Linux as
root `agent-browser install --with-deps`). Locally you may use the Claude browser pane instead; the
steps are the same.

The loop works in bash and zsh (no word splitting needed):

```bash
S=$(agent-browser session id --scope worktree --prefix verify-ui)
mkdir -p test-results/verify
route=en/   # e.g. en/, de/, status/
for scheme in light dark; do
  agent-browser --session "$S" set media "$scheme"
  for wh in 375:812 768:1024 1280:800; do
    w=${wh%:*}; h=${wh#*:}
    agent-browser --session "$S" set viewport "$w" "$h"
    agent-browser --session "$S" open "http://localhost:4174/$route"
    agent-browser --session "$S" wait --load networkidle
    agent-browser --session "$S" snapshot -c          # structure, names, roles
    agent-browser --session "$S" screenshot --full "test-results/verify/${route//\//_}$w-$scheme.png"
  done
done
agent-browser --session "$S" console
agent-browser --session "$S" errors
agent-browser --session "$S" close
```

Overflow at a width, without a screenshot:
`agent-browser --session "$S" eval 'document.documentElement.scrollWidth > document.documentElement.clientWidth'`.

`test-results/` is gitignored. Look at each screenshot yourself. Check:

- **Layout**: nothing overflows or is cut off at 375; no horizontal scroll; line length readable at
  1280; spacing consistent with the neighbouring components.
- **Content**: the intended text, states and flag variants appear; no placeholder or error text.
- **Accessibility tree**: one `h1`; headings in order; landmarks (`banner`, `navigation "Main"`,
  `main`); every link and button has a name; status regions keep their `role`.
- **Dark mode**: text and borders stay visible.
- **Console**: `console` and `errors` show nothing.

## 3. Design detector

```bash
.claude/skills/impeccable/scripts/impeccable detect --changed                    # source rules
.claude/skills/impeccable/scripts/impeccable detect http://localhost:4174/<route>
.claude/skills/impeccable/scripts/impeccable detect --viewport 390x844 http://localhost:4174/<route>
```

The URL scans add the rules that need a rendered page (contrast, tiny text). Fix findings, or record a
deliberate exception the way the Impeccable skill describes; never silence the detector wholesale.
Also open the mobile menu at 375 px
(button "Open menu") and check the sheet: focus inside, Escape closes, links work.

## 4. Tests

Stop your server first (`kill "$(cat test-results/verify.pid)"`): Playwright starts its own on 4173.

```bash
npm run test:e2e                         # with the mode you built (SITE_MODE=server for server)
```

Add or update an e2e assertion when the change adds visible behaviour that must not regress.

## 5. Report

Per route and mode: the widths checked, the screenshot paths, problems found (with the width and the
element), detector and e2e results, and anything you could not check (say why). A visual design
decision (new look, new component style) goes to the user with the screenshots before it is final.
