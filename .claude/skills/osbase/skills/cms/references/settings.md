# Settings, commands and database setup

Source: `src/core/settings/` (`CmsSettings`, `DEFAULT_SETTINGS`, `normalizeSettings`), `src/ui/settings/` (`tab.ts` and a file per page)
(the tab), `src/features/structure/manage.ts` (Autosetup), `src/features/structure/menus.ts` and
`src/core/menus.ts` (Autodiscover), `src/features/setup/plugins.ts` (complementary plugins'
Autosetup), `src/core/dashboard/base.ts`, `src/features/*/commands.ts`, `src/main.ts`; in SQL
`cms.default_config`, `cms.normalize_config`. Example: `vault/.obsidian/plugins/osbase-cms/data.json`.

## Contents

1. Where the settings live
2. Every setting and its default
3. The settings tab, as the reader sees it
4. Registering content bases, collections and properties
5. Commands
6. Database setup

## 1. Where the settings live

The plugin saves its settings in `<vault>/.obsidian/plugins/osbase-cms/data.json` (version 4).
SupaBase Jump syncs that file into `public.vault_files` when its option **Sync settings, themes and
plugins** is on; `cms.process_file` reads it into `cms.sites.config`, and a change to it reprocesses the
whole site. Without the synced file, or with invalid JSON in it, no note is processed and the site gets
the issue `no-settings`. The CMS itself works in the vault without SupaBase Jump: every setting and
command does; the settings tab's first entry, **Sync plugin**, shows how far the connection to a
database is.

Settings name notes and files by **vault path** (`pages/home.md`, `pages/_attachments/logo.svg`); the
database resolves them from the vault root. A `[[link]]` or a note's name is still accepted, but every
default and example uses the path.

Settings edited by hand or saved by an older version are normalised on load (missing fields get their
defaults, wrong types are replaced, names are trimmed, folders cleaned of extra slashes; a version-2
site title and description move into the main language's entry, an older `site.mainLanguage` moves
that language to the front of the list and is dropped, menus of the same key are merged). From
version 3: the menu `main` becomes `header` (unless there is a `header` already), menu items are put
in the order of their old `order` number (then dropped), a link property's `multiple: true|false`
becomes `type: list|single`, `site.icon` becomes `site.favicon`, and the area-wide
`content.attachments` and `collections.attachments` are dropped (each base and collection gets its own
`attachments`, default `_attachments`). The database normalises the same way (`cms.normalize_config`).

**Defaults.** A fresh install has exactly these, and they can't be deleted or renamed: the main
language (`en`), the menus `header` and `footer` (always first, in that order, each with its Sign in
item), the content base
`posts`, the collections `authors`, `categories`, `media`, the link properties `authors` and
`category` of every content base, and the property `links` of every collection. Normalising puts a
missing default back at the front of its list and keeps the user's order otherwise. On first run the
plugin runs **Autosetup** (section 5): the folders, the home page `pages/home.md`, the draft footer
pages `pages/footer/Contact.md`, `pages/footer/Imprint.md`, `pages/footer/Privacy policy.md`, listed in
the footer menu, and the draft page `pages/About us.md`, listed in the header menu, each before the
menu's Sign in item.

## 2. Every setting and its default

