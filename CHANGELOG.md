# Changelog

All notable changes to osBase CMS will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.2] - 2026-12-27

### Changed

- A site is named by its SupaBase Jump vault id, nothing else. The website preview and the setup helper use the vault id from SupaBase Jump's settings and no longer look up a name of the site in the database; a site registered under a name of its own (`cms.register_site(vault id, name)`) is found only once it is registered under its vault id. To put your website online, `config.json` names the site with `vaultId`, the **Vault ID** in SupaBase Jump's settings (web app 1.0.1 or later), so no SQL is needed to find it.
- The plugin asks the database for its API version (`cms_api_version`) and names the vault id as that version does: `p_site` up to API 2, `p_vault_id` from API 3.
- The website is web app 1.0.1: it names the site by `vaultId`, and its zip carries a publisher for the Website workflow.

### For developers

- The prerelease workflow takes its version from `CHANGELOG.md`: the first dated heading `## [x.y.z] - YYYY-MM-DD` (`scripts/release-version.sh`). A version listed as unreleased is never taken; when the latest dated version is released already, a push to `main` ends successfully with a notice and does nothing. `manifest.json` must have that version.
- `supabase/versions/SHA256SUMS` lists `cms.v5.sql`, which 1.1.0 and 1.1.1 ship, so it can no longer change by accident. `npm test` now requires the latest setup SQL to be listed as soon as the plugin version that bundles it is released.
- The README's release badge shows the latest plugin release only, no prerelease and no web app release.
- The project website is published from a released web app: the workflow **Website** takes a web app `version` (1.0.1 or later), runs the publisher in that release's zip and deploys to GitHub Pages with GitHub's own actions. It runs no code of this repository, and the branch `gh-pages` is no longer used. The workflow has its own version (1.1.0), shown in each run's name and in the site's `osbase.json`, and works in any repository, even an empty one, with the repository variables `OSBASE_SUPABASE_URL`, `OSBASE_SUPABASE_KEY` and `OSBASE_CMS_VAULT_ID` (the vault id in SupaBase Jump's settings); it writes `config.json` with `vaultId`.
- Each development session registers its site under its vault id (`cms.register_site('crumb-<id>')`), and its web app's `config.json` has `vaultId`. `scripts/session.sh vault-id` prints it.

## [1.1.1] - 2026-12-24

A patch for the release itself. Nothing changes in the plugin's settings or in the database: no new setup SQL to run.

### Fixed

- The released `main.js` can be rebuilt from source byte for byte. Obsidian's release check builds it with `npm ci && npm run build` and found a different file for 1.1.0, because the build wrote in the website's checksum from CI, the folder it was built in and the commit. It now depends on committed files only.
- The plugin's release carries only the three files Obsidian downloads: `main.js`, `manifest.json` and `styles.css`.

### Changed

- The website has its own releases and version numbers, `webapp-<version>`. The plugin downloads the build it was made with, `website-<version>.zip` of that web app release, and checks it against the checksum in `main.js`. To put your website online, download the zip from the latest `webapp-<version>` release.
- The website's footer shows the plugin's version next to its own.
- A custom app keeps the contract of 1.1.0: `website-<version>.zip` on its repository's release of your plugin version.

### For developers

- The web app moved from `pkg/website/` to the orphan branch `webapp`, with its own version, changelog and checks. A checkout's `./webapp` is a worktree of it (made by `scripts/setup.sh`), and `npm run build:dev` serves its `webapp/dist`. `main` pins one web app release in `pkg/webapp/` with `npm run webapp:pin <version>`.
- Every push to `main` publishes a plugin prerelease `<version>-pre.<n>` for BRAT, every push to `webapp` a web app prerelease `webapp-<version>-pre.<n>`. A push to `main` whose version is released already ends with a notice and releases nothing. The manual workflow **Promote** (`promote.yml`, target `webapp` or `plugin`) turns a prerelease into the release.
- The plugin pins one web app build, by its version and the SHA-256 of its zip. A prerelease of the plugin downloads it from `webapp-<pinned version>`, a released plugin from the web app release `webapp-<x.y.z>`, which carries the same zip once promoted. So promoting the web app needs no new pin and no new plugin prerelease; promote the web app before the plugin.

## [1.1.0] - 2026-12-24

osBase CMS now comes with a website and shows it in Obsidian: click the globe in a note's header and its page opens beside the note, drafts included. Give the website your own look under **Settings → osBase CMS → Publishing**, then put it on any static host.

Run the new setup SQL (**Show setup SQL**) once after updating the plugin. It updates a database set up with osBase CMS 1.0.3 in place and keeps your sites, old addresses and logs.

### Added

**Website preview in Obsidian**

- **Show on website** (the globe in every note's header) shows the note's page of your website, on desktop and mobile. It needs no Web viewer.
- On a computer the page opens beside the note and follows the note you open, which opens on the left, also from the file explorer, a link or the quick switcher.
- With **Settings → Publishing → Show on website** set to **In the same tab**, the globe turns the note's tab into its page and back. On a phone or tablet the page always takes the tab and runs apart from Obsidian and SupaBase Jump.
- The commands **Switch this tab between note and website**, **Show on website beside the note** (desktop) and **Open website** (the home page).
- The page's header reads **osBase CMS Preview** and has **Edit note** (the note of the page shown), **Reload** and, on a computer, **Open in browser**: the page from the local preview server, while Obsidian runs.
- The preview uses SupaBase Jump's Supabase address, publishable key and sign-in, so there is nothing to enter and you see your drafts and members-only notes.
- It finds your site under the key your vault is registered under, also a key of your own (`cms.register_site('<vault id>', '<key>')`).
- **Set up your website**: a checklist that checks SupaBase Jump, its sign-in, the database and the site, shows only the current step with a button for its fix, and loads the website once every step is done. **Copy setup SQL** and **Copy registration SQL** put the SQL on your clipboard; if the clipboard refuses, the SQL shows in a box to copy from.
- A page for a note that isn't on your website, saying why and what to do, and one for a website that can't load, with **Try again**. Both follow the theme and Obsidian's light or dark mode.
- The website is downloaded once per plugin version from the GitHub release, checked against its SHA-256 and kept outside your vault. A download larger than 100 MB is refused.

**Publishing settings**

- A settings page Publishing, above Logging, with the sections Preview, Website and App settings.
- **Previews** turns the whole preview off (globes, commands, open previews and the website on your computer) and on again, without reloading the plugin.
- **Address on this computer** shows where the website runs, with a button to copy it.
- **Live update** lets open pages of your website update themselves after a sync, through private Realtime channels.
- **Use custom app**, off by default, replaces the website app osBase CMS delivers with the release of a GitHub repository you name. **Custom app status** shows whether that release works; when it doesn't, the checklist gets the step **Custom app works**. A custom app has its own design, so the theme doesn't apply to it.
- The settings start with the plugin's version; a test version also shows its commit.

**Theme and fonts** (Publishing → Theme)

- A preset (Default, Mono, Forest, Ocean or Plum), density and corner radius, or the colours and fonts of a theme installed in Obsidian or of **Obsidian's current look**.
- **Colours**: each colour of the website, **Links** included, as Default, one of 13 named colours, or Custom with any hex code, another CSS colour or the colour picker.
- **Fonts**: a font for headings, text, code, and menus and buttons, from a searchable list of fonts your readers already have.
- **Custom fonts**: a `.woff2`, `.woff`, `.ttf` or `.otf` file of your vault (**Import** copies one from your device), loaded from your Supabase Storage, or a link to such a file.
- **Text size**, **Heading scale** and **Line length**.
- **Custom CSS**, written in the settings or taken from a `.css` file of your vault (at most 256 KB) that the plugin follows when it changes or is renamed. The database removes anything in it that loads from another host.

**Website app**

- A ready-made website: a static app with no content of its own that reads everything from your CMS in the browser and runs on any static host. Open pages update themselves after a sync. Each release carries it as `website-<version>.zip`.
- Signed-in members see members-only pages; editors see their drafts, with a **Draft**, **Scheduled** or **Expired** badge after the title.
- Categories under each base: `/en/recipes/categories/bread` lists only the recipes in Bread.
- The covers of posts, categories and authors sit beside the title, so the title stays at the same height. A page, card or author without an image gets no empty frame or round placeholder.
- HTML written in a note (a hero, columns, styled text), through an allowlist: no scripts, frames or images from other hosts. Theme variables such as `var(--signal)` work in it, and `<img src="hero-card.svg">` shows that file of your vault.
- The favicon from your settings, and the logo for dark mode.
- Pages come in without jumping, and the pages a reader is likely to open next are read ahead.
- A footer line "Built with osBase CMS in Obsidian" with the version and a "★ Star on GitHub" link. Visitors' browsers ask GitHub nothing until it is clicked.

**Menus and pages**

- **Settings → Pages → Show page titles**, off by default: each page writes its own heading, such as `# About us`.
- Each menu has an **Orientation** (left, middle or right): where its items line up on a wide screen.
- **Hide plugin reference** on the footer menu's page hides the footer line.
- **Logo for dark mode** under Website → Logo.
- A **Sign in** item in the header and footer menus, where your website puts its sign-in button. It is shown at the end of the header and hidden in the footer at first; drag it to another place or turn on **Hide**. It can't be deleted, and new items and Autosetup's pages go before it.
- **Enable JavaScript** under Other features, shown as coming in a later version. It will require the plugin JS Engine.

**Sharing and history**

- Each note's history: a version every time what your website shows of it changes (the newest 100 per note), readable as `cms_revisions`.
- Share a draft without publishing it: with a signed-in person by e-mail address or with a link, for one note or the whole site, with an optional end date.

**Database**

- `created` on every entry, set by the database.
- A sitemap (`cms_sitemap`) and an RSS feed per language (`cms_feed`), served as XML by your Supabase project.

### Changed

- The website API is version 2.5. It adds `cms_shell` (site, menus and theme in one request), `cms_sitemap`, `cms_feed`, `cms_note_paths` (every note's address, for the site's editors), `cms_site_key` (the key a vault's site is registered under, for its owner), the change messages, `logo_dark`, `show_titles` and `hide_reference` in `cms_site`, `menu_orientation`, links, type scale, line length and custom fonts in `cms_shell`'s theme, and `kind` in `cms_menus`, `sign-in` for a shown Sign in item.
- `updated` is set by the database from each note's history. The property `updated` is no longer read (Check this note reports it as `not-registered`); remove it from your notes. Only `date` and `expires` decide when a note is public.
- The plugin now uses the network, for the website preview only: it downloads the website, serves it on `127.0.0.1` on a computer (ports 47000–47999) and asks your Supabase project for your notes' addresses through SupaBase Jump's sign-in. The README lists it under Network use.
- The setup SQL is one file per database version, and the newest updates every earlier one in place.
- The settings page Features is now Other features.
- Autosetup puts the footer pages (Contact, Imprint, Privacy policy) in `pages/footer`, where they keep their addresses (`/contact`), and adds a draft About us page to an empty header menu. A page of that name your pages folder already has is listed instead of a new one.
- When the plugin starts for the first time, Autosetup shows its notice only when it made something.

### Fixed

- A link to a heading of the same page, such as the How-to pages' "On this page", `[[#Heading]]` or a footnote, no longer leads to the home page.
- A `date` or `expires` without a time zone, such as `2026-12-24 09:00`, is read as UTC, whatever time zone your database runs in. A new note's date is never ahead of UTC, so a new post isn't Scheduled by mistake.

### For developers

- The website app is in `pkg/website/`, with its own lint, unit tests, Playwright tests, bundle check and size budget, all in Checks. It keeps only the components it uses; `npm run ui:sync -- @reui/<name>` adds one. A pushed tag makes a draft release, published by hand on GitHub; it attaches `website-<version>.zip` and its `.sha256`, and `scripts/release-check.sh` checks the download through BRAT.
- The setup SQL is in `supabase/versions/`: `cms.v4.sql` is 1.0.3, frozen by `SHA256SUMS`, and `cms.v5.sql` ships. `npm run test:db` updates each released version to the latest; new pgTAP suites cover dates, sharing and the website API.
- `pkg/website/scripts/publish.mjs` publishes a site as static files: a snapshot page for every public address (for search engines, link previews and readers without JavaScript), copies of the images they show, `sitemap.xml`, the feeds, `robots.txt` and a `404.html`. A reader with JavaScript sees the current content, never a stale snapshot. The workflow **Website** publishes this project's documentation that way.
- `docs/`, the old website, is removed.
- `npm run lint:obsidian` lints the repository like the community directory's automated review: its source-code scan, run with only the root's dependencies like the review, and its CSS lint for Obsidian 1.11.4's Chromium. In `pkg/website` it lints the website app with its types. Both report no Errors and no warnings; Checks and `scripts/release-check.sh` fail on any. The website's exceptions are listed with their reasons in `pkg/website/scanner-exceptions.json`:
    - Obsidian-only APIs (`requestUrl`, `createEl`), which a website in a browser doesn't have;
    - Node-side files of the publisher and the e2e setup;
    - Tailwind's input at-rules;
    - two link-underline styles;
    - the reduced-motion `!important`.

## [1.0.3] - 2026-12-21

Initial public release. osBase CMS is a realtime website editor, right in your Obsidian vault. Write your pages, blog posts, menus and authors as notes and mark each one as Draft, Scheduled or Published. SupaBase Jump copies them to your own Supabase project, and your website reads them from there when a visitor opens a page, so a fixed typo or a new post shows up as soon as Obsidian has synced.

You need Obsidian 1.13.2 or newer (desktop or mobile), [SupaBase Jump](https://github.com/brianstm/obsidian-supabase-jump) with **Sync settings, themes and plugins** turned on, a Supabase project (the free plan is enough) and a website that reads your content. [Start](https://knifflig.github.io/osbase-cms/en/start) sets everything up in three short lessons.

### Added

- Pages, posts and header and footer menus, from the folders `pages` and `content`
- Drafts, publish dates in the future and end dates
- Collections such as authors and categories, which your website can list and filter by
- Covers with alternative text, captions and credits, with image sizes filled in for you
- More than one language, each with its own addresses and home page
- Old addresses that lead to the new one when you rename or move a note
- Courses and series: one post with several chapters, each on its own page
- Notes for signed-in members only
- **Check this note** and **Check all content**, which say what keeps a note offline and how to fix it
- A dashboard, `CMS.base`, with every note and its status. With Bases CMS it shows cards
- **Autosetup**, which creates the folders, home page and footer pages you are missing
- **Show setup SQL** and **Show removal SQL**: one script sets up the database, the other removes it and leaves your notes alone
- The example vault Crumb & Co on the branch [`mockups`](https://github.com/knifflig/osbase-cms/tree/mockups), a small bakery that shows every feature
- The plugin makes no network requests and collects no data. Your content stays in your vault and your own Supabase project
