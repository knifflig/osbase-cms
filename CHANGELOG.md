# Changelog

All notable changes to osBase CMS will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

Run the new setup SQL (**Show setup SQL**) once after updating the plugin. It updates a database set up with osBase CMS 1.0.3 in place and keeps your sites, old addresses and logs.

### Added

- Each note's history: the database keeps a version every time what your website shows of a note changes (the newest 100 per note), readable as `cms_revisions`
- Share a draft without publishing it: with a signed-in person by e-mail address, or with a link, for one note or the whole site, with an optional end date
- `created` on every entry, set by the database
- **Show on website** (the globe in every note's header): the note's page of your website in Obsidian, on desktop and mobile. On a computer it opens beside the note and follows the note you open (a note opened from the file explorer, a link or the quick switcher opens on the left, also while the page is selected), or, with **Settings → Publishing → Show on website** set to **In the same tab**, it turns the note's tab into its page and back; on a phone or tablet it always takes the tab. **Switch this tab between note and website** and **Show on website beside the note** (desktop) do one or the other. **Edit note** opens the note of the page shown, **Open in browser** (desktop) the page in your browser, from the local preview server (in preview mode, while Obsidian runs), **Open website** the home page. The header says **osBase CMS Preview**; beside the note it has no back and forward buttons
- The preview uses SupaBase Jump's Supabase address and publishable key, so there is nothing to enter, and borrows Jump's sign-in to show your drafts and members-only notes. It needs no Web viewer. On mobile the page runs apart from Obsidian and SupaBase Jump, checked once when the plugin starts showing pages
- The website app in `app/`: a static website with no content of its own that reads everything from the CMS in the browser, runs on any static host, and updates open pages after a sync. Each release carries it as `website-<version>.zip`
- Your website's theme, set in Settings → Publishing → Theme: a preset (Default, Mono, Forest, Ocean or Plum), density and corner radius; under Colours, each colour as Default, one of 13 named colours or a custom colour code with a colour picker; under Fonts, a font for headings, text, code, and menus and buttons, from fonts your readers already have
- Your own CSS for the website, written in the settings or taken from a `.css` file in your vault (at most 256 KB). The plugin copies the file into the settings each time it changes and follows it when you rename it. The database cleans the CSS so it loads nothing from another host
- Live updates: after a sync the database tells open pages what changed, on private Realtime channels. Turn this off with Settings → Publishing → Live update
- Use custom app: a switch, off by default, and a GitHub repository whose release replaces the website app osBase CMS delivers, in the preview. A badge shows whether the custom app's release works, checked when the settings open, after a change and with a button. The check downloads only the release's `.sha256` when this device already has that build; a release larger than 100 MB is refused. A custom app has its own design, so the theme doesn't apply to it
- The settings page Publishing, above Logging, with the sections Preview (Previews, Show on website, Address on this computer, Live update) and App settings (Theme, Use custom app, Custom app repository)
- Previews: turn the whole website preview off (globes, commands, open previews and the website on your computer) and on again without reloading the plugin
- Address on this computer can be selected and copied with a button
- The settings start with the plugin's version; a test version also shows its commit
- **Set up your website** in the preview: a checklist that checks SupaBase Jump, its sign-in, the database and the site as you go, shows only the current step and has a button for each fix. The website appears by itself once every step is done
- A page in the preview for a note that isn't on your website, saying why and what to do, and one for a website that can't load (for example offline), with **Try again**
- The preview's pages (Set up your website, not on the website, can't load) have the website app's design and follow the theme settings and Obsidian's light or dark mode, also with a custom app. A custom app that can't be used adds the step **Custom app works** to the checklist, with **Check again** and **Use the app osBase CMS delivers**
- A sitemap (`cms_sitemap`) and an RSS feed per language (`cms_feed`), served as XML by your Supabase project
- A site registered under a key of its own (`cms.register_site('<vault id>', '<key>')`) works in the preview and the setup helper: the plugin asks the database which key the vault is registered under, and only while it can't say (SupaBase Jump signed out, an older database, offline) uses the key it found last, else the key made from the vault ID. A vault the database says is no site gets the setup helper's register step, also when another user's site has the key made from its vault ID
- The website app shows HTML written in a note (a hero, columns, styled text and links), through an allowlist: no scripts, frames, event handlers or `javascript:` links, no images from other hosts, and in `style` only type, colour, spacing, border, flex and grid, sizing and motion declarations without `url()`. Theme variables such as `var(--signal)` work in it, so it follows the theme and dark mode. `<img src="hero-card.svg">` naming a file in the vault shows that file, like `![[hero-card.svg]]`; an animated SVG keeps its animation
- The website app reads API 2.4 where the database sends it: pages without their title block when **Show page titles** is off (the note's own `# …` is the title; the browser tab and link previews keep the title), the menus' orientation (left, middle or right) on wide screens, a logo for dark mode, the link colour, type scale and line length of the theme, and custom fonts
- The website's footer says "Built with osBase CMS in Obsidian" with the version and a "★ Star on GitHub" link on its right, unless the footer menu's **Hide plugin reference** is on. The link is a plain link: visitors' browsers ask GitHub nothing until it is clicked

- Page titles are hidden on pages by default: each page writes its own heading, such as `# About us`. **Settings → Pages → Show page titles** shows the title property above the text again
- Each menu has an **Orientation** (left, middle or right, middle by default): where its items line up on a wide screen
- The footer shows "Built with osBase CMS in Obsidian", the plugin's version and a link to star it on GitHub (a link only: visitors make no request to GitHub). **Hide plugin reference** on the footer menu's page hides it
- **Logo for dark mode** under Website → Logo, next to the **Logo** for light mode
- A **Sign in** item in the header and footer menus: where your website's sign-in button sits. It is shown at the end of the header and hidden in the footer at first; drag it to another place, or turn on **Hide** on its page. It can't be deleted, and new items and Autosetup's pages go before it
- The website app puts the sign-in button at the Sign in item of the header (in the menu sheet on a phone) and the footer. With a database before API 2.5 it keeps its one button at the end of the header
- The theme's **Links** colour, **Text size**, **Heading scale** and **Line length**
- Every colour's Custom takes any hex code: `#rgb`, `#rgba`, `#rrggbb` and `#rrggbbaa`, besides other CSS colours and `light-dark()`
- A searchable font picker on Theme → Fonts, each font shown in itself, and **Custom fonts**: a font file of your vault (with **Import** from your device), served from your Supabase Storage, or a link to a `.woff2`, `.woff`, `.ttf` or `.otf` file (not a CSS file), each added with **Add to fonts**
- Presets from the themes installed in Obsidian (**Theme: <name>**) and **Obsidian's current look**: they fill in the colours and fonts for light and dark mode
- **Enable JavaScript** under Other features, shown as coming in a later version; it will require the plugin JS Engine. It can't be turned on yet (to do: the integration with JS Engine)

### Changed

- The website API is version 2.5: `cms_menus` (and `cms_shell`'s menus) add `kind`, `sign-in` for a menu's shown Sign in item, at its place, labelled `Sign in`, with no path or url. A hidden one has no row
- The website app draws no empty placeholder where a category, a post or an author has no image: no cover slot beside the title (the title keeps its height and the text comes in with a short transition) and no round well beside an author's name
- The website API is version 2.4 (2.5 above): `cms_site` adds `logo_dark`, `show_titles` and `hide_reference`, `cms_shell` adds `menu_orientation`, and its `theme_css` may set `--link`, `--font-size-base`, `--type-ratio` and `--measure` and start with `@font-face` rules for custom fonts, a vault font file's source written as `cms-media:<Storage key>` for the website to sign
- `updated` is set by the database from each note's history. The property `updated` is no longer read (Check this note reports it as `not-registered`); remove it from your notes. Only `date` and `expires` decide when a note is public
- The website API is version 2.3 (2.4 and 2.5 above). It adds `cms_shell` (site, menus and theme in one request), `cms_sitemap`, `cms_feed`, `cms_note_paths` (the address of every note, for the site's editors), `cms_site_key` (the key a vault's site is registered under, for its owner) and the change broadcasts
- The plugin now uses the network, for the website preview only: it downloads the website from the GitHub release once per version and checks its SHA-256, keeps it in the device's cache folder outside the vault (builds no vault on the device used for 30 days are removed), serves it on `127.0.0.1` on a computer (ports 47000–47999), and asks your Supabase project for the addresses of your notes through SupaBase Jump's sign-in. The README lists it under Network use
- The setup SQL is one file per database version, and each new version updates the earlier ones in place
- The settings page Features is now Other features; publishing has its own page
- Autosetup puts the footer pages (Contact, Imprint, Privacy policy) in `pages/footer`, where they keep their addresses (`/contact`), and adds a draft About us page to an empty header menu. A page of that name your pages folder already has (such as `pages/Imprint.md` from an earlier version) is listed instead of a new one. It still never overwrites a file and never adds to a menu you changed
- Settings that named a custom app before the switch Use custom app existed get it turned on once
- A device with an older plugin version may turn Use custom app back on while a repository is set: it reads the custom app from the repository alone. Update the plugin on every device that syncs the vault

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