| Setting | Default | Meaning |
|---|---|---|
| `site.url` | empty | The website's address, e.g. `https://example.com`. |
| `site.languages[]` | `en` (`English`) only | Every language of the website, in order. **The first is the main language**: notes without `lang` are in it. Each has `code` (as in `lang`, e.g. `de`), `name` (the language's own name for a language switcher, e.g. `Deutsch`; a new language gets it from the runtime's `Intl.DisplayNames`; empty for an unknown code and for languages from older settings, and the list then shows the code), `title` and `description` of the website in that language, and `home`. An empty title or description falls back to the main language's. |
| `site.languages[].home` | `pages/home.md` (main language), `pages/home.<code>.md` (others) | The language's home page: the vault path of a page in that language. It gets the language's own address (`/en`, or `/` for an unprefixed main language). Empty, or not a page in that language (`bad-home`): the language uses the main language's home page (its address redirects there, 302). The main language must have one (`missing-home`). A language added in the settings gets `pages/home.<code>.md` (`lang: <code>`, `translationOf: "[[home]]"`, a draft) while its setting is the default and leads nowhere. |
| `site.languagePrefix` | `all` | Which addresses start with their language: `all` = every one (`/en/about`, home `/en`), `others` = all but the main language's (`/about`, home `/`). Changing it moves addresses; the old ones redirect. |
| `site.links[]` | none | Profiles and other sites, URLs. |
| `site.favicon` | empty | The favicon: the vault path of an image (SVG or PNG, e.g. `pages/_attachments/favicon.svg`) or a URL, an emoji, or a Lucide icon name. |
| `site.logo` | `{name: "", alt: "", path: "", wordmark: false}` | The logo, shown in the website's header and wherever a custom website needs it: `name` (what it stands for), `alt` (alternative text; empty: the file's media note `alt`), `path` (vault path of the logo file, e.g. `pages/_attachments/logo.svg`), `wordmark` (true: the logo shows the name, so the site title next to it is hidden). The same in every language. |
| `site.logoDark` | empty | The logo for dark mode: a vault path (or link), same rules as `site.logo.path` (an attachment, readable by anyone, `missing-media` when missing). Empty: the logo in both modes. `cms_site.logo_dark`. |
| `site.cover`, `site.coverAlt` | empty | Social image of the site (the vault path of an attachment, e.g. `pages/_attachments/cover.png`) and its alt text. |
| `pages.folder` | `pages` | Notes in it are pages. Must not be empty. |
| `pages.attachments` | `_attachments` | Inside the pages folder (`pages/_attachments`): new attachments of pages go here; notes here are not pages. Empty: no attachments folder (Obsidian's own setting applies). |
| `pages.properties[]` | none | Link properties of pages: `name`, `collection`, `type` (`single` or `list`). |
| `pages.showTitles` | `false` | Pages (area `page`, home included) show their title above the text. Off: no title block; each page writes its own heading (`# About us`) in the note, the `title` property still names the page in browser tabs, search results and menus. `cms_site.show_titles`. A value that is no boolean is off. |
| `menus[]` | `header`, `footer` | Each: `key` (websites ask for the menu by it), `orientation` (`left`, `middle` or `right`, default `middle`: where its items line up on a wide screen; `cms_shell.menu_orientation`), `items[]`; the footer menu also `hideReference` (default `false`; true hides the website's "Built with osBase CMS" reference, `cms_site.hide_reference`), the other menus don't have it. A menu shows exactly its items; nothing is added from folders. Of two menus with one key (version 2) the first gives `orientation` and `hideReference`. |
| `menus[].items[]` | the Sign in item | In list order (the order on the website): `target` (a note as vault path, wikilink or name; a content base's name; a public collection's name; or a URL), `label` (empty = the note's title, a listing's title in the menu's language from `names` (else the main language's, else its name), or the URL), `lang` (empty = every language), `items[]` (sub-items: `target`, `label`, as for items; they have their item's language). An item without target is left out with its sub-items. Items have no order number. **The Sign in item**: `{ "target": "@sign-in", "hidden": <boolean>, "label": "", "lang": "", "items": [] }`, where the website's sign-in button (**Sign in**, or **Account** once signed in) sits. Every default menu (`header`, `footer`) has exactly one; normalising adds a missing one last, `hidden: false` in the header and `hidden: true` in the footer, keeps the first one's place and `hidden` (not a boolean: the menu's default), drops any second one and any in another menu, and clears its label, language and sub-items; a sub-item that targets `@sign-in` is dropped. Only spaces around the target are trimmed (a tab or newline makes an ordinary target). The target `@sign-in` is reserved: a note or folder literally named "@sign-in" can't be a menu target, and the Sign in item never follows a rename. It can't be deleted. `hidden: true` leaves it out of the website (`cms_menus` has no row for it). Other items have no `hidden`. |
| `content.folder` | `content` | Holds one folder per content base. |
| `content.bases[]` | `posts` | Each: `name`, `names` (the listing's `title` and `description` per language code; none by default), `folder` (inside the content folder; default = name), `route` (address prefix; default = name in lower case), `attachments` (inside the base's folder; default `_attachments`, so `content/posts/_attachments`; empty: none), `properties[]` (link properties). |
| base properties | `authors` → collection `authors`, `list`; `category` → `categories`, `single` | Every content base has them; their collection and type are fixed. |
| `content.postAttachments` | `{on: false, folder: "_attachments"}` | Multipage content only: with `on`, each multipage post keeps its new attachments in `folder` inside the post's folder (`content/posts/My book/_attachments`); notes there are not processed. |
| `collections.folder` | `collections` | Holds one folder per collection. |
| `collections.items[]` | `authors`, `categories`, `media` | Each: `name`, `names` (as for content bases), `folder` (default = name), `kind` (`media` for the collection named `media`, else `entries`), `public` (entries get their own pages), `route`, `nested` (entries can sit below each other with `up`), `attachments` (inside the collection's folder; default `_attachments`), `properties[]` (typed: `name`, `type`). |
| collection properties | `links` (List) | Every collection has it; its type is fixed. |
| `authors` | public, route `authors` | |
| `categories` | public, route `categories`, nested | |
| `media` | kind `media`, never public | The built-in collection of media notes. |
| `features` | `{"multipage": false, "javascript": false}` | The optional features that are on: `multipage` (Multipage content; needs the Folder notes plugin enabled to turn on) and `javascript` (Enable JavaScript; will require the plugin JS Engine, `js-engine`; still to come: always `false`, whatever is stored). Unknown ids are dropped; a value that is no boolean is off. |
| `theme` | `preset` `default`, nothing else set | The website's theme (`src/core/settings/theme.ts`; Publishing → App settings → **Theme**). It applies to the app osBase CMS delivers; a custom app (`website.useCustomApp`, `website.app`) has its own design. `preset` (`default`, `mono`, `forest`, `ocean`, `plum`; `default` = the app's own design, no colour tokens written), `colors` (`background`, `foreground`, `muted`, `accent`, `link`, `border`, `surface`, `primary`, `primaryForeground`: a CSS colour each (any hex code `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, a name, a colour function, `light-dark(<light>, <dark>)`), `''` = the preset's (`link`: the text colour); a value that is no plain colour is dropped), `radius` (`0` or a number of `px`/`rem`/`em`; `''` = the preset's), `density` (`compact`, `comfortable`, `spacious`), `fonts` (`{headings, text, code, ui}`, each `default`, `system-sans`, `system-serif`, `rounded`, `humanist`, `slab` or `mono`: system font stacks, `THEME_FONT_STACKS`; `default` = the app's own font; or `custom:<name>` for a custom font of that name; an earlier version's pair name `sans`, `serif`, `classic` or `mono` is read as the new shape), `typeScale` (`{base, ratio}`: `base` a whole number of px from 14 to 22, `ratio` one of 1.125, 1.2, 1.25, 1.333; `null` = the app's own; `--font-size-base`, `--type-ratio`), `measure` (a whole number of `ch` from 50 to 90, `null` = the app's own; `--measure`), `customFonts` (`{enabled, fonts[]}`: `enabled` off by default; each font `{name, source, file, url}`: `name` letters, digits, spaces, `_` and `-`, starting with a letter or digit, at most 60, unique (an entry without one is dropped); `source` `file` (a `.woff2`, `.woff`, `.ttf` or `.otf` file of the vault, `file` its vault path, served from Storage like media) or `url` (`url` an https address of such a file without quotes, parentheses, spaces or fragment, else `''`); while `enabled`, each becomes an `@font-face` in `theme_css`), `customCss` (CSS written in the settings), `customCssSource` (`text` or `file`: which CSS the website gets), `customCssFile` (the vault path of a `.css` file; `''` = none), `customCssFileText` (the file's text as the plugin copied it last, at most 256 KB; `src/features/website/custom-css.ts`). The database builds `theme_css` from it (`cms_shell`, see `website.md`), with `customCss` for `text` and `customCssFileText` for `file`. Unknown names fall back to the defaults. |
| `live` | `true` | The database sends change broadcasts, so open pages of the website update themselves (`website.md`, "Live updates"). A value that is no boolean is on. |
| `website` | `{previews: true, useCustomApp: false, app: "", port: null, place: "beside"}` | The preview in Obsidian (**Show on website**; `src/core/settings/types.ts` `WebsiteSettings`). **Plugin only**: the database does not read it (`cms.normalize_config` leaves it out), so it is not in `supabase/fixtures/settings.json`. The Supabase URL and publishable key are SupaBase Jump's (an older `publishableKey` is dropped). `previews` (the whole preview: globes, commands, open previews, the local server; a value that is no boolean is on), `useCustomApp` (use the custom app of `app`; on with `app` empty counts as off, `appRepo`/`customAppActive` in `src/core/settings/defaults.ts`; settings without it get it on once when `app` is set, else off), `place` (`beside` or `tab`: where the preview opens on desktop; mobile always `tab`), `app` (a custom app: `owner/name` of the GitHub repository whose release of this plugin's version has `website-<version>.zip`, used instead of the app osBase CMS delivers while `useCustomApp` is on, kept while it is off; `''` = none, the delivered app from `knifflig/osbase-cms`; anything else, and that repository itself, becomes `''`. An earlier version's `releaseRepo` is read when `app` is missing), `port` (the local server's port, 1024–65535, chosen on first open and kept; else `null`). |
| `logging.debug` | off | Debug mode. Off: warnings and errors go to the log file and the Log tab, nothing to the developer console. On: the levels below apply. |
| `logging.levels` | file `debug`, view `debug`, console `debug` | The lowest level each target gets in debug mode: `trace`, `debug`, `info`, `warning`, `error`, `fatal`, or `off`. Targets: the log file, `view` = the **Log tab** in the right sidebar, the developer console. An older `notice` key is dropped. |
| `logging.areas` | none | Per area (`settings`, `notes`, `structure`, `check`, `dashboard`, `setup`, `vault`, `jump`, `log`, `website`) its own lowest level for every target that is on, in debug mode. |
| `logging.fileDays` | 7 | Days a log file is kept on the device (at least 1). |
| `logging.tableDays` | 90 | Days the database keeps log rows in `cms_logs` (0 keeps them). |

Typed property types (Obsidian's own): `text`, `multitext` (list), `number`, `checkbox`, `date`
(`YYYY-MM-DD`), `datetime` (`YYYY-MM-DD` with optional `THH:MM[:SS]`). A value of the wrong type is
left out and reported as `bad-value`.

Names of bases, collections, menus and properties: letters, digits, `-` and `_`, not already taken; a
registered property may not reuse a built-in property name (`nameProblem`).

A settings example (the menus part of `data.json`):

```json
"menus": [
  { "key": "header", "items": [
    { "target": "pages/About.md", "label": "", "lang": "", "items": [] },
    { "target": "pages/Guide/Guide.md", "label": "", "lang": "", "items": [
      { "target": "pages/Guide/Install.md", "label": "" },
      { "target": "pages/Guide/Bake.md", "label": "Bake your first loaf" }
    ] },
    { "target": "posts", "label": "Blog", "lang": "", "items": [] },
    { "target": "@sign-in", "hidden": false, "label": "", "lang": "", "items": [] }
  ] },
  { "key": "footer", "items": [
    { "target": "pages/Contact.md", "label": "", "lang": "", "items": [] },
    { "target": "@sign-in", "hidden": true, "label": "", "lang": "", "items": [] }
  ] }
]
```

### The menus a website gets

A menu lists exactly its items, in list order, each with its sub-items below it: depth 0 for an
item, 1 for a sub-item (`cms_menus`, see `website.md`). A note target leads to the note's
translation in the menu's language where there is one, else to the note; an item or sub-item whose
note is not published (a draft, scheduled, expired), that the reader may not read (members-only for
anyone else), or that does not exist is left out, and a left-out item takes its sub-items with it. A
target that does not exist is also reported in `cms_issues` against the settings file, e.g.
`Menu header, item 4.3: "pages/Nope.md" does not exist.` (item 4, sub-item 3). A content base or a
public collection as target links to its listing (`/en/posts`; with `languagePrefix: others`, `/posts`
in the main language); a collection that is not public is left out. An item for one language
(`lang`) appears only in that language's menu, its sub-items with it. Menus are made for every
language of `site.languages`. Which folder a page is in never puts it in a menu. A shown Sign in item
is a row of `kind` `sign-in` at its place (label `Sign in`, no path or url; API 2.5), in every language; a hidden
one gives no row. To put the sign-in button elsewhere in a menu, drag the item; the docs keep it last
in the header.

**Autodiscover** (Settings → Pages → Menus → a menu → an item; a button with the Lucide icon
`folder-search`, which turns while it works) fills an item's sub-items from the folder of its target
note: the folder's notes and its subfolders' folder notes (the note named like the subfolder), without
the target itself and attachments folders, by `order`, then title, each as a vault path with an empty
label. New entries are always added at the end. If it would also remove entries that point into the
folder but no longer exist there, or change entries whose label differs, a dialog asks first
("Remove entries that no longer exist", "Overwrite changed entries"; Apply). Sub-items that point
elsewhere stay. Nothing to change: the notice "The sub-items are up to date." A target that is not a
note in a folder (empty, a URL, a base, a note at the vault root): an alert that Autodiscover needs a
note in a folder, such as a section's folder note.

### Listing names

A content base's or public collection's listing (`/en/posts`) gets a title and description from
`names` in the settings: the language's, else the main language's; the title else the base's or
collection's name, the description else none (`cms_paths`, `cms_resolve`).

## 3. The settings tab, as the reader sees it

Settings → **osBase CMS**. The top level: the group **osBase CMS** (the version), **Sync plugin**,
**Website**, **Pages**, **Content bases**, **Collections**, **Other features**, **Publishing**,
**Logging**. Lists are edited on their own sub-pages; the
settings search finds every control. Changes are saved at once. Every entry that is not a default has
a **Delete** button on its sub-page (with a confirmation); a default shows **Default** instead and its
name can't be changed. Fields for a vault path (home page, favicon, logo, cover, menu targets) suggest
notes or images as you type and write their path.

- **Sync plugin** (sub-page): its entry starts with SupaBase Jump's state icon (as the features': a
  badge with a plus: SupaBase Jump not installed; a plain badge: installed but not connected (off, not set up, settings not synced); a badge with a check: connected)
  and shows no value on the right (the badge is the state; its label reads e.g. "SupaBase Jump:
  connected"); not set up and settings not synced also show a warning mark. Rows: **Status** (what to do next; without
  SupaBase Jump: "You can use the CMS in this vault right away. To sync with other devices and put a
  website on top, install SupaBase Jump and connect your Supabase project."; connected:
  "Connected vault: <id>."), while SupaBase Jump is on **Signed in as**, **This device**, **Last
  sync**; group **Plugin** with the SupaBase Jump row (like a complementary plugin's row: state icon,
  Autosetup (greyed out: no script), **Install**, **Enable** or **Open**); group **Database**: **Show
  setup SQL** (step 1), **Show registration SQL** (step 2; needs SupaBase Jump's vault ID), **Show
  removal SQL**; each opens a box with the SQL selected, to copy with Cmd/Ctrl+C. A missing SupaBase Jump is no warning (only a debug log record).
- **Website** (sub-page): Address, **Home page** (the main language's: a page's vault path,
  placeholder `pages/home.md`), **Favicon** (vault path of an SVG or PNG, an emoji or a Lucide icon
  name), **Logo** (sub-page, value *None* or the logo's name (", with a dark logo" when there is one): **Name**, **Alternative text**, **Logo**
  (the logo file, light mode), **Logo for dark mode** (`site.logoDark`), toggle **Wordmark** "Hides the site title next to the logo."), **Cover** (vault path
  of an image), Cover alternative text, Links (one URL per line),
  **Language prefix** (dropdown: "Every language (/en/…)" or "All but the main language"); list
  **Languages** (**Add language**, drag to reorder; each shows its Name and its code, the first with
  "main language"; each sub-page: Name, Code, Title, Description, **Home page**, list **Names** (one
  sub-page per content base and collection, not media: Title, Description of its listing in this
  language), then for the main language a **Main language** line (its Code can't be changed, it can't
  be deleted), for every other one **Make main language** (moves it to the top) and **Delete**).
- **Publishing** (sub-page, above Logging; shows "Previews on" or "Previews off", and a warning mark
  while a custom app is in use and its check failed). Group **Preview**: toggle **Previews**
  (`website.previews`, on by default; off: no globe in note headers, the preview
  commands are not offered, open previews close (one that took a note's tab turns back into the note),
  the local server stops; on again: all back without a reload); while it is on also **Show on website**
  (dropdown *Beside the note* / *In the same tab*, `website.place`; mobile always the tab), **Address on
  this computer** (only where a local server runs, not on phones and tablets; "Chosen when you first show the website.", then `http://127.0.0.1:<port>` as
  selectable text, kept so the reader stays signed in, with a copy button (icon `copy`, tooltip "Copy
  address", notice "Copied")), **Live update** (the `live` toggle). Group **App settings**: sub-page
  **Theme** (value: the preset's name; always shown, also with a custom app), toggle **Use custom app**
  (`website.useCustomApp`; says "A custom app has its own design; the theme applies only to the app
  osBase CMS delivers." and to use only an app you trust); while it is on **Custom app repository**
  (`website.app`, placeholder `owner/name`; must be empty or `owner/name`; its release needs a `.sha256`
  file next to the zip) and, once a repository is set, **Custom app status**: a badge like the Other
  features page's (neutral `loader`: being checked or not known yet; orange `badge`: a finished check
  found it not working, with the reason, e.g. "… is not a zip file" or "… has no index.html at its top
  level"; green `badge-check`: working) and a button (icon `rotate-ccw`, "Check again"). The check
  (`checkCustomApp`, `src/features/website/build.ts`) downloads the release's `.sha256`; a build of that
  hash already in the device's build store is enough, else it downloads the zip (at most 100 MB, also
  unpacked), checks the hash and inflates only `index.html`; it keeps nothing and never throws. It runs
  through runAction once each time the settings open (after the page is drawn), when Use custom app is
  turned on (not awaited), once typing in the repository stops, and on the button; a second check of
  the same repository while one runs joins it. Theme: **Preset** (*Default*, *Mono*, *Forest*, *Ocean*, *Plum*,
  *Obsidian's current look*, then *Theme: <name>* for each theme in `<config folder>/themes/*/theme.css`, the one
  in use (`appearance.json`'s `cssTheme`) marked "(in use)"; a theme or the current look fills in every
  colour and font once and sets the preset to Default: `--background-primary` → background,
  `--text-normal` → text, `--text-muted` → muted, `--text-accent` (else `--interactive-accent`) → accent
  and links, `--background-modifier-border` → lines, `--background-secondary` → surface,
  `--interactive-accent` / `--text-on-accent` → buttons and button text, as `light-dark()` pairs from
  `.theme-light` / `.theme-dark` over `body` / `:root` (the current look from the live values of both
  modes); `--font-text-theme` → headings and text, `--font-monospace-theme` → code,
  `--font-interface-theme` → menus and buttons, only where the first family is a custom font, a stack's
  first font or a generic family, else Default; `src/core/settings/obsidian-theme.ts`), **Density**,
  **Corner radius** (empty keeps the preset's), sub-page **Colours** (value *Default* or "N set"; one
  sub-page per colour: *Background*, *Text*, *Muted text*, *Accent*, *Links*, *Lines*, *Surface*, *Buttons*,
  *Button text*; each a dropdown **Colour** of *Default*, 13 named colours (Black, White, Slate, Stone, Red,
  Orange, Amber, Green, Teal, Blue, Indigo, Violet, Pink) and *Custom*; Custom shows **Colour code**, a
  text field (any hex code or CSS colour) and Obsidian's colour picker that write the same value; a value that is no hex code shows a
  grey picker and "Not a hex code: change it here to replace it.", and stays until the picker is used; a
  hex code with transparency (4 or 8 digits) shows in the picker without it),
  sub-page **Fonts** (**Headings**, **Text**, **Code**, **Menus and buttons**, each a sample line in the
  chosen font and a button with its name that opens a searchable picker (a `FuzzySuggestModal`) of *Default*,
  *System sans-serif*, *System serif*, *Rounded*, *Humanist*, *Slab serif*, *Monospace* and, while custom
  fonts are on, the custom fonts, each with a sample line in itself; group **Custom fonts**: toggle
  **Use custom fonts** (`theme.customFonts.enabled`, off); while on: **Upload a font** (a vault font file with
  suggestions, a text button **Import…** that copies a file chosen on the device into the
  pages' attachments folder, and **Add to fonts**), **Font from a web address** (a link to a .woff2, .woff,
  .ttf or .otf file, https, not a CSS file; **Add to fonts**); a font file must be one of these four (anything
  else is dropped, in the plugin and the database), and font names are unique without regard to case; **Add to fonts** asks for the name (suggested from the file name) and
  turns custom fonts on; then one row per added font with a delete button (a kind of text that used it
  goes back to Default)), group **Text**: **Text size** (*Default*, 14–22 px), **Heading scale** (*Default*,
  1.125 Major second, 1.2 Minor third, 1.25 Major third, 1.333 Perfect fourth), **Line length** (*Default*,
  50–90 characters in steps of 5), and the group **Custom CSS**: toggle **From a file in the vault**; off: the text
  area **Custom CSS**; on: **CSS file** (a `.css` file of the vault), copied into the settings on every
  change of the file (a renamed file is followed). A file that can't be copied shows *File not found*, *Not
  a CSS file* or *File too large, at most 256 KB*, and the website keeps the CSS copied last. The CSS
  written by hand stays for when you switch back. No key field: the Supabase URL and
  publishable key are SupaBase Jump's.
- **Pages** (sub-page): Folder, Attachments folder, toggle **Show page titles** (`pages.showTitles`, off:
  "each page writes its own heading, e.g. # About us"), **Autosetup**; list **Properties** (**Add
  property**; each: Name, Collection, **Type** *Single entry* or *List*); list **Menus** (**Add menu**;
  the menus themselves are not reordered; each menu's entry shows "N items, middle"; each menu: Key,
  **Orientation** (*Left*, *Middle*, *Right*), for the footer menu only toggle **Hide plugin reference**,
  list **Items** "The menu shows exactly these
  items, in this order." (**Add item**, which puts a new item before a Sign in item that is last; drag to
  reorder); the Sign in item shows as **Sign in** (entry "Shown" or "Hidden") with only the toggle
  **Hide** (`menus[].items[].hidden`) and a note that it is a default: no Target, Label, Language or
  sub-items, and deleting it is refused; each other item: **Target** (suggests notes, content
  bases and public collections as you type), **Label**, **Language** (*Every language* or one),
  **Autodiscover**, list **Sub-items** (empty for a new item; **Add sub-item**, drag to reorder; each:
  Target, Label, Delete), and Delete for the item with its sub-items).
- **Content bases** (sub-page): Folder, **Autosetup**; list **Content bases** (**Add content base**,
  drag to reorder; an entry warns while its folder is missing; each: Name, Folder, Address prefix,
  **Attachments folder** (inside its folder), Title and Description of its listing in the main
  language, list **Properties** as for pages).
- **Collections** (sub-page): Folder, **Autosetup**; list **Collections** (**Add collection**, drag to
  reorder; an entry warns while its folder is missing; each:
  Name, Folder, **Entries get their own pages**, Address prefix (only when public), **Attachments
  folder**, **Entries can nest**, Title and Description of its listing in the main language, list
  **Properties**: Name, Type *Text, List, Number, Checkbox, Date, Date and time*). The media
  collection shows Name, Folder, Attachments folder and Properties.
- **Other features** (sub-page; shows "6 of 7 on"): what the CMS does besides publishing (which has
  its own page), one sub-page per feature, in two groups. **Always on** (mandatory, a lean solution of
  their own, never need a plugin): Properties (**Set property types**), Templates, Media, Dashboard (**Create dashboard**,
  **Autosetup**), Checks, Commands (lists the plugin's commands). **Optional** (off by default):
  Multipage content, and **Enable JavaScript** (still to come: a row, not a sub-page, with "Coming in a
  later version. … It will need the plugin JS Engine." and a disabled toggle that stays off; it is not
  counted in "6 of 7 on"). A feature's entry shows "Always on", "On" or "Off". A mandatory feature's
  sub-page starts with a row **Always on** repeating its description; Commands adds a row **In the
  command palette** listing the commands' names. Dashboard's **Autosetup** repairs `CMS.base` (as the
  command **Repair dashboard**); the Dashboard entry warns while `CMS.base` has views of the other
  kind (cards while Bases CMS is off, or tables while it is on). An optional feature's sub-page starts
  with the toggle **Use multipage content**; turning it on while its required plugin (Folder notes) is
  not installed or not enabled shows an alert ("Multipage content needs the plugin Folder notes.
  Install and turn it on in Community plugins, then try again." or "… Turn it on in Community plugins,
  then try again.") and it stays off. With Multipage content on: a row **Folder notes settings** reads
  "Folder notes is not running." while that plugin is off, and warns unless Folder notes' **Folder note
  name template** is `{{folder_name}}` and its **Storage location** is **Inside the folder** ("Change
  its settings, or click Autosetup on its row below: …"); the toggle **Store attachments in folder**
  ("Each multipage post keeps its images and other files in its own folder, inside the post's folder.
  Turning it on creates the folders."; turning it on runs Autosetup); while it is on, **Attachments
  folder** (relative to each post's folder, default `_attachments`). Each sub-page ends with
  **Complementary plugins**: one row per plugin with an icon (a badge with a plus: not installed; a
  plain badge: installed, not enabled; a badge with a check: enabled), what it adds, an **Autosetup**
  button and a button **Install**, **Enable** or **Open** that opens the plugin's page in Obsidian.
  "Required." marks a plugin the feature needs. A feature's entry shows the common icon of its
  non-required plugins, or a badge with a minus when their states differ. The plugins: Properties:
  Front Matter Title (title instead of file name), Pretty Properties (cover, banner, icon in the note);
  Dashboard: Bases CMS (cards with bulk publish); Multipage content: Folder notes, required (opens a
  multipage post's start page when you click its folder). An optional feature that is on while its
  required plugin is not enabled shows a warning on the page and logs a warning at start.
- **Logging** (sub-page; shows "Debug mode on" or "Debug mode off"): **Debug mode** (toggle); when on,
  **Log file**, **Log tab**, **Developer console** (each a level or *Off*) and a heading **Areas** with
  a dropdown per area (*Default* or a level: Settings, New notes, Folders, bases and collections,
  Checks, Dashboard, Database setup, Vault access, SupaBase Jump, Logging itself); always **Keep log
  files** (days), **Keep database log rows** (days), **Open log** and **Show debug report** (its
  description names the log folder). If another plugin set up the logging library first, a line
  **Logging is shared** says these settings take effect after Obsidian restarts.

**Autosetup of a complementary plugin** (the button on its row) changes that plugin's settings and
reloads it. It is greyed out while the plugin has no script or is not enabled; users cannot add
scripts. The scripts:

| Plugin | Autosetup does | Notice |
|---|---|---|
| Front Matter Title | Shows each note's `title` instead of its file name in the file explorer, tabs, header, graph, bookmarks, search, link suggestions, inline title, canvas, backlinks and window frame (not aliases, not note links). | "Front Matter Title now shows the title property of your notes." |
| Folder notes | Names folder notes like their folder (`{{folder_name}}`, also for new ones) and keeps them inside it. | "Folder notes now names folder notes like their folder." (or "Folder notes is already set up.") |
| Bases CMS | Repairs the dashboard, as **Repair dashboard**: its views become cards. | as **Repair dashboard** |
| Pretty Properties, SupaBase Jump | none (greyed out) | |

Behaviour worth knowing:

- Changing a folder setting (an area's folder, a base's or collection's Folder, any Attachments
  folder) **moves the folder** once typing stops, so notes go along and Obsidian updates links. If the
  new path exists, the folder and the setting stay as they were and a notice says so. Clearing an
  Attachments folder moves nothing: the folder stays, it is just no longer special.
- Renaming a collection updates the link properties that point to it. Changing a language's code
  moves its listing names along. A menu's key is only a name; menus have no folder. Renaming or
  moving a note or folder **in Obsidian** updates every vault path in the settings that points at it
  or into it (menu targets and sub-targets, home pages, favicon, logo, cover); wikilinks stay as they
  are. A note renamed outside Obsidian or deleted leaves its item out, reported as `broken-link`.
- Deleting a content base or collection only unregisters it: its folder and notes stay in the vault but
  are no longer published; properties linking to a deleted collection stop working. Deleting a language
  removes only its `cms_site` row and its menus: its notes keep their `lang` and their `/xx/…` addresses.
- Adding a base or collection creates its folder; adding a language creates its home page (see
  `site.languages[].home`). A new base gets route = name in lower case, attachments `_attachments`
  and the default properties; a new collection starts not public, not nested, with attachments
  `_attachments` and the property `links`. An attachments folder is created by Autosetup or by the
  first attachment that goes there.

## 4. Registering content bases, collections and properties

To add a kind of content (e.g. recipes): **Add content base** `recipes` → folder `content/recipes`,
addresses `/en/recipes/<slug>`, new images in `content/recipes/_attachments`. Notes there are content
notes like posts.

To link content to a new kind of thing (e.g. an audience):

1. **Add collection** `audience` (folder `collections/audience`). Leave **Entries get their own pages**
   off if the entries need no page of their own.
2. Create its entries as notes: `collections/audience/beginner.md`, `intermediate.md`, `expert.md`
   (each with a `title`, optionally `description`).
3. Under **Content bases → posts → Properties**, **Add property** `audience`, Collection `audience`,
   **Type** *Single entry* (one value) or *List*.
4. In a post: `audience: "[[beginner]]"`. The website reads it in `cms_entries.relations`.

To give the entries of a collection their own fields, add typed properties to the collection (e.g.
`website` of type Text on `authors`); they appear in the entries' `data`.

After changing properties, run **Set property types** so Obsidian shows the right editor (checkbox,
date, list) for every CMS property.

## 5. Commands

Command palette names (prefix **osBase CMS:**):

| Command | Does | Available |
|---|---|---|
| **New note in…** | Asks where (Content: <base>, Pages, Collection: <name>; not media), then the title; creates the note in that folder with its starting properties (below) and opens it. | always |
| **New multipage post in…** | Asks for the content base and the title; creates the folder `<base>/<title>/` with the start page `<title>.md` inside it (`title` as typed), and with **Store attachments in folder** on its attachments folder, and opens it. | Multipage content on |
| **New page below this one** | Page: a child page with `up` linking to the open page, in a folder named after it, next to it; below a page that is a folder note, a page in that folder without `up`. Content: a new page of the post in the open note's folder. Entry of a nested collection: as for a page. | open note is a page, the start page or a section note (folder note) of a multipage post (Multipage content on), or an entry of a nested collection |
| **New chapter after this one** | A sibling after the open note in the same folder: `prev` = open note (pages also keep the same `up`); the open note's `next` and the following chapter's `prev` are updated. | open note is a page or content note, and Multipage content is on |
| **Describe this attachment (media note)** | Creates a media note for the open attachment in the media collection with `file`, `width`, `height` filled in. Also in an attachment's file menu as **Describe in a media note**. | open file is an attachment |
| **Check this note** | Lists the open note's problems. | open file is a note |
| **Check all content** | Lists the problems of every note in the pages, content and collections folders. | always |
| **Create content base**, **Create collection** | As **Add …** in the settings. | always |
| **Autosetup** | Creates every folder the settings name that is missing (the three areas, each base and collection, every attachments folder, and with **Store attachments in folder** on each multipage post's own), each language's default home page (`pages/home.md`, `pages/home.<code>.md`, drafts) while its Home page setting is the default (or version 3's `[[home]]`) and leads nowhere, while the footer menu is empty, the draft pages `Contact`, `Imprint`, `Privacy policy` in the pages folder's subfolder `footer/` (if missing; a subfolder without a folder note keeps their addresses, `/contact`), listed in the footer menu, and while the header menu is empty, the draft page `About us` in the pages folder (if missing), listed in the header menu; a menu's Sign in item doesn't count, and the pages go before it. It never overwrites a file and adds nothing to a menu that has items. Says what it made ("Created 2 folders and the page pages/home.md."), or "Everything is set up." Also the button **Autosetup** on Pages, Content bases and Collections, and runs on the first start. | always |
| **Create dashboard** | Creates `CMS.base` at the vault root (Obsidian Bases) unless it exists, and opens it: a view per content base (title, date, tags, its link properties), Pages (title, up, order), Drafts, Scheduled, each collection. Cards if Bases CMS is enabled, else tables; every view holds both the table columns and the Bases CMS card options. Views of pages and content show the formula `status`: **Draft** (`draft` is not false), **Scheduled** (not a draft, `date` still to come), **Expired** (`expires` has passed) or **Published**, from the note's own properties (an address taken by another note or a content note without a date shows only in Check all content). **Repair dashboard** also replaces the older three-value formula. | always |
| **Repair dashboard** | Switches `CMS.base`'s views between cards and tables to match whether Bases CMS is enabled, adds the `status` formula (or replaces the older one without Expired) and gives table columns to views that have none; the user's own changes and views stay. Creates `CMS.base` if missing. Notice: "CMS.base now shows Bases CMS cards." / "… tables.", or "CMS.base is fine as it is." Also Other features → Dashboard → **Autosetup**. | always |
| **Set property types** | Sets Obsidian's property types for the built-in and registered properties. | always |
| **Show database setup SQL**, **Show database removal SQL** | Shows the SQL in a box, selected, to copy with Cmd/Ctrl+C. The plugin never uses the clipboard itself. | always |
| **Show on website**, **Switch this tab between note and website**, **Show on website beside the note** (desktop only), **Open website** | The website preview (view `osbase-cms-website`, an iframe; also the globe in every note's header; no ribbon icon). **Show on website** uses `website.place` (mobile always `tab`): beside = one split to the right, reused, that follows `file-open` of markdown notes (the note keeps the focus) and stays a preview: its view has `navigation` off, so the file explorer, links and the quick switcher open a note in the note's tab on the left (Obsidian's `getUnpinnedLeaf` skips it), and a note an open still puts into the preview's leaf (another plugin's `openFile`) moves into the note's tab on the left, one in a tab Obsidian just made in its tab group (Cmd/Ctrl-click while the preview is active, every note tab pinned) into a new tab next to the note's (tabs the user put there stay); tab = the note's tab becomes the preview, and on a preview it goes back to the note (source mode). **Switch this tab…** always does the tab, **…beside the note** always the split. A note opens at its address from `cms_note_paths` (read through SupaBase Jump's sign-in); without one, or while Jump is signed out, the home page. Header: title **osBase CMS Preview** (the tab keeps the page's title), no back/forward buttons beside the note (a preview in the tab keeps them), actions **Edit note** (the note of the page shown, from the app's route message and `cms_note_paths`, else the note the preview was opened for; beside: in the note's tab on the left), **Reload** and, desktop only, **Open in browser** (icon `external-link`, leftmost: `window.open(url, '_external')` of `http://127.0.0.1:<port>/#<address>`, the local preview server's hash-router form in preview mode without the token, working while Obsidian runs; the home page while a status page shows; Previews off: a notice to turn them on). **Open website** shows the home page in a preview tab (an open one, else a new one). Needs SupaBase Jump's Supabase URL, publishable key (`supabaseAnonKey`) and vault ID; else an alert says which is missing. The build: on first use the pinned web app's `website-<v>.zip` from its release `webapp-<version>` of `knifflig/osbase-cms` (`pkg/webapp/webapp.json`, since 1.1.1), or `website-<version>.zip` of the plugin's version from the release `<version>` of the custom app's repository (`website.app`) (`requestUrl`), SHA-256 checked (built into `main.js` for the delivered app, else the release's `.sha256`), unpacked into the computer's cache folder (desktop, served on `127.0.0.1`, port fixed per vault from 47000–47999) or the app's cache through Capacitor (mobile; loaded from a blob: page whose `<base href>` is that folder, in a frame without `allow-same-origin` unless the once-per-load probe found the website can't run so; the plugin's folder only without Capacitor's Filesystem); after a new download, builds no vault on the device used for 30 days are removed. A development build serves `pkg/website/dist`. The frame gets `#<address>&cms=<base64url JSON>` (Supabase URL, key, site, `preview: true`, `router: "hash"`, and Jump's access token while signed in, renewed with a new fragment shortly before expiry; `/config.json` never has the token). Details: `website.md`, "In Obsidian". Logs to the area `website`. | always |
| **Open log** | Opens the Log tab in the right sidebar (see below). | always |
| **Show debug report** | Shows the plugin and Obsidian versions, SupaBase Jump's state (version, enabled, vault ID set or not, settings sync), the shape of the settings (languages, prefix, folders, names of bases, collections and menus, logging) and the last log records since the plugin started (up to 500, from memory: Trace and up in debug mode, Info and up otherwise, whatever the target levels; secrets removed) in a box to copy from, to paste into a bug report. Copy it before restarting Obsidian. | always |

**Log files.** The plugin writes log records as JSON lines to
`<config folder>/plugins/osbase-cms/logs/<YYYY-MM-DD>-<device>.jsonl` (usually `.obsidian`; one file per device and UTC day, a new
part `-2`, `-3`… past 1 MB), every 10 seconds. SupaBase Jump syncs them with the plugin folder when
**Sync settings, themes and plugins** is on; the database reads each record once into `cms_logs`.
The plugin deletes log files of every device after **Keep log files** days, at start and every 6
hours; the rows stay. The database skips records older than **Keep database log rows** and deletes
older rows whenever it reads a log file.

**Alerts and the Log tab.** Alerts are Obsidian notices (popups): when an action fails, an alert says
what to do (the error also goes to the log with its cause), and successful actions confirm with one
("Debug report copied. …"). Every other log record goes to the **Log tab** in the right sidebar
instead of popping up: **Open log** (command, or the button on the Logging page) opens it. It lists the
records of this session that reach the **Log tab** level (up to 500; with debug mode off: warnings
and up) newest first, as they come, with a level filter ("Trace and up" …),
an area filter, a copy icon (shows the shown records as JSON lines in a box to copy from) and Clear (the tab and the counter, not the log file); a
record's path opens the note; **Details** shows its properties. On desktop a status bar counter
("CMS: 2 ⚠") counts warnings and errors that arrived while the tab was not shown (alerts not
counted); clicking it opens the tab. Mobile has no status bar: open the tab with the command.

Starting properties of a new note (`src/core/templates.ts`): page `title, description, draft: true, up,
cover, coverAlt`; content note `title, description, date (now), draft: true, tags, cover, coverAlt`;
entry `title, description`; media note `file, alt, caption, credit, width, height`. The registered link
properties (empty; a list for type List) and typed properties of the area follow.

## 6. Database setup

Once per Supabase project, after SupaBase Jump's own setup (the steps are in Settings → **Sync
plugin** → **Database**):

1. In SupaBase Jump, switch on **Sync settings, themes and plugins** first: the database reads these
   settings from the synced `data.json`; without it every note stays unprocessed (`no-settings`).
2. **Show setup SQL**, copy it and run it in Supabase's SQL editor (the latest `supabase/versions/cms.vN.sql`). Run it
   again after each update of the plugin: it updates a database of schema version 4 (osBase CMS 1.0.3)
   or later in place; everything derived is rebuilt; registered sites, old addresses, logs, the notes'
   history and shares are kept. An older schema is refused: run the removal SQL first.
3. Sync the vault once, then **Show registration SQL**, copy it and run it: `select
   cms.register_site('<vault id>');` makes the vault a site. The vault id (SupaBase Jump's **Vault ID**)
   names the site everywhere: in the public views and functions, in the website's `config.json`
   (`vaultId`) and in the plugin's preview and setup helper.

New attachments (pasted or dropped) of a CMS note go to its area's attachments folder, created when
needed: a page's to `pages/_attachments`, a content note's to its base's (`content/posts/_attachments`)
or, with **Store attachments in folder**, to its multipage post's (`content/posts/My book/_attachments`),
an entry's to its collection's (`collections/authors/_attachments`). Notes outside the CMS, and areas
whose Attachments folder is empty, keep Obsidian's own attachment setting.

**Show removal SQL** (`supabase/cms.down.sql`) removes the content model; the synced notes stay.
