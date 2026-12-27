# The osBase CMS website app

The website app of [osBase CMS](https://github.com/knifflig/osbase-cms), the Obsidian plugin that turns a vault synced by SupaBase Jump into a CMS. It lives on the branch `webapp` of the plugin's repository, apart from the plugin's source, and has its own version line (`package.json`, `CHANGELOG.md`). Until version 1.0.0 it was the folder `pkg/website` of the plugin's branch `main` (osBase CMS 1.1.0).

A static website that holds no content of its own. It loads everything from your Supabase project in the browser: pages, posts, menus, languages and the theme, through the CMS read API (version 2.2 or 3.x; it uses what 2.4 and 2.5 add where the CMS sends it). It names your site by its vault id, the one in SupaBase Jump's settings. A change in your vault shows up as soon as SupaBase Jump has synced, with no rebuild. You rebuild only for a new version of the app.

The same build runs on any static host, under any base path, and inside Obsidian through **Open website**. It is built with Vite, React 19, Tailwind 4 and ReUI components.

## Develop

You need Node 26 (`.nvmrc`).

```bash
npm ci
cp public/config.example.json public/config.json   # then fill in your project
npm run dev
```

`public/config.json` is gitignored. `npm run dev` serves the app at `http://localhost:5173`; `/_ui` there shows every component with the site's theme. The gallery exists only in development.

In a development session of the plugin (its `scripts/session.sh`), this branch is checked out as the worktree `./webapp` of the plugin's checkout, built already, and **Open website** in the session's Obsidian (a development build of the plugin) serves `./webapp/dist`. Build again after a change.

## Build and test

```bash
npm run lint
npm run lint:obsidian    # Obsidian's community scanner's rules, with this app's types
npm test                 # unit tests (Vitest)
npm run build            # into dist/
npm run size             # the budgets, on dist/
npm run check:bundle     # only used components in the build, and the privacy rule
npm run zip              # the release asset, into release/ (after npm run build)
npm run test:scripts     # the release scripts' tests
```

The workflow **Checks** (`.github/workflows/checks.yml`, on every push to `webapp` and by hand) runs these, and `npm run test:published:fixture`.

`npm run lint:obsidian` runs the plugin's copy of the scan (`scripts/scan/scan-like-obsidian.mjs`) over this app with its dependencies installed: the rules of Obsidian's community scanner, with full type information. The scan's own dependencies (ESLint 9, which `eslint-plugin-obsidianmd` 0.6.0 needs, while the app uses ESLint 10) are pinned in `scripts/scan/package.json`; the script installs them there first. It fails on any warning that `scanner-exceptions.json` does not list with its reason; an entry that matches no finding fails it too. The listed ones are the rules that ask for what only Obsidian has (`requestUrl`, `createEl`) or forbid what is right in Node:

- requests go through `src/lib/http.ts` and elements are made in `src/lib/dom.ts`, the one use of `fetch` and of `createElement` (`eslint.config.js` keeps them there), since this app runs in any visitor's browser, in the preview's frame and in Node;
- the publisher's Node-side files (`src/export/files.ts`, `src/export/render.tsx`, `src/export/publish.ts`) and Playwright's `e2e/global-setup.ts` use Node's modules and `globalThis`.

`npm run build` also builds the publisher, `dist/export/publish.js`, and its renderer, `dist/export/render.js` (see Deploy), and `dist-status/status.css` (`vite.status.config.ts`): the plugin's status pages in this app's design (`src/status/status.css`, with `src/design.css`, the tokens and base styles both share). It ships in the release zip as `status/status.css`, from where the plugin's pin script copies it into the plugin, which inlines it into `main.js`. It is committed; `npm test` fails while it differs from a fresh build.

Obsidian's community scanner lints this app's CSS too (`npm run lint:obsidian` reproduces it). So the CSS avoids what it warns about: no `:has` (the plugin marks a status page's foot without a button `is-bare`), `gap` in place of `column-gap`, the status sheet's screen-reader text hidden with `clip`, no declaration that a later one overrides (`vite/status-css.ts` removes Tailwind's, and leaves out the components' `has-*` variants and `!` modifiers, which match nothing on the status pages). What has no other form sits in a file of its own and is listed, with its reason, in `scanner-exceptions.json`: Tailwind's input at-rules (`@theme`, `@utility`, `@custom-variant`, `@plugin`, `@source`), the links' underline thickness (`src/links.css`) and colour (`src/markdown/prose-links.css`), and the reduced-motion rule (`src/reduced-motion.css`, in both sheets), whose `!important` lets the reader's preference win over a note's `style` attributes and the theme's custom CSS.

The end-to-end tests (Playwright) read a real CMS site, such as your session's. `npm run test:e2e` builds, copies the build into `dist-e2e/` with its own `config.json` (`e2e/prepare.mjs`; `dist/` stays as built) and runs every spec against `vite preview` of that copy at `/`. `e2e/site.spec.ts` runs again under the sub path `/sub/path/`.

| Variable | Meaning |
|---|---|
| `E2E_SUPABASE_URL` | the Supabase URL (else `DOCS_SUPABASE_URL`) |
| `E2E_SUPABASE_KEY` | its publishable key (else `DOCS_SUPABASE_PUBLISHABLE_KEY`) |
| `E2E_CMS_VAULT_ID` | the vault id of the site to read, default `crumb` |
| `E2E_PORT` | the preview's port, default 4191; the sub path uses the next one. A server already on them is never reused |
| `E2E_MEMBER_EMAIL`, `E2E_MEMBER_PASSWORD` | a member's account, for the members-only test; skipped without them |
| `E2E_LIVE` | `1` runs the live update test, which waits for a broadcast you send from the database |
| `E2E_CLS_REPORT` | `1` prints each page's layout shift and what moved (`e2e/cls.spec.ts`, which fails a page at 0.05) |

Without a URL and a key, the tests use `public/config.json`.

```bash
E2E_SUPABASE_URL=… E2E_SUPABASE_KEY=… E2E_CMS_VAULT_ID=… npm run test:e2e
```

The scripts never print the key.

## Deploy

Upload the contents of `dist/` and add a `config.json` next to `index.html`:

```json
{
	"supabaseUrl": "https://your-project.supabase.co",
	"key": "sb_publishable_your-publishable-key",
	"vaultId": "your-vault-id"
}
```

- `key` is the publishable key. It is public by design: every visitor's browser gets it. Never put a secret key here.
- `vaultId` is the vault id (SupaBase Jump's settings). The CMS names each site by it.
- Before anything else the app asks `cms_api_version()` which names the CMS's API gives the vault id: API 2 calls it `site` (`p_site`, the views' column `site`), API 3 `vault_id` (`p_vault_id`, `vault_id`). The value is the same (`src/cms/naming.ts`).
- `"pluginVersion"` (optional) is the version of the osBase CMS plugin that serves or publishes the site; the footer shows it in place of the app's own.
- `"router": "hash"` (optional) puts the address in the fragment (`/#/en/about`), for hosts that can't send `index.html` for every path. The default is `"history"`, with normal addresses.

**Base path.** `index.html` has `<base href="/">`. If the site lives under a path, such as `https://example.com/blog/`, change it to `<base href="/blog/">` in `index.html` and in `404.html`. Asset URLs are relative, so nothing else changes.

**Unknown paths.** With history routing, the host must answer every path with `index.html`. The best hosts do that with status 200; `dist/_redirects` (`/* /index.html 200`) sets it up on Netlify and Cloudflare Pages. Hosts that only offer a 404 page, such as GitHub Pages, use `dist/404.html`, a copy of `index.html`: the page works, but deep links come back with status 404, which search engines don't index. Publish the site instead (below), or use hash routing.

**Sign-in.** Sign-in links and OAuth return to the page the reader started from. Add your site's address to the redirect URLs in your Supabase project's Auth settings (for the preview in Obsidian: `http://127.0.0.1:<port>`, the address in **Settings → osBase CMS → Website → Preview in Obsidian**). A sign-in link works only in the browser where the reader asked for it; opened anywhere else, the app takes the code out of the address and says so.

**Sitemap.** A published site has its own `sitemap.xml` and `robots.txt`. For a plain upload, `dist/robots.txt` is a template: replace `%SITEMAP_URL%` with your site's sitemap and remove the `#`:

```
Sitemap: https://your-project.supabase.co/rest/v1/rpc/cms_sitemap?site=your-vault-id&apikey=sb_publishable_your-publishable-key
```

Against API 3 the parameter is `vault_id=your-vault-id`.

**Preview in Obsidian.** The plugin opens this same build in its own tab and passes the configuration in the fragment instead of `config.json`: `#/<cms path>&cms=<base64url JSON>` (or `#cms=…` alone). The app reads it only on `127.0.0.1` and `localhost` and in `blob:` and `about:` documents (such as `about:srcdoc`), which carry the origin of the page that made them, so no link from outside can open your site's origin with them; it takes `cms=` out of the address at once and keeps the route. Anywhere else the app removes and ignores it, so a link can't point a deployed site at another server.

The preview's configuration may carry `accessToken`, a short-lived access token of the editor's SupaBase Jump sign-in, so the preview reads as that editor (members-only pages, drafts, the editors' live updates). The app sends it with every request, signs media and joins Realtime with it, hides **Sign in** and **Account**, and never stores or refreshes it. If it expires anyway, the app reads anonymously until a new one arrives. Before it expires, the plugin sets a new fragment (with `location.replace`, so it adds no history entry), `#<current route>&cms=<base64url JSON>` with the same `supabaseUrl` and `vaultId` and the new `accessToken`; the app swaps the token without a reload. A fragment for another server or vault id is ignored. The plugin never sends the refresh token: two clients refreshing one token would trip Supabase's reuse detection and sign Jump out.

In preview mode (`"preview": true`) inside a frame, the app tells the parent frame the CMS address on screen and the page's title, once after start, after every navigation and whenever the title changes: `window.parent.postMessage({ type: 'osbase-cms:route', path: '/en/about', title: 'About – Crumb & Co' }, '*')`. The parent may be on another origin and cannot read the frame's address itself; the message carries nothing else. Outside preview mode or outside a frame the app sends nothing.

The app also runs in a sandboxed frame without `allow-same-origin` (an opaque origin), where every access to `localStorage` and `sessionStorage` throws: it then reads anonymously, or with the lent `accessToken`, and stores nothing.

### Publish a site to a static host

`node export/publish.js <out> [--images copy|alt]` writes a whole site into the folder `<out>`, for a host that serves `x.html` for the address `/x` and `404.html` for any other, such as GitHub Pages from a branch. It runs in the unpacked release zip with plain Node 22 or later and no `node_modules`: `vite.export.config.ts` builds `src/export/publish.ts` into `dist/export/publish.js` with every library bundled, happy-dom too. It loads its renderer `export/render.js` beside it and the app's files (`index.html`, the assets) from the folder above it. In a checkout, `npm run publish:site -- <out>` (`scripts/publish.mjs`, after `npm run build`) runs the same file on `dist/`. It reads the CMS anonymously, with the publishable key, and needs API 2.5 or 3.x. The plugin's workflow **Website** (`.github/workflows/pages.yml` on `main`) runs it, with a release of this app, for the project's own docs and commits the folder to the branch `gh-pages`.

The CMS comes from the variables below. When none of them is set, it comes from a `config.json` beside `index.html` (`supabaseUrl`, `key`, `vaultId`, as in Deploy). The variables win over the file.

| Variable | Meaning |
|---|---|
| `PUBLISH_SUPABASE_URL` | the Supabase URL |
| `PUBLISH_SUPABASE_KEY` | its publishable key |
| `PUBLISH_CMS_VAULT_ID` | the vault id (SupaBase Jump's settings) |

The folder holds:

- an HTML file for every public address of `cms_paths` (`/en/docs` → `en/docs.html`, and `en/docs/index.html` as well when pages sit below it), with the page as the app draws it and its full head: title, description, canonical, hreflang, Open Graph, JSON-LD and the theme. It is rendered by `src/export/render.tsx` with the app's own views (`vite.export.config.ts` builds it into `dist/export/render.js`, outside the first page and its budgets);
- a copy of each image those pages show, in `media/<hash>.<ext>`. The bucket SupaBase Jump uploads to is not public (`/storage/v1/object/public/` answers 400), so a page can't point at Storage without a signature that expires. SVGs are never copied: a file on the site's own origin would run its scripts there when opened. The snapshot carries each as a `data:` URL instead, and the app signs it as on any page;
- the app's assets, `config.json`, `404.html` (the app, with `noindex`: it shows a page made after the publish), `robots.txt`, `.nojekyll`, and `sitemap.xml` and `feed-<lang>.xml` from `cms_sitemap` and `cms_feed`.

`--images copy` is the default and works as described above. `--images alt` writes the machine version, for readers that take text only, such as crawlers, language models and archives. It copies no image (no `media/` folder) and carries no SVG as a `data:` URL. Each image in a snapshot becomes its alt text, as text (`<span data-cms-alt>`), and a caption stays beside it. An image without alt text is left out. No page names a social image (no `og:image`, `twitter:card` or JSON-LD `image`). Everything else is the same. In a browser with JavaScript the app still shows each image, signed as on any page (`src/export/alt.ts`).

#### Publish a machine version from CI

For developers and workflows. A site's owner never runs this: the plugin publishes for them. Use the release `webapp-<v>` of this app, with no checkout and no `npm ci`:

```bash
v=1.0.1
gh release download "webapp-$v" -R knifflig/osbase-cms -p "website-$v.zip" -p "website-$v.zip.sha256"
sha256sum -c "website-$v.zip.sha256"
mkdir site && unzip -q "website-$v.zip" -d site
# the CMS: a config.json beside index.html (publishable key only), or the PUBLISH_* variables
printf '{"supabaseUrl":"%s","key":"%s","vaultId":"%s"}' "$SUPABASE_URL" "$SUPABASE_PUBLISHABLE_KEY" "$CMS_VAULT_ID" > site/config.json
(cd site && node export/publish.js ../out --images alt)
```

Then deploy `out/` (for GitHub Pages, commit it to the branch it serves). The run prints the number of pages, never the key, and exits non-zero on any CMS error.

The base path comes from the site's address in the CMS (**Settings → osBase CMS → Website**); without one the publish fails and says so. It also fails on an address whose file the site needs for something else (`/404`, `/index`, any `…/index`), on two addresses that would be the same file, and on any CMS error, after naming every page that failed. It never prints the key.

**What a reader sees.** The snapshot in each file is for readers without JavaScript: search engines, link previews, readers who turned it off. A browser with JavaScript never shows it, because the content has usually changed since the publish (editors write in Obsidian and watch the site):

- an inline script right after the boot script marks the page as waiting before the first paint, which takes the snapshot out of the page (`display: none`; its images load lazily, so they take no bandwidth from the app). The page's background already has the theme's colours;
- the app renders the current page into a hidden container (`src/main.tsx`) and waits until it has settled: the view committed, no read on its way, no image to sign, no skeleton, no lazy part still loading (`src/app/reveal.ts`). Then it shows its render in the snapshot's place, in one frame. A first page that ends in a message (a read that failed, a page the CMS no longer has, redirects in a circle) counts as settled once the message is in: the current error is truer than an old page. The warm-up waits until then;
- an image whose file is unchanged since the publish shows its copy, the file the snapshot names, and is never signed; a file changed since is signed as usual (`src/media/copies.ts`);
- one deadline a reader can see: when the page has not settled 3 s after its load began, the snapshot shows, with a warning in the console, whatever held the app back (no answer from the CMS, a script that didn't load). The inline script counts it, so it holds when no script of the app runs at all; a part of the waiting state that doesn't load, or an app that can't start, shows the snapshot at once. While the snapshot is shown its links are the browser's: a click loads that address's own published page, never a page of the hidden app. The app's render takes the snapshot's place as soon as it has settled after all;
- after its first page is in, the app waits at most 10 s for it to settle (an image that never answers), then shows its render as it is.

3 s is the plan's figure: long enough for the CMS's two first answers and the page's reads on a slow connection, short enough that a reader without the CMS gets the page before they give up. The 10 s is no deadline a reader sees, since the snapshot already shows by then.

The page comes complete in one step instead of the page's own answer first and its other reads (authors, cards) after it, so it appears later than the first content of the app shell, and about when the app shell is complete. `npm run test:published` measures both (`e2e/published.spec.ts`):

```bash
node scripts/publish.mjs /tmp/site --site-url http://localhost:4300/site   # --site-url: tests only (also: node dist/export/publish.js)
PUBLISHED_DIR=/tmp/site npm run test:published
```

It serves the folder the way GitHub Pages serves a branch (`e2e/pages-server.mjs`) and checks, on every frame, that a page whose snapshot no longer matches the CMS is never seen; that nothing shifts; that the page's images are copies; the page without JavaScript, every address of the sitemap and an unknown one; and the snapshot after 3 s without a CMS. `PUBLISHED_TODAY_DIR` (the build with `<base href="/today/">` and a `config.json`) adds the time-to-content comparison.

The failure cases run without a live CMS, also in CI: `npm run test:published:fixture` (after `npm run build`) publishes the Crumb & Co fixture (`src/cms/fixtures/crumb.json`, `e2e/fixture-cms.mjs`) into `dist-published/` and answers the app's CMS requests from it (`e2e/published-fixture.spec.ts`): an entry, a listing, the home page and a second published page never seen as published; a first read that fails or finds nothing; no answer, the snapshot's links, the late answer and the give-up; a part of the waiting state that doesn't load.

## Release

The app is released apart from the plugin, from this branch, by two workflows:

- **Prerelease** (`.github/workflows/prerelease.yml`) runs on every push to `webapp`. The version is `package.json`'s; when `webapp-<version>` is released already it only says so in a notice and makes nothing; any other problem fails the run. Otherwise it runs the checks, builds the app, packs `website-<version>.zip` (`scripts/website-zip.mjs`) with its `website-<version>.zip.sha256`, attests the zip and publishes the prerelease `webapp-<version>-pre.<n>` on the pushed commit (n counts on from the highest prerelease of that version, `scripts/prerelease-tag.sh`), with the version's section of `CHANGELOG.md` as its notes. It is a published prerelease, not a draft: prerelease builds of the plugin download it.
- **Promote** (`promote.yml`, target `webapp`, on the plugin's branch `main`, since GitHub lists a workflow you start by hand only from the default branch; run it with target `webapp` and the tag of a prerelease) publishes that prerelease as the release `webapp-<version>` on the same commit, with the same two files byte for byte, after checking the zip against its `.sha256`.

The zip holds `dist/` (without Vite's `.vite/` manifest and the source maps) and `status/status.css` (`dist-status/status.css`). It is deterministic: entries sorted, one fixed timestamp, level 9, so the same build gives the same hash. The plugin pins one release by its version and that hash: a released plugin only a released app, a prerelease of the plugin a prerelease too, a development build of the plugin the local checkout's `dist/`.

To release a new version: raise `version` in `package.json` (`npm version --no-git-tag-version <x.y.z>`), add its section `## [<x.y.z>] - <date>` to `CHANGELOG.md`, and push to `webapp` (or merge into it). Each push makes the next prerelease of that version; promote the one you have tested.

## Design and theme

The app looks like the [obase-cms-starter](https://github.com/knifflig/obase-cms-starter) template (its `app/globals.css` at `cfe1dd1`): neutral ink on white, one signal blue, hairline rules, Schibsted Grotesk for headings and text, JetBrains Mono for code. The tokens are in `src/styles.css`; components read only their names.

The site's theme (the plugin's theme settings, sent as `theme_css` by `cms_shell`) sets on `:root`:

| Token | Used for |
|---|---|
| `--ground`, `--ink`, `--ink-muted` | the page's background, its text, secondary text |
| `--signal` | the current menu item, focus, link hover |
| `--rule`, `--raised` | hairlines, the one raised surface (code, image wells, callouts) |
| `--primary`, `--primary-foreground` | buttons |
| `--radius` | corners |
| `--font-display`, `--font-body`, `--font-code`, `--font-ui` | headings, running text, code, and menus, buttons and labels (`--font-ui` is `--font-body` unless set); custom fonts arrive as `@font-face` rules before the `:root` rule: a font from an https address as it is, a font file of the vault as `url("cms-media:<Storage key>")`, which the app signs like any CMS file and writes into `<style id="cms-fonts">` (`src/components/site/theme-fonts.tsx`); one it can't sign is left out |
| `--link` | links in a note's body (`--ink` unless set) |
| `--font-size-base`, `--type-ratio` | a modular type scale: step n is base × ratioⁿ (ratio 1.2 unless set), the three largest steps smaller on narrow screens; without a base the fluid default scale |
| `--measure` | the line length of a note's body (`62ch` unless set) |

A page that can have a cover (a blog's overview, a category, an author, a post, a page of a multipage post) shows it in a fixed square slot left of its title and description (round for a category or an author), so the title stays at the same height with and without one. Without a cover there is no slot and no empty placeholder; between such pages the slot fades in and the text slides aside with a short fade (not with reduced motion). A card in a grid without an image shows its text only, with no empty frame, even next to cards that have one (titles in a row may start at different heights). An author without a picture shows the name only, beside a post and in the author box at its end; a picture fades in and the name moves in beside it. The slot stays beside the title on narrow screens too (4.5rem square, 6.5rem from `lg` up) instead of stacking above it, so the title never moves down. A post's wide image is its `banner`; a plain page (`pages/`) keeps its cover as a wide image at the top. A page only editors see has its status after the title: **Draft** (`draft`), **Expired** (`expires` has passed), **Scheduled** (it has a `date`) or else **Draft**. The header shows the site's logo and sets the favicon from the CMS settings (an image, a URL or an emoji; a Lucide icon name gives none yet). SVG files come from Storage as `text/plain`, which browsers don't draw, so the app reads them and hands them to the page as `data:` URLs.

`cms_shell` (API 2.4) also says, per language, whether pages show their title block (`show_titles`; when it is false, a page's own `# …` is its visible title, while the browser tab, Open Graph and JSON-LD keep the entry's title), the dark scheme's logo (`logo_dark`, shown by the system's dark mode and by the theme toggle), whether the footer hides its reference (`hide_reference`), and where each menu's items sit on wide screens (`menu_orientation`: left, middle or right, middle by default; narrow screens keep the menu sheet). A CMS before 2.4 sends none of these, and the app shows titles, centres the menus and shows the reference.

**Sign in.** The plugin's header and footer menus each have a Sign in item the site owner can hide and drag to any place; by default it is shown, last, in the header and hidden in the footer. `cms_menus` (API 2.5) gives a shown one a row of `kind` `sign-in` at its place, and the app puts its sign-in button there: in the header bar from `lg` up, in the menu sheet on narrow screens (and whenever the header menu doesn't fit), and in the footer. It reads **Sign in**, or **Account** for a signed-in reader, from the app's messages, and opens the account dialog. A hidden item gives no row and no button. A CMS before 2.5 has no such rows, and the app keeps one sign-in button at the header's end, as before. The preview in Obsidian, which borrows the editor's sign-in, shows no button. The footer's reference, on its right, says "Built with osBase CMS in Obsidian", a version and "★ Star on GitHub", a plain link to the plugin's repository. The version is the plugin's, when the config names it (`pluginVersion`, which the plugin sets), else this app's own (`package.json`, at build time).

Every surface reads these, also the skeleton in `index.html` before the app has mounted. `e2e/theme.spec.ts` checks it with a theme that sets them all.

## HTML in notes

A note may contain HTML: a hero, columns, styled text, links. `src/markdown/html.ts` parses it (rehype-raw) and keeps only what an allowlist names (rehype-sanitize, plus a filter of `style` declarations); `src/markdown/html.test.ts` has a test for each rule.

- **Tags:** `div`, `span`, `section`, `p`, `a`, `br`, `strong`, `em`, `b`, `i`, `img`, `figure`, `figcaption`, `details`, `summary`, tables, lists, `h1`–`h6`, `blockquote`, `code`, `pre`, and what markdown itself makes. `script`, `style`, `iframe`, `object`, `embed`, inline `svg`, forms and media elements are removed with their content; any other tag leaves its text.
- **Attributes:** `style`, `class`, `href`, `title`, `alt`, `src`, `width`, `height`, `id`. No `on*` handler. An `id` may not be one of the app's own (`root`, `main`, `cms-theme`, `cms-fonts`, `__cms`) or the id a heading of the same note gets from its text (`## Our story` is `our-story`); such an id is dropped.
- **Classes:** only these, so a note can't use the app's own utility classes (`fixed inset-0` would cover the page):
  - `cms-hero`: a block of two columns on a wide screen, stacked on a phone, centred vertically;
  - `cms-columns`: as many columns of at least 16rem as fit;
  - `cms-card`: a raised box on a hairline, like a callout;
  - and what markdown itself makes (`callout`, `language-…`, `task-list-item`, `contains-task-list`, `footnotes`, `sr-only`).

  Any other class is dropped. The body is its own layout box (`contain: layout`), so nothing in it can sit over the header.
- **Addresses:** links may be relative, `#anchors`, `https:`, `http:`, `mailto:` or `tel:`; never `javascript:` or `data:`. Images load only from the site and its Supabase project, as in markdown: an image from another host becomes a link.
- **`style`:** type, colour, spacing, border, flex and grid, sizing, `text-align`, `opacity`, `transform`, `transition`, `animation` and custom properties. Never `url()`, `image-set()`, `expression()`, `@import`, escapes or comments (a style with a comment is dropped whole), nor a value with an unclosed quote or bracket or a `;`; `position` only `static` or `relative`. The declarations are read by the same parser that renders them. Write colours as theme tokens (`color: var(--signal)`) and the HTML follows the theme and dark mode.
- **Vault images:** `<img src="hero-card.svg">` naming a file of the vault shows that file, signed like `![[hero-card.svg]]`, with the `<img>`'s own `style`, `class`, `width` and `height`. The page's own files are found by name; any other is looked up in `cms_media` by name. An animated SVG keeps its CSS animation (an `<img>` runs it, but never the SVG's scripts).
- Markdown between HTML blocks works when blank lines separate them, as in Obsidian.

The parser and the sanitizer load in a chunk of their own, only for a body with HTML, so the markdown chunk stays within its budget.

## Search engines and link previews

The app renders in the browser, and that has costs:

- **A published site** (above) has every public page's text and head in its HTML, its own sitemap and robots.txt, and answers each address with status 200.
- **Otherwise JavaScript only.** Each page's title, description, canonical address, hreflang, Open Graph, JSON-LD and `noindex` are set by JavaScript. Google runs it and indexes the pages, but days later than static HTML; crawlers without JavaScript (AI crawlers, link previews in chat apps) see only the site-level tags in `index.html`, and the sitemap lives on the Supabase host (`cms_sitemap`), which crawlers accept when `robots.txt` names it.
- With hash routing and no site address in the CMS settings, pages get no canonical address, `og:url` or hreflang.
- **Categories under each blog.** A blog's category tabs lead to the category under that blog: `/en/recipes/categories/bread` lists only the recipes in Bread, `/en/journal/categories/bread` only the Journal's posts, and `/en/categories/bread` still lists every blog's. The app composes these addresses from `cms_paths` (a blog's overview, then a collection entry's address without the language prefix) when `cms_resolve` finds nothing there, so a real page at the address always wins. Such a page exists only for a category that at least one of the blog's posts is in (`category`); any other address of this shape, like `/en/recipes/authors/x`, is not found. Its language switcher and hreflang alternates lead to the category's translation under the same blog (`/de/rezepte/kategorien/brot`), or to the translation's own address where that blog has no overview in the language. Each is canonical at its own address, but `cms_sitemap` and `cms_paths` don't list them.

## Privacy

An anonymous visitor gets no cookies and nothing in web storage, and the app makes no requests to third parties: fonts are bundled. After someone signs in, Supabase keeps their session in `localStorage`. That is needed for the sign-in and needs no consent banner. Share tokens (`?share=` or `#share=`) and the preview's lent `accessToken` are taken out of the address at once and kept in memory only. The footer's "Star on GitHub" is a plain link with no live star count, so a visitor's browser contacts GitHub only when they click it. `npm run check:bundle` fails when a built module writes web storage or names a third-party host, other than the listed exceptions.

## Budgets

| What | Limit | Checked by |
|---|---|---|
| JavaScript of the first page: the entry chunk and its static imports | 87 KB gzipped | `npm run size` (`.size-limit.js`) |
| CSS of the first page | 19 KB gzipped | `npm run size` |
| The markdown chunk (an entry's body: the markdown pipeline and its renderer), which loads beside the first page | 60 KB gzipped | `npm run size` |
| The inline boot script in `index.html` | 2,400 bytes, 1,536 gzipped | `npm run build` (`vite/boot-inline.ts`) |
| A published page's waiting state | its own inline script, only in published pages (`src/export/files.ts`); `src/app/reveal.ts` and `src/media/copies.ts` load as chunks of their own, only there | `npm run size` |
| supabase-js | not in the first page | `npm run check:bundle` |
| HTML in notes (rehype-raw and rehype-sanitize) | loaded only for a body with HTML, never with the first page | `src/markdown/markdown.ts` (`loadHtml`) |

Supabase's client, sign-in, live updates and the component gallery load in their own chunks, after the first page. So does the warm-up: once the first page has painted, in idle time and one or two at a time, it reads the pages a reader is likely to open next (their CMS answer, their view's chunk and the view's other reads) into memory, the pages the current one links to first, so they open complete and without layout shift. In the preview that is every page of the site (up to 300), on a public site the menus' targets. Their images follow in a queue of their own, two at a time at low priority while the tab is visible, signed through the same signer as the views (so with the URL the page will render, never one about to expire) and fetched with `new Image()` into the HTTP cache (Storage answers a signed URL with `Expires` at the signature's end): in the preview the current page's own lazy images first, then the covers and card images of the pages it links to, then those of the other pages, then the rest of their images, at most 400 images a visit; on a public site only the first 12 covers and card images of the menus' pages (about 2.4 MB for the example's photos). A cap of bytes, counted at a byte per pixel since Storage does not tell the browser the size, only stops unusually large files. The warm-up waits while a navigation loads and does nothing with Save-Data or on 2G. The views, the validation of the CMS's answers (zod) and the markdown chunk with its stylesheet load in parallel with the first page's data; Shiki loads only for a page with code.

## Components

The source holds only the ReUI components and shadcn primitives the app uses (`src/components/ui`, `src/components/reui`), and the Icon tile the plugin's status pages take their look from (`vite/status-css.ts`): the app keeps no code it doesn't use. The gallery shows them. Only the ones the app imports are built:

- Import each component from its own file (`@/components/ui/button`); there are no barrel files. Import icons one by one from `lucide-react`.
- Tailwind scans only the modules of the production build (`vite/tailwind-sources.ts`), so unused components add no CSS.
- `npm run check:bundle` fails when an unused component's module or classes reach `dist/`.

`npm run ui:sync` updates the components in the source with the pinned shadcn CLI, and `npm run ui:sync -- @reui/<name>` adds one when the app is about to use it. It writes nothing without `--apply`: first it shows the plan and a diff for every file that differs. A file you changed is kept unless you name it with `--overwrite <file>`. Parts the site builds from these components go in `src/components/site/`.
